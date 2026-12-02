// Efek glitch layar penuh (post-process manual — r128 tidak punya EffectComposer di core).
// Scene dirender ke WebGLRenderTarget lalu digambar ke layar lewat full-screen quad + ShaderMaterial.
// Hanya aktif saat level L > 0.001; saat L = 0 dipanggil renderer.render biasa (hasil & performa sama).
//
// Aturan keamanan: tanpa kilatan terang & inversi warna; pola acak berganti ≤ 2,5×/detik; kecerahan rata-rata
// tidak naik (scanline hanya menggelapkan, pergeseran warna/blok hanya memindah piksel). prefers-reduced-motion:
// shader tidak dipakai sama sekali (level tetap dilacak untuk fade sederhana di overlay HTML).
import * as THREE from 'three';

export const GLITCH = {
  minLevel: 0.001,
  blockRate: 2.5,      // pergantian pola blok per detik (maksimal)
  bands: 14,           // jumlah pita horizontal
  rgbShift: 0.004,     // pergeseran kanal warna maksimal (fraksi lebar layar) pada L = 1
  blockShift: 0.06,    // pergeseran pita maksimal
  bandShare: 0.45,     // porsi pita yang bergeser pada L = 1
  scanline: 0.1,       // penggelapan scanline maksimal
  jitter: 0.0008       // jitter horizontal halus
};

const VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const FRAG = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform float L, time, seed, bands, rgbShift, blockShift, bandShare, scanline, jitter, resY;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    vec2 uv = vUv;
    uv.x += (sin(time * 9.0 + uv.y * 30.0) * 0.6 + sin(time * 4.3) * 0.4) * jitter * L;   // jitter halus (bukan acak per frame)
    float b = floor(uv.y * bands);
    float on = step(1.0 - bandShare * L, hash(b * 7.13 + seed * 3.71));
    uv.x += (hash(b * 1.73 + seed * 9.17) - 0.5) * 2.0 * blockShift * L * on;
    uv = clamp(uv, 0.0, 1.0);
    float s = rgbShift * L;
    vec3 c;
    c.r = texture2D(tDiffuse, clamp(uv + vec2(s, 0.0), 0.0, 1.0)).r;
    c.g = texture2D(tDiffuse, uv).g;
    c.b = texture2D(tDiffuse, clamp(uv - vec2(s, 0.0), 0.0, 1.0)).b;
    float sl = 0.5 + 0.5 * sin(vUv.y * resY * 1.6);
    c *= 1.0 - scanline * L * sl;                              // hanya menggelapkan
    gl_FragColor = vec4(c, 1.0);
  }
`;

const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function createGlitchPass(renderer, options = {}) {
  const reduceMotion = !!options.reducedMotion;
  let level = 0, time = 0, tween = null;
  let rt = null, quadScene = null, quadCam = null, mat = null;
  const size = new THREE.Vector2();

  function ensureTarget() {
    if (rt || reduceMotion) return;
    renderer.getDrawingBufferSize(size);
    const opts = { encoding: THREE.sRGBEncoding };   // r128: material menulis nilai sRGB yang sudah di-tone-map ke target ini
    rt = renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget
      ? new THREE.WebGLMultisampleRenderTarget(size.x, size.y, opts)
      : new THREE.WebGLRenderTarget(size.x, size.y, opts);
    rt.texture.encoding = THREE.sRGBEncoding;
    if (rt.samples != null) rt.samples = 4;
    mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: rt.texture }, L: { value: 0 }, time: { value: 0 }, seed: { value: 0 },
        bands: { value: GLITCH.bands }, rgbShift: { value: GLITCH.rgbShift }, blockShift: { value: GLITCH.blockShift },
        bandShare: { value: GLITCH.bandShare }, scanline: { value: GLITCH.scanline }, jitter: { value: GLITCH.jitter },
        resY: { value: size.y }
      },
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false
    });
    quadScene = new THREE.Scene();
    quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
    quadScene.add(quad);
  }

  // L 0..1; opts.tween = durasi (detik) menuju level baru
  function setLevel(L, opts = {}) {
    const to = clamp01(L);
    if (opts.tween > 0) tween = { from: level, to, t: 0, dur: opts.tween };
    else { tween = null; level = to; }
  }
  function update(dt) {
    time += dt;
    if (tween) {
      tween.t += dt;
      const k = clamp01(tween.t / tween.dur), e = k * k * (3 - 2 * k);
      level = tween.from + (tween.to - tween.from) * e;
      if (k >= 1) tween = null;
    }
  }
  function render(r, scene, camera) {
    if (reduceMotion || level <= GLITCH.minLevel) { r.render(scene, camera); return; }
    ensureTarget();
    r.setRenderTarget(rt);
    r.render(scene, camera);
    r.setRenderTarget(null);
    const u = mat.uniforms;
    u.L.value = level; u.time.value = time; u.seed.value = Math.floor(time * GLITCH.blockRate);
    r.render(quadScene, quadCam);
  }
  function resize() {
    if (!rt) return;
    renderer.getDrawingBufferSize(size);
    rt.setSize(size.x, size.y);
    mat.uniforms.resY.value = size.y;
  }
  // Pre-compile shader material scene untuk render target ini (supaya hover pertama tidak tersendat)
  function compile(scene, camera) {
    if (reduceMotion) return;
    ensureTarget();
    r0(scene, camera);
  }
  function r0(scene, camera) {
    try { renderer.setRenderTarget(rt); renderer.compile(scene, camera); renderer.compile(quadScene, quadCam); } finally { renderer.setRenderTarget(null); }
  }
  function dispose() {
    if (rt) rt.dispose();
    if (mat) mat.dispose();
    if (quadScene) quadScene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    rt = null; mat = null; quadScene = null;
  }

  return {
    setLevel, update, render, resize, compile, dispose,
    get level() { return level; },
    get active() { return !reduceMotion && level > GLITCH.minLevel; },
    get reducedMotion() { return reduceMotion; }
  };
}

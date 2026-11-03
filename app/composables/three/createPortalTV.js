// TV portal raksasa untuk scene "Move to Another World". Gaya sama dengan TV di set Products (felt gelap,
// rim oranye, knob tembaga), tapi lebih besar dan BERONGGA: di balik layar ada interior gelap dengan lantai kecil,
// tempat karakter & kucing "berada" setelah masuk. Layar = ShaderMaterial transparan (pusaran + riak).
//
// Origin group = titik tengah bawah body TV. Semua ukuran & posisi di PORTAL_TV.
import * as THREE from 'three';
import { disposeObject } from './dispose.js';

export const PORTAL_TV = {
  body: { w: 3.2, h: 2.5, d: 1.3, r: 0.35 },
  opening: { w: 2.3, h: 1.75, r: 0.2, x: -0.35 },   // lubang layar di muka depan (bergeser ke kiri, knob di kanan)
  wall: 0.15,                                       // tebal dinding rongga
  home: [0, 2.2, -0.6],                             // posisi akhir (dasar body); lebih tinggi agar tidak tertutup karakter di depan
  dropFrom: 7.5,                                    // turun dari sekian unit di atas
  descendDur: 1.2, ascendDur: 0.8,
  swing: 0.06,                                      // ayunan saat turun (rad)
  ledge: { w: 1.7, d: 0.62, h: 0.06, y: 0.43 },     // lantai kecil di dalam rongga (di atas tepi bawah lubang layar)
  rippleDur: 1.1
};

const col = (h) => new THREE.Color(h).convertSRGBToLinear();
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOutBack = (p) => { const c1 = 1.2, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const easeInCubic = (p) => p * p * p;

const SCREEN_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
// Pusaran spiral (oranye & tembaga di atas gelap) + riak cincin dari tengah. Tidak ada kilatan: kecerahan
// dibatasi (min), riak hanya menambah sedikit warna tembaga.
const SCREEN_FRAG = /* glsl */`
  uniform float time, swirlSpeed, intensity, opacity, rippleT, aspect;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
    float r = length(p), a = atan(p.y, p.x);
    float spiral = sin(a * 3.0 + log(r + 0.04) * 7.0 - time * swirlSpeed * 3.0);
    float bands = smoothstep(-0.2, 0.9, spiral);
    vec3 dark = vec3(0.045, 0.025, 0.018);
    vec3 orange = vec3(1.0, 0.25, 0.04);
    vec3 copper = vec3(0.58, 0.26, 0.12);
    vec3 c = mix(dark, mix(copper, orange, smoothstep(0.55, 0.0, r)), bands * intensity);
    c *= 0.55 + 0.45 * smoothstep(0.75, 0.0, r);               // vignette
    // riak: cincin melebar dari tengah, memudar
    float ring = 0.0;
    if (rippleT >= 0.0) {
      float rr = rippleT * 0.9;
      ring = exp(-pow((r - rr) * 11.0, 2.0)) * (1.0 - clamp(rippleT, 0.0, 1.0));
    }
    c = mix(c, vec3(0.85, 0.42, 0.2), ring * 0.85);
    c = min(c, vec3(0.95, 0.55, 0.3));                         // tidak pernah terlalu terang
    gl_FragColor = vec4(c, opacity * (0.85 + 0.15 * bands));
  }
`;

export function createPortalTV(options = {}) {
  const P = PORTAL_TV, B = P.body, O = P.opening;
  const reduceMotion = !!options.reducedMotion;
  const group = new THREE.Group(); group.name = 'portalTV';
  const swingNode = new THREE.Group(); group.add(swingNode);   // pivot ayunan (di atas TV)

  function canvasTex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); }
    return t;
  }
  const fiber = canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) { const v = 110 + Math.random() * 40; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
  }, 3);
  const felt = (hex, o) => new THREE.MeshStandardMaterial(Object.assign({ color: col(hex), roughness: 0.95, bumpMap: fiber, bumpScale: 0.012 }, o || {}));
  const M = {
    body: felt(0x2d2421), inner: felt(0x120c0a, { side: THREE.DoubleSide }), ledge: felt(0x3a2a20),
    rim: felt(0xe2702a, { roughness: 0.7 }), bezel: felt(0x161210),
    copper: new THREE.MeshStandardMaterial({ color: col(0xd88a4e), roughness: 0.45, metalness: 0.35 })
  };
  function mesh(geo, mat, parent, pos, rot, noShadow) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = !noShadow; m.receiveShadow = true; parent.add(m); return m;
  }
  function roundRectPath(path, w, h, r, ox = 0, oy = 0) {
    const x = -w / 2 + ox, y = -h / 2 + oy;
    path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r); path.lineTo(x + w, y + h - r);
    path.quadraticCurveTo(x + w, y + h, x + w - r, y + h); path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
    path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
    return path;
  }
  const shape = (w, h, r, hole) => { const s = roundRectPath(new THREE.Shape(), w, h, r); if (hole) s.holes.push(roundRectPath(new THREE.Path(), hole.w, hole.h, hole.r, hole.x || 0, 0)); return s; };
  const extrude = (s, depth, bevel) => { const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: !!bevel, bevelThickness: bevel || 0, bevelSize: bevel || 0, bevelSegments: 3, curveSegments: 24 }); g.translate(0, 0, -depth / 2); return g; };

  // ---------- Body berongga ----------
  // Semua bagian body di-offset ke atas sebesar h/2 (origin group = dasar body).
  const tv = new THREE.Group(); tv.position.y = B.h / 2; swingNode.add(tv);
  const front = B.d / 2;
  // muka depan dengan lubang layar
  mesh(extrude(shape(B.w, B.h, B.r, O), 0.14, 0.05), M.body, tv, [0, 0, front - 0.07]);
  // bezel tipis di sekeliling lubang
  mesh(extrude(shape(O.w + 0.16, O.h + 0.16, O.r + 0.05, { ...O, x: 0 }), 0.04, 0.015), M.bezel, tv, [O.x, 0, front + 0.02]);
  // dinding samping (tabung berongga) & dinding belakang
  const innerW = B.w - P.wall * 2, innerH = B.h - P.wall * 2;
  mesh(extrude(shape(B.w, B.h, B.r, { w: innerW, h: innerH, r: B.r * 0.7 }), B.d - 0.2, 0), M.body, tv, [0, 0, -0.03]);
  mesh(extrude(shape(B.w, B.h, B.r), 0.08, 0.03), M.body, tv, [0, 0, -front + 0.06]);
  // interior gelap: box tanpa muka depan (grup +z tak terlihat) supaya rongga terlihat dari lubang layar
  const noFace = new THREE.MeshBasicMaterial({ visible: false });
  const inner = new THREE.Mesh(new THREE.BoxGeometry(innerW - 0.02, innerH - 0.02, B.d - 0.3), [M.inner, M.inner, M.inner, M.inner, noFace, M.inner]);
  inner.position.set(0, 0, -0.05); inner.receiveShadow = true; tv.add(inner);
  // lantai kecil di dalam rongga (tempat karakter & kucing berdiri, di atas tepi bawah lubang layar)
  const L = P.ledge, ledgeTopLocal = -B.h / 2 + L.y + L.h / 2;
  mesh(new THREE.BoxGeometry(L.w, L.h, L.d), M.ledge, tv, [O.x, -B.h / 2 + L.y, -0.12]);
  mesh(new THREE.BoxGeometry(L.w, 0.02, 0.03), M.rim, tv, [O.x, -B.h / 2 + L.y + L.h / 2, -0.12 + L.d / 2], null, true);
  // rim oranye tipis di belakang
  mesh(extrude(shape(B.w + 0.1, B.h + 0.1, B.r + 0.05), 0.05, 0.015), M.rim, tv, [0, 0, -front - 0.01]);
  // knob tembaga, strip oranye
  const knobGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 24);
  [0.55, -0.05].forEach((y) => mesh(knobGeo, M.copper, tv, [B.w / 2 - 0.38, y, front + 0.04], [Math.PI / 2, 0, 0]));
  mesh(new THREE.BoxGeometry(0.34, 0.06, 0.04), M.rim, tv, [B.w / 2 - 0.38, -0.7, front + 0.02], null, true);
  // antena V
  [-1, 1].forEach((s) => mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 8), M.copper, tv, [s * 0.32, B.h / 2 + 0.6, -0.1], [0, 0, -s * 0.55]));
  mesh(new THREE.SphereGeometry(0.07, 12, 8), M.copper, tv, [0, B.h / 2 + 0.04, -0.1]);
  // tali tembaga ke atas
  const ropeLen = 9;
  [-1, 1].forEach((s) => mesh(new THREE.CylinderGeometry(0.018, 0.018, ropeLen, 6), M.copper, tv, [s * (B.w / 2 - 0.4), B.h / 2 + ropeLen / 2, -0.2], null, true));

  // ---------- Layar: plane melengkung tipis + ShaderMaterial transparan ----------
  const screenUniforms = {
    time: { value: 0 }, swirlSpeed: { value: 0.6 }, intensity: { value: 0.9 }, opacity: { value: 1 },
    rippleT: { value: -1 }, aspect: { value: O.w / O.h }
  };
  const screenMat = new THREE.ShaderMaterial({ uniforms: screenUniforms, vertexShader: SCREEN_VERT, fragmentShader: SCREEN_FRAG, transparent: true, depthWrite: false });
  const screenGeo = (() => {
    const g = new THREE.PlaneGeometry(O.w - 0.02, O.h - 0.02, 24, 16), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / O.w, y = p.getY(i) / O.h; p.setZ(i, 0.06 - (x * x * 0.12 + y * y * 0.12)); }
    g.computeVertexNormals(); return g;
  })();
  const screen = mesh(screenGeo, screenMat, tv, [O.x, 0, front - 0.06], null, true);
  screen.renderOrder = 5;
  const screenCenter = new THREE.Object3D(); screenCenter.position.set(O.x, 0, front - 0.02); tv.add(screenCenter);
  const insideAnchor = new THREE.Object3D(); insideAnchor.position.set(O.x, ledgeTopLocal, -0.12); tv.add(insideAnchor);

  // ---------- State ----------
  const HOME = new THREE.Vector3(...P.home);
  let now = 0, anim = null, shown = false;
  const tw = { swirl: null, glass: null };
  function tweenTo(key, from, to, dur) { tw[key] = { from, to, t0: now, dur: Math.max(0.001, dur) }; }
  function descend(instant) {
    shown = true; group.visible = true;
    anim = { kind: 'down', t0: instant || reduceMotion ? now - 99 : now, dur: P.descendDur };
  }
  function ascend(instant) { anim = { kind: 'up', t0: instant || reduceMotion ? now - 99 : now, dur: P.ascendDur }; }
  function hide() { shown = false; anim = null; group.visible = false; }
  function setSwirl(speed, intensity, dur = 0.6) {
    tweenTo('swirl', [screenUniforms.swirlSpeed.value, screenUniforms.intensity.value], [speed, intensity], dur);
  }
  function setGlassOpacity(v, dur = 0.5) { tweenTo('glass', [screenUniforms.opacity.value], [v], dur); }
  function ripple() { screenUniforms.rippleT.value = 0; }

  group.position.copy(HOME); group.position.y += P.dropFrom; group.visible = false;

  function update(dt, t) {
    now += dt;
    screenUniforms.time.value = t;
    if (screenUniforms.rippleT.value >= 0) {
      screenUniforms.rippleT.value += dt / P.rippleDur;
      if (screenUniforms.rippleT.value > 1.2) screenUniforms.rippleT.value = -1;
    }
    for (const key of ['swirl', 'glass']) {
      const a = tw[key]; if (!a) continue;
      const k = clamp01((now - a.t0) / a.dur), e = k * k * (3 - 2 * k);
      const v = a.from.map((f, i) => f + (a.to[i] - f) * e);
      if (key === 'swirl') { screenUniforms.swirlSpeed.value = v[0]; screenUniforms.intensity.value = v[1]; }
      else screenUniforms.opacity.value = v[0];
      if (k >= 1) tw[key] = null;
    }
    if (anim) {
      const k = clamp01((now - anim.t0) / anim.dur);
      if (anim.kind === 'down') {
        group.position.y = HOME.y + P.dropFrom * (1 - easeOutBack(k));
        swingNode.rotation.z = P.swing * Math.sin(k * Math.PI * 3) * (1 - k);
      } else {
        group.position.y = HOME.y + P.dropFrom * easeInCubic(k);
        swingNode.rotation.z = -P.swing * 0.5 * Math.sin(k * Math.PI * 2);
        if (k >= 1) { group.visible = false; shown = false; }
      }
      if (k >= 1) anim = null;
    }
    // ayunan halus saat tergantung
    if (!anim && shown) swingNode.rotation.z = Math.sin(t * 0.9) * 0.008;
  }

  return {
    group,
    descend, ascend, hide, setSwirl, ripple, setGlassOpacity,
    get shown() { return shown; },
    get moving() { return !!anim; },
    getScreenCenterWorld(target = new THREE.Vector3()) { group.updateMatrixWorld(true); return screenCenter.getWorldPosition(target); },
    getInsideAnchor(target = new THREE.Vector3()) { group.updateMatrixWorld(true); return insideAnchor.getWorldPosition(target); },
    // batas rongga (ruang dunia, untuk cek tidak menembus dinding)
    getCavityBox(target = new THREE.Box3()) {
      group.updateMatrixWorld(true);
      const hw = innerW / 2 - 0.02, z0 = -B.d / 2 + 0.1, z1 = front - 0.14;
      target.set(new THREE.Vector3(-hw, ledgeTopLocal, z0), new THREE.Vector3(hw, innerH / 2, z1));
      return target.applyMatrix4(tv.matrixWorld);
    },
    // kamera menembus layar: titik di dalam rongga di belakang layar
    getInteriorPoint(target = new THREE.Vector3()) { group.updateMatrixWorld(true); return tv.localToWorld(target.set(O.x, 0.05, -B.d / 2 + 0.2)); },
    update,
    dispose() { disposeObject(group); fiber.dispose(); }
  };
}

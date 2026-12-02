// Set Products — porting dari 3d-asset/products/products-3d.html.
// Dinding TV retro (naik dari balik panggung, tune-in dari semut-semut), remote, pukulan, masuk ke layar.
// Tidak diporting: renderer/kamera (kamera diatur director lewat cameraFor()), latar, lantai, panggung pratinjau,
// lampu global. Video demo dibuat saat TV pertama kali aktif dan hanya diputar untuk TV yang aktif.
import * as THREE from 'three';
import { disposeObject } from './dispose.js';

export const PRODUCTS_LAYOUT = {
  cols: 4, gapX: 1.68, gapY: 1.25, wallZ: -1.3, wallY: 0.25,
  // Kamera fokus (acuan: layar + (1.4, 0.15, 3.6)). Di sini kamera di sisi kiri TV & menatap sedikit ke kanan:
  // TV di kiri bingkai, karakter (berdiri di kanan TV untuk memukulnya) di kanan bingkai. Tinggi pandang di tengah
  // antara layar dan dada karakter (focusMidY) supaya TV & pukulan terlihat di baris mana pun.
  focus: { side: -1.5, dist: 7.2, lookX: 0.9, midY: 2.2, lift: 0.35 },
  enterOffset: [0, 0, 0.35],        // kamera masuk ke layar
  enteredAfter: 1.4                 // event 'entered' setelah sekian detik masuk ke layar
};

const col = (h) => new THREE.Color(h).convertSRGBToLinear();
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOutBack = (p) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const SCREEN_COLORS = ['#1e1c1b', '#3b2a1e', '#2a1712'];

/**
 * @param {object} options
 *   products: [{ name, thumbnail, video, link }], reducedMotion
 */
export function createProductsSet(options = {}) {
  const L = PRODUCTS_LAYOUT;
  const reduceMotion = !!options.reducedMotion;
  const PRODUCTS = (options.products || []).map((p, i) => ({ ...p, color: p.color || SCREEN_COLORS[i % 3] }));
  const rows = Math.max(1, Math.ceil(PRODUCTS.length / L.cols));
  // Fit extra rows into the original three-row stage framing.
  const tvScale = Math.min(1, 3 / rows);
  const group = new THREE.Group(); group.name = 'productsSet';
  const lights = new THREE.Group(); lights.name = 'productsLights';

  function canvasTex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); }
    return t;
  }
  const fiber = canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) { const v = 110 + Math.random() * 40; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
  }, 2);
  const felt = (hex, o) => new THREE.MeshStandardMaterial(Object.assign({ color: col(hex), roughness: 0.95, bumpMap: fiber, bumpScale: 0.012 }, o || {}));
  const M = {
    body: felt(0x2d2421), bezel: felt(0x161210), rim: felt(0xe2702a, { roughness: 0.7 }),
    copper: new THREE.MeshStandardMaterial({ color: col(0xd88a4e), roughness: 0.45, metalness: 0.35 }),
    wood: felt(0xc98552, { roughness: 0.75 }), remote: felt(0x1a1513, { roughness: 0.6 })
  };
  function mesh(geo, mat, parent, pos, rot, scl, noShadow) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); if (scl) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = !noShadow; m.receiveShadow = true; parent.add(m); return m;
  }
  function roundRect(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  }
  const extrude = (shape, depth, bevel) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 20 }); g.translate(0, 0, -depth / 2); return g; };

  // ---------- Cahaya layar ----------
  const screenGlow = new THREE.PointLight(0x9ab0ff, 0, 9, 1.6); screenGlow.position.set(0, 2.2, 1.2); lights.add(screenGlow);

  // ---------- Semut-semut TV (satu tekstur noise, digeser per frame) ----------
  const staticTex = canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = (Math.random() * 200) * (y % 3 ? 1 : 0.55); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
  }, 1);
  function thumb(p, i) {
    const t = canvasTex(400, 320, (g, w, h) => {
      g.fillStyle = p.color; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(242,242,242,.07)'; for (let x = 0; x < w; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      g.fillStyle = '#f2f2f2'; g.font = '300 44px "Outfit", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(p.name, w / 2, h / 2);
      g.fillStyle = 'rgba(242,242,242,.4)'; g.font = '400 14px "JetBrains Mono", monospace'; g.fillText('INDEPENDENT PRODUCT · ' + String(i + 1).padStart(2, '0'), w / 2, h / 2 + 46);
    });
    t.encoding = THREE.sRGBEncoding; return t;
  }

  // ---------- Dinding TV ----------
  const wall = new THREE.Group(); group.add(wall);
  const tvs = [];
  const screenGeo = (() => { const g = new THREE.PlaneGeometry(1.02, 0.8, 16, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.03 - (x * x * 0.03 + y * y * 0.04)); } g.computeVertexNormals(); return g; })();
  const bodyGeo = extrude(roundRect(1.55, 1.15, 0.2), 0.62, 0.05), bezelGeo = extrude(roundRect(1.12, 0.92, 0.14), 0.04, 0.02);
  const knobGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 20);
  PRODUCTS.forEach((p, i) => {
    const c = i % L.cols, r = Math.floor(i / L.cols);
    const home = new THREE.Vector3((c - (L.cols - 1) / 2) * L.gapX, L.wallY + (0.58 + (rows - 1 - r) * L.gapY) * tvScale, L.wallZ + (r - (rows - 1) / 2) * 0.06);
    const g = new THREE.Group(); g.position.copy(home); g.rotation.set(0, (c - 1.5) * -0.05, ((i * 37) % 7 - 3) * 0.006); wall.add(g);
    g.scale.setScalar(tvScale);
    mesh(bodyGeo, M.body, g);
    mesh(bezelGeo, M.bezel, g, [-0.18, 0, 0.33]);
    const scr = new THREE.MeshStandardMaterial({ map: thumb(p, i), emissive: col(0xffffff), emissiveIntensity: 0, roughness: 0.45, metalness: 0 });
    scr.emissiveMap = scr.map;
    // layar di depan bezel (acuan: z 0.34 — tertanam di bezel yang permukaannya di z 0.37, hanya tengahnya yang tampak)
    const screen = mesh(screenGeo, scr, g, [-0.18, 0, 0.385], null, null, true);
    const stMat = new THREE.MeshBasicMaterial({ map: staticTex, transparent: true, opacity: 1, depthWrite: false });
    mesh(screenGeo, stMat, g, [-0.18, 0, 0.39], null, null, true);
    [0.24, -0.08].forEach((y) => mesh(knobGeo, M.copper, g, [0.58, y, 0.36], [Math.PI / 2, 0, 0]));
    mesh(new THREE.BoxGeometry(0.16, 0.03, 0.02), M.rim, g, [0.58, -0.33, 0.37], null, null, true);
    if (r === 0) { [-0.25, 0.25].forEach((dx) => mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 6), M.copper, g, [dx * 0.6, 0.85, 0], [0, 0, dx * 1.6])); }
    if (r === rows - 1) [-0.55, 0.55].forEach((x) => mesh(new THREE.BoxGeometry(0.18, 0.12, 0.4), M.wood, g, [x, -0.63, 0]));
    tvs.push({ g, home, screen, scr, stMat, thumbTex: scr.map, videoUrl: p.video || null, video: null, tune: 0, shake: -9, paused: false });
  });

  // ---------- Remote (dipegang karakter) ----------
  // Ukuran total ±0.15 × 0.42 × 0.05 (termasuk bevel). +y = ujung IR, +z = muka tombol.
  function makeRemote() {
    const r = new THREE.Group(); r.name = 'remote';
    mesh(extrude(roundRect(0.12, 0.39, 0.05), 0.02, 0.015), M.remote, r);
    mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 16), M.rim, r, [0, 0.13, 0.028], [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 3; k++) mesh(new THREE.BoxGeometry(0.065, 0.02, 0.008), M.copper, r, [0, 0.03 - k * 0.06, 0.028]);
    return r;
  }

  // ---------- State ----------
  let now = 0, revealT0 = -1e9, sinkT0 = null, hovered = -1, focused = -1, entering = null;
  const listeners = {};
  function emit(name, detail) { (listeners[name] || []).slice().forEach((f) => f(detail)); }
  function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return () => { const l = listeners[name]; const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }
  function screenWorld(i, target = new THREE.Vector3()) { tvs[i].screen.updateWorldMatrix(true, false); return tvs[i].screen.getWorldPosition(target); }
  function reveal(instant) { revealT0 = instant ? now - 99 : now; sinkT0 = null; tvs.forEach((t) => { t.tune = 0; }); }
  function sink(instant) { sinkT0 = instant ? now - 99 : now; unfocus(); }
  function hide() { revealT0 = -1e9; sinkT0 = null; unfocus(); }
  function focus(i) { focused = i; tvs[i].paused = false; emit('focus', { index: i, product: PRODUCTS[i] }); }
  function unfocus() { focused = -1; entering = null; }
  function hit(i) { const k = i == null ? Math.max(0, focused) : i; tvs[k].shake = now; emit('hit', { index: k }); }
  function enter(i) { const k = i == null ? Math.max(0, focused) : i; entering = { t0: now, k }; }
  function setHovered(i) { if (i !== hovered) { hovered = i; emit('hover', { index: i }); } }
  function setPaused(i, p) { if (tvs[i]) tvs[i].paused = !!p; }
  function setThumbnail(i, url) {
    new THREE.TextureLoader().load(url, (t) => { t.encoding = THREE.sRGBEncoding; tvs[i].thumbTex = t; if (!tvs[i].video || tvs[i].video.el.paused) { tvs[i].scr.map = t; tvs[i].scr.emissiveMap = t; tvs[i].scr.needsUpdate = true; } });
  }
  function setVideo(i, url) { tvs[i].videoUrl = url; }
  PRODUCTS.forEach((p, i) => { if (p.thumbnail) setThumbnail(i, p.thumbnail); });
  // elemen video dibuat saat pertama kali dibutuhkan
  function ensureVideo(tv) {
    if (tv.video || !tv.videoUrl) return tv.video;
    const v = document.createElement('video');
    v.src = tv.videoUrl; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    const tex = new THREE.VideoTexture(v); tex.encoding = THREE.sRGBEncoding;
    tv.video = { el: v, tex };
    return tv.video;
  }
  // kamera untuk fokus / masuk ke layar TV ke-i (koordinat dunia)
  function cameraFor(i, mode) {
    const s = screenWorld(i);
    if (mode === 'enter') { const o = L.enterOffset; return { position: [s.x + o[0], s.y + o[1], s.z + o[2]], lookAt: [s.x, s.y, s.z] }; }
    const F = L.focus, y = (s.y + F.midY) / 2;
    return { position: [s.x + F.side, y + F.lift, s.z + F.dist], lookAt: [s.x + F.lookX, y, s.z] };
  }

  // ---------- Update ----------
  let visibleAny = false;
  function update(dt, t) {
    now += dt;
    // TV yang difokus selalu yang diputar; hover hanya pratinjau saat belum ada yang difokus
    // (dulu hover menang: setelah kamera pindah ke TV pilihan, kursor berada di atas TV lain → video yang salah diputar)
    const nt = now, active = focused >= 0 ? focused : hovered;
    visibleAny = false;
    tvs.forEach((tv, i) => {
      const c = i % L.cols, r = Math.floor(i / L.cols);
      // naik dari balik panggung, baris bawah dulu
      const p = clamp01((nt - revealT0 - (rows - 1 - r) * 0.15 - c * 0.05) / 0.8);
      let y = -5 * (1 - (reduceMotion ? (p > 0 ? 1 : 0) : easeOutBack(p)));
      if (sinkT0 != null) { const q = clamp01((nt - sinkT0 - r * 0.08) / 0.8); y -= 5.5 * q * q; }
      tv.g.position.set(tv.home.x, tv.home.y + y, tv.home.z);
      tv.g.visible = p > 0 && y > -8;
      if (tv.g.visible) visibleAny = true;
      // menyala: semut-semut lalu gambar
      const tune = clamp01((nt - revealT0 - 0.9 - i * 0.07) / 0.3);
      // pukulan: bergetar dan semut sesaat
      const k = clamp01((nt - tv.shake) / 0.55), sh = Math.sin(k * Math.PI * 6) * 0.06 * (1 - k) * (k < 1 ? 1 : 0);
      tv.g.position.x += sh; tv.g.rotation.z = ((i * 37) % 7 - 3) * 0.006 + sh * 0.6;
      const jolt = Math.sin(clamp01((nt - tv.shake) / 0.35) * Math.PI);
      tv.stMat.opacity = Math.max(1 - tune, jolt * 0.85);
      // redup kecuali yang di-hover / difokus
      const dim = active >= 0 && i !== active ? 0.35 : 1;
      tv.scr.emissiveIntensity += ((active === i ? 0.45 : 0.18) * dim - tv.scr.emissiveIntensity) * Math.min(1, dt * 8);
      tv.scr.color.setScalar(0.4 + 0.6 * dim);
      // video demo diputar hanya saat aktif (supaya ringan)
      const play = active === i && !tv.paused && tune >= 1 && group.visible;
      if (play && ensureVideo(tv) && tv.video.el.paused) { tv.video.el.play().catch(() => {}); tv.scr.map = tv.video.tex; tv.scr.emissiveMap = tv.video.tex; tv.scr.needsUpdate = true; }
      if (!play && tv.video && !tv.video.el.paused) {
        tv.video.el.pause();
        // dijeda dari tombol PAUSE: frame terakhir tetap tampil; selain itu kembali ke thumbnail
        if (!(tv.paused && focused === i)) { tv.scr.map = tv.thumbTex; tv.scr.emissiveMap = tv.thumbTex; tv.scr.needsUpdate = true; }
      }
    });
    staticTex.offset.set((t * 7.3) % 1, (t * 3.1) % 1);
    screenGlow.intensity = clamp01((nt - revealT0 - 1) / 1) * 0.5 * (sinkT0 == null ? 1 : 0) * (group.visible ? 1 : 0);
    if (entering && nt - entering.t0 > L.enteredAfter && !entering.done) {
      entering.done = true;
      emit('entered', { index: entering.k, product: PRODUCTS[entering.k], link: PRODUCTS[entering.k].link });
    }
  }

  function pauseAll() { tvs.forEach((tv) => { if (tv.video && !tv.video.el.paused) tv.video.el.pause(); }); }

  return {
    group, lights, wall,
    products: PRODUCTS, count: tvs.length,
    tvGroup: (i) => tvs[i].g,
    tvIndexOf(obj) { let o = obj; while (o) { const i = tvs.findIndex((t) => t.g === o); if (i >= 0) return i; o = o.parent; } return -1; },
    reveal, sink, hide, focus, unfocus, hit, enter, setHovered, setPaused, setThumbnail, setVideo, makeRemote, cameraFor, screenWorld,
    isPaused: (i) => !!(tvs[i] && tvs[i].paused),
    screenColor: (i) => PRODUCTS[i] ? PRODUCTS[i].color : '#1e1c1b',
    get hovered() { return hovered; },
    get focused() { return focused; },
    get anyVisible() { return visibleAny; },
    pauseAll, on, update,
    dispose() {
      pauseAll();
      tvs.forEach((tv) => { if (tv.video) { tv.video.tex.dispose(); tv.video.el.removeAttribute('src'); tv.video.el.load(); } if (tv.thumbTex) tv.thumbTex.dispose(); });
      disposeObject(group, lights);
      staticTex.dispose();
    }
  };
}

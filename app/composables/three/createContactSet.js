// Set Contact — porting dari 3d-asset/contact/contact-3d.html.
// Marquee bohlam (teks LET'S TALK dibuat HTML), papan sosial bertongkat, pesawat kertas, lembar resume, confetti.
// Tidak diporting: renderer/kamera, latar, lantai, panggung pratinjau, lampu global (kecuali lampu hangat
// rendah khas Contact, yang dipasang di grup `lights`).
import * as THREE from 'three';
import { disposeObject } from './dispose.js';

// Posisi papan sosial (x, z, tinggi tongkat) — urutan sama dengan data socials
export const CONTACT_LAYOUT = {
  signs: [{ x: -4.4, z: 0.7, h: 2.2 }, { x: -3.15, z: 1.1, h: 1.85 }, { x: 3.15, z: 1.1, h: 2.2 }, { x: 4.4, z: 0.7, h: 1.85 }],
  // marquee lebih tinggi dari acuan (y 3.75): karakter berdiri di depan tengah (0, 2) dan teks HTML di atasnya
  // tidak boleh menutupi kepala
  marquee: [0, 5.2, -1.6],
  email: [-2.2, 1.35, 0.4],      // kiri-bawah, di antara papan sosial & karakter (acuan: -3.6, 1.95, -0.6 menutupi papan)
  warm: 1.2,
  planeDur: 1.1, sheetDur: 1.0
};

const col = (h) => new THREE.Color(h).convertSRGBToLinear();
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOutBack = (p) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };

/**
 * @param {object} options
 *   socials: [{ label, url }], reducedMotion
 */
export function createContactSet(options = {}) {
  const L = CONTACT_LAYOUT;
  const reduceMotion = !!options.reducedMotion;
  const SIGNS = (options.socials || []).map((s, i) => ({ ...s, ...(L.signs[i] || { x: i, z: 1, h: 2 }) }));
  const group = new THREE.Group(); group.name = 'contactSet';
  const lights = new THREE.Group(); lights.name = 'contactLights';
  const props = new THREE.Group(); props.name = 'contactProps';   // pesawat, resume, confetti (bebas di dunia)
  group.add(props);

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
    board: felt(0x241c19), inset: felt(0x1a1412), rim: felt(0xe2702a, { roughness: 0.7 }), cream: felt(0xefe3d2),
    copper: new THREE.MeshStandardMaterial({ color: col(0xd88a4e), roughness: 0.45, metalness: 0.35 }),
    wood: felt(0xc98552, { roughness: 0.75 }),
    paper: new THREE.MeshStandardMaterial({ color: col(0xf2eadf), roughness: 0.8, side: THREE.DoubleSide })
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
  const glowTex = canvasTex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,140,50,0.95)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  function glowSprite(size, opacity) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(size, size, 1); return sp;
  }

  // ---------- Cahaya hangat rendah ----------
  const warm = new THREE.PointLight(0xff8a3a, 0, 10, 1.5); warm.position.set(0, 0.6, 2.6); lights.add(warm);

  // ---------- 1. Papan marquee (teks LET'S TALK dibuat HTML di atasnya) ----------
  const marquee = new THREE.Group(); group.add(marquee);
  const MW = 5.4, MH = 2.9;
  mesh(extrude(roundRect(MW, MH, 0.24), 0.14, 0.04), M.board, marquee);
  mesh(extrude(roundRect(MW + 0.14, MH + 0.14, 0.28), 0.06, 0.02), M.rim, marquee, [0, 0, -0.07]);
  mesh(extrude(roundRect(MW - 0.6, MH - 0.6, 0.14), 0.02, 0.01), M.inset, marquee, [0, 0, 0.09], null, null, true);
  [-1.9, 1.9].forEach((x) => mesh(new THREE.CylinderGeometry(0.02, 0.02, 5, 6), M.copper, marquee, [x, MH / 2 + 2.5, 0], null, null, true));
  const bulbs = [], perim = [];
  for (let i = 0; i < 16; i++) { const x = -MW / 2 + 0.2 + i * (MW - 0.4) / 15; perim.push([x, MH / 2 - 0.15], [x, -MH / 2 + 0.15]); }
  for (let i = 1; i < 7; i++) { const y = -MH / 2 + 0.15 + i * (MH - 0.3) / 7; perim.push([-MW / 2 + 0.15, y], [MW / 2 - 0.15, y]); }
  const bulbGeo = new THREE.SphereGeometry(0.055, 12, 8);
  perim.forEach(([x, y]) => {
    const mat = new THREE.MeshStandardMaterial({ color: col(0x7a3a1a), emissive: col(0xff8a3a), emissiveIntensity: 1.5, roughness: 0.3 });
    mesh(bulbGeo, mat, marquee, [x, y, 0.12], null, null, true);
    const gl = glowSprite(0.42, 0.3); gl.position.set(x, y, 0.16); marquee.add(gl);
    bulbs.push({ mat, gl, phase: Math.atan2(y, x) });
  });
  const MQ_HOME = new THREE.Vector3(...L.marquee);
  marquee.position.copy(MQ_HOME);

  // ---------- 2. Papan sosial bertongkat ----------
  function labelTex(text) {
    const t = canvasTex(512, 180, (g, w, h) => { g.fillStyle = '#efe3d2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1311'; g.font = '700 70px "Outfit", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4); });
    t.encoding = THREE.sRGBEncoding; return t;
  }
  const signs = SIGNS.map((s, i) => {
    const g = new THREE.Group(); group.add(g);
    const pivot = new THREE.Group(); g.add(pivot);
    mesh(new THREE.CylinderGeometry(0.045, 0.05, s.h, 8), M.wood, pivot, [0, s.h / 2, -0.06]);
    const face = new THREE.Group(); face.position.y = s.h + 0.22; pivot.add(face);
    mesh(extrude(roundRect(1.3, 0.46, 0.1), 0.08, 0.02), M.cream, face);
    const lm = new THREE.MeshStandardMaterial({ map: labelTex(s.label), roughness: 0.85 });
    mesh(new THREE.PlaneGeometry(1.2, 0.42), lm, face, [0, 0, 0.065], null, null, true);
    g.position.set(s.x, 0, s.z); g.rotation.y = s.x < 0 ? 0.18 : -0.18;
    return { g, pivot, face, data: s, wob: -9, hover: 0, i };
  });

  // ---------- 3. Pesawat kertas & lembar resume ----------
  const planeGeo = (() => {
    const geo = new THREE.BufferGeometry();
    const v = [0, 0, 0.5, -0.36, 0.02, -0.3, 0, 0, -0.3, 0, 0, 0.5, 0, 0, -0.3, 0.36, 0.02, -0.3, 0, 0, 0.5, 0, -0.13, -0.3, 0, 0, -0.3];
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.computeVertexNormals(); return geo;
  })();
  function makePlane() { const m = new THREE.Mesh(planeGeo, M.paper); m.castShadow = true; m.name = 'paperPlane'; return m; }
  const plane = makePlane(); plane.visible = false; props.add(plane);
  const sheetTex = canvasTex(256, 340, (g, w, h) => { g.fillStyle = '#f2eadf'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff6a1a'; g.fillRect(28, 30, 120, 16); g.fillStyle = '#b8a998'; for (let k = 0; k < 9; k++) g.fillRect(28, 80 + k * 26, k % 3 === 2 ? 130 : 200, 8); });
  sheetTex.encoding = THREE.sRGBEncoding;
  const sheetMat = new THREE.MeshStandardMaterial({ map: sheetTex, roughness: 0.8, side: THREE.DoubleSide });
  const sheetGeo = new THREE.PlaneGeometry(0.42, 0.56);
  function makeSheet() { const m = new THREE.Mesh(sheetGeo, sheetMat); m.castShadow = true; m.name = 'resumeSheet'; return m; }
  const sheet = makeSheet(); sheet.visible = false; props.add(sheet);

  // ---------- 4. Confetti ----------
  const conf = [];
  const confCols = [0xff6a1a, 0xd88a4e, 0xf2eadf].map((c) => new THREE.MeshStandardMaterial({ color: col(c), roughness: 0.7, side: THREE.DoubleSide }));
  const confGeo = new THREE.PlaneGeometry(0.09, 0.15);
  for (let i = 0; i < 70; i++) {
    const m = new THREE.Mesh(confGeo, confCols[i % 3]);
    m.visible = false; props.add(m);
    const r = (k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
    conf.push({ m, x: (r(1) - 0.5) * 12, z: (r(2) - 0.5) * 4 + 0.5, sp: 0.9 + r(3) * 0.8, d: r(4) * 0.8, sw: r(5) * 6 });
  }

  // ---------- State ----------
  let now = 0, lowerT0 = -1e9, signsT0 = -1e9, confT0 = -99, planeAnim = null, sheetAnim = null, hov = -1, light = 0;
  const listeners = {};
  function emit(name, detail) { (listeners[name] || []).slice().forEach((f) => f(detail)); }
  function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return () => { const l = listeners[name]; const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }
  function lower(instant) { lowerT0 = instant ? now - 99 : now; }
  function raiseSigns(instant) { signsT0 = instant ? now - 99 : now; }
  function hide() {
    if (planeAnim) land(planeAnim); if (sheetAnim) land(sheetAnim);
    lowerT0 = -1e9; signsT0 = -1e9; confT0 = -99; planeAnim = sheetAnim = null; plane.visible = sheet.visible = false;
  }
  function confetti() { confT0 = now; }
  // obj (opsional) = properti yang baru dilepas dari tangan (detach keepWorld): ia sendiri yang terbang, mulai dari
  // posisi, rotasi & skala dunianya saat dilepas — tidak meloncat ke objek lain.
  function launch(obj, fallback) {
    const o = obj || fallback;
    if (obj) { props.attach(obj); if (fallback.parent === props) fallback.visible = false; }
    o.visible = true;
    o.updateMatrixWorld();
    return { o, q0: o.quaternion.clone(), s0: o.scale.x, own: !!obj };
  }
  function throwPlane(from, obj) { planeAnim = { t0: now, from: (obj ? obj.getWorldPosition(new THREE.Vector3()) : from.clone()), ...launch(obj, plane) }; }
  function tossResume(from, obj) { sheetAnim = { t0: now, from: (obj ? obj.getWorldPosition(new THREE.Vector3()) : from.clone()), ...launch(obj, sheet) }; }
  function land(anim) { if (anim.own) props.remove(anim.o); else anim.o.visible = false; }
  function swat(i) { if (signs[i]) signs[i].wob = now; }
  function setHovered(i) { if (i !== hov) { hov = i; emit('hover', { index: i }); } }
  function signIndexOf(obj) { let o = obj; while (o) { const i = signs.findIndex((s) => s.face === o || s.g === o); if (i >= 0) return i; o = o.parent; } return -1; }
  function clickSign(i) { if (!signs[i]) return; signs[i].wob = now; emit('sign', { index: i, label: SIGNS[i].label, url: SIGNS[i].url }); }
  const aV = new THREE.Vector3();
  const ANCHORS = { marquee: () => aV.copy(marquee.position), email: () => aV.set(...L.email) };
  function anchors(camera, width, height) {
    const out = {};
    for (const k in ANCHORS) { const v = ANCHORS[k]().project(camera); out[k] = { x: (v.x * 0.5 + 0.5) * width, y: (-v.y * 0.5 + 0.5) * height }; }
    return out;
  }

  const bez = (a, b, c, t, out) => out.copy(a).multiplyScalar((1 - t) * (1 - t)).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(c, t * t);
  const B1 = new THREE.Vector3(), B2 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3();
  const QF = new THREE.Quaternion(), EF = new THREE.Euler();
  function update(dt, t) {
    now += dt;
    const nt = now;
    // marquee turun + bohlam berkejaran
    const lp = clamp01((nt - lowerT0) / 1.0);
    marquee.position.set(MQ_HOME.x, MQ_HOME.y + 7 * (1 - (reduceMotion ? (lp > 0 ? 1 : 0) : easeOutBack(lp))), MQ_HOME.z);
    marquee.visible = lp > 0;
    marquee.rotation.z = Math.sin(t * 1.1) * 0.006;
    bulbs.forEach((b) => { const w = 0.6 + 0.4 * Math.max(0, Math.sin(b.phase * 3 - t * 2.4)); b.mat.emissiveIntensity = 1.6 * w; b.gl.material.opacity = 0.3 * w; });
    // papan sosial naik, bergoyang, bergetar saat dicakar
    signs.forEach((s, i) => {
      const p = clamp01((nt - signsT0 - i * 0.1) / 0.7);
      s.g.position.y = -3 * (1 - (reduceMotion ? (p > 0 ? 1 : 0) : easeOutBack(p)));
      s.g.visible = p > 0;
      s.hover += ((hov === i ? 1 : 0) - s.hover) * Math.min(1, dt * 9);
      const k = clamp01((nt - s.wob) / 0.9), w = k < 1 ? Math.sin(k * Math.PI * 5) * 0.22 * (1 - k) : 0;
      s.pivot.rotation.z = w + Math.sin(t * 1.3 + i) * 0.02 + s.hover * 0.05;
      s.face.scale.setScalar(1 + s.hover * 0.06);
    });
    // confetti
    conf.forEach((c, i) => {
      const lt = nt - confT0 - c.d; c.m.visible = lt > 0 && lt < 5;
      if (!c.m.visible) return;
      c.m.position.set(c.x + Math.sin(lt * 2 + c.sw) * 0.3, 7 - lt * 1.6 * c.sp, c.z);
      c.m.rotation.set(lt * 4 + i, lt * 3 + c.sw, lt * 2);
    });
    // pesawat kertas terbang ke arah pengunjung
    if (planeAnim) {
      const A = planeAnim, o = A.o, p = clamp01((nt - A.t0) / L.planeDur), a = A.from;
      B1.set(a.x + 2, a.y + 2.4, a.z + 3); B2.set(a.x + 4, a.y + 1.2, 12.5);
      bez(a, B1, B2, p, P1); bez(a, B1, B2, Math.min(1, p + 0.02), P2);
      o.position.copy(P1); o.lookAt(P2);
      o.rotation.z += Math.sin(p * 9) * 0.2;
      // mulai dari orientasi saat dilepas, lalu mengikuti arah terbang
      const k = Math.min(1, p / 0.18);
      if (k < 1) { QF.copy(o.quaternion); o.quaternion.copy(A.q0).slerp(QF, k); }
      o.scale.setScalar(A.s0 + (1 - A.s0) * k);
      if (p >= 1) { planeAnim = null; land(A); emit('planeGone', {}); }
    }
    // lembar resume melayang ke pengunjung lalu "terunduh"
    if (sheetAnim) {
      const A = sheetAnim, o = A.o, p = clamp01((nt - A.t0) / L.sheetDur), a = A.from;
      o.position.copy(bez(a, B1.set(a.x + 1.2, a.y + 1.8, a.z + 2), B2.set(2.6, 1.6, 9), p, P1));
      EF.set(Math.sin(p * 6) * 0.5, p * Math.PI * 2, Math.sin(p * 4) * 0.3); QF.setFromEuler(EF);
      o.quaternion.copy(A.q0).slerp(QF, Math.min(1, p / 0.2));
      o.scale.setScalar(A.s0 * (1 + Math.sin(p * Math.PI) * 0.8 - p * 0.6));
      if (p >= 1) { sheetAnim = null; land(A); emit('resumeDone', {}); }
    }
    warm.intensity = L.warm * light * (group.visible ? 1 : 0);
  }

  return {
    group, lights, marquee,
    signs: signs.map((s) => s.g), signFaces: signs.map((s) => s.face), socials: SIGNS,
    lower, raiseSigns, hide, confetti, throwPlane, tossResume, swat, anchors, makePlane, makeSheet,
    setHovered, signIndexOf, clickSign,
    get hovered() { return hov; },
    signWorldPosition(i, target = new THREE.Vector3()) { return target.set(SIGNS[i].x, 0, SIGNS[i].z); },
    setLight: (k) => { light = k; },
    on, update,
    dispose() { disposeObject(group, lights); glowTex.dispose(); }
  };
}

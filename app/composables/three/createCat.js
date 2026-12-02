// Kucing felt oranye — porting dari 3d-asset/cat/kucing-3d.html.
// Geometri, material, mode (sleep / idle / walk / grumpy) dan action (angry, shake) dipertahankan;
// yang diganti hanya bagian khusus file standalone (renderer, UI, drag, clock sendiri, window.Kucing).
// Tambahan: action 'sideEye' (melirik sinis), override bentuk ekor saat tidur, titik ujung ekor,
// kepala mengikuti titik dunia (setLookTarget) dan geleng berkala saat cemberut (grumpyShake).
//
// Struktur: group (diposisikan & diputar dari luar) > root (dipakai sistem pose). Menghadap +z, ekor ke -z.
import * as THREE from 'three';
import { disposeObject } from './dispose.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const col = (hex) => new THREE.Color(hex).convertSRGBToLinear();

const BASE = {
  rootY: 0, bodyY: 0.42, pitch: 0, roll: 0, archY: 1, headX: 0, headY: 0, headZ: 0, headLift: 0,
  eye: 1, brow: 0, hiss: 0, spikes: 0, earsBack: 0,
  fl: 0, fr: 0, bl: 0, br: 0, tuck: 0,
  tailUp: 0.35, tailSide: 0, tailCurl: 0, tailPuff: 1, tailSquash: 1, swish: 0
};
export const CAT_MODES = ['sleep', 'idle', 'walk', 'grumpy', 'carried'];
// Saat berjalan, telapak bergerak ±0,32 unit per setengah siklus → kecepatan ≈ 0,1 × laju langkah (rad/detik).
// Pakai walkSpeed() untuk menggeser group supaya kaki tidak meluncur.
const WALK_STRIDE_K = 0.1;

/**
 * @param {object} [options]
 *   sleepTail: override pose ekor saat mode 'sleep' (mis. { tailCurl: 0.05 } agar ekor terjulur, tidak melingkar)
 *   grumpyShake: { every, dur, amp } — geleng berkala saat mode 'grumpy' (null = tidak menggeleng)
 */
export function createCat(options = {}) {
  let sleepTail = options.sleepTail || null;
  let grumpyShake = options.grumpyShake || null;

  // ---------- Material felt ----------
  const fiber = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const img = g.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) { const v = 110 + Math.random() * 90; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t;
  })();
  const felt = (hex, o) => new THREE.MeshStandardMaterial(Object.assign({ color: col(hex), roughness: 0.92, bumpMap: fiber, bumpScale: 0.006 }, o || {}));
  const M = {
    fur: felt(0xdc8640), stripe: felt(0x9a5226), cream: felt(0xf3dcc0), inner: felt(0xff7a3a),
    nose: felt(0xe0603a, { roughness: 0.5 }), dark: new THREE.MeshStandardMaterial({ color: col(0x1d1715), roughness: 0.4 }),
    eye: new THREE.MeshStandardMaterial({ color: col(0xf7f0e2), roughness: 0.25 }), mouth: felt(0x3a1a14)
  };
  const SPH = new THREE.SphereGeometry(1, 32, 24);
  function add(geo, mat, parent, pos, rot, scl, noShadow) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); if (scl) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = !noShadow; m.receiveShadow = true; parent.add(m); return m;
  }

  // ---------- Kucing ----------
  // Ukuran sejajar dengan karakter (tinggi karakter ±3,8 unit): kucing berdiri ±0,9 unit.
  const group = new THREE.Group(); group.name = 'cat';
  const root = new THREE.Group(); group.add(root);
  const body = new THREE.Group(); body.position.set(0, 0.42, 0); root.add(body);
  const torso = new THREE.Group(); body.add(torso);
  add(SPH, M.fur, torso, [0, 0, 0], null, [0.36, 0.3, 0.6]);
  add(SPH, M.cream, torso, [0, -0.11, 0.08], null, [0.28, 0.19, 0.46]);
  [-0.26, -0.02, 0.22].forEach((z, i) => add(SPH, M.stripe, torso, [0, 0.26 - Math.abs(z) * 0.12, z], [0.12 * (i - 1), 0, 0], [0.27, 0.05, 0.07]));
  // duri bulu (muncul saat marah)
  const spikes = new THREE.Group(); torso.add(spikes);
  const spikeGeo = new THREE.ConeGeometry(0.055, 0.2, 10);
  for (let i = 0; i < 9; i++) {
    const z = -0.46 + i * 0.105, y = 0.3 * Math.sqrt(Math.max(0, 1 - (z / 0.6) ** 2));
    add(spikeGeo, M.stripe, spikes, [0, y + 0.06, z], [-0.35, 0, 0]);
  }
  // kepala
  const head = new THREE.Group(); head.position.set(0, 0.2, 0.5); body.add(head);
  add(SPH, M.fur, head, [0, 0.08, 0.06], null, [0.3, 0.27, 0.27]);
  const ears = [];
  [-1, 1].forEach((s) => {
    const e = new THREE.Group(); e.position.set(0.15 * s, 0.3, 0.02); e.rotation.z = -0.32 * s; head.add(e);
    add(new THREE.ConeGeometry(0.1, 0.22, 16), M.fur, e, [0, 0.08, 0]);
    add(new THREE.ConeGeometry(0.06, 0.15, 16), M.inner, e, [0, 0.07, 0.04]);
    ears.push(e);
  });
  add(SPH, M.cream, head, [0, -0.02, 0.29], null, [0.14, 0.09, 0.1]);
  add(SPH, M.nose, head, [0, 0.045, 0.385], null, [0.035, 0.026, 0.026]);
  const eyes = [], lids = [], brows = [];
  [-1, 1].forEach((s) => {
    const e = new THREE.Group(); e.position.set(0.11 * s, 0.12, 0.27); head.add(e);
    add(SPH, M.eye, e, [0, 0, 0], null, [0.065, 0.075, 0.03], true);
    add(new THREE.BoxGeometry(0.022, 0.1, 0.01), M.dark, e, [0, 0, 0.028], null, null, true);
    eyes.push(e);
    const lid = add(new THREE.TorusGeometry(0.05, 0.011, 8, 16, Math.PI), M.dark, head, [0.11 * s, 0.13, 0.3], [0, 0, Math.PI], null, true);
    lids.push(lid);
    const br = add(new THREE.BoxGeometry(0.1, 0.022, 0.02), M.dark, head, [0.11 * s, 0.22, 0.29], [0, 0, 0.45 * s], null, true);
    brows.push(br);
  });
  const hiss = new THREE.Group(); hiss.position.set(0, -0.08, 0.32); head.add(hiss);
  add(SPH, M.mouth, hiss, [0, 0, 0], null, [0.06, 0.05, 0.03], true);
  [-1, 1].forEach((s) => add(new THREE.ConeGeometry(0.012, 0.035, 8), M.eye, hiss, [0.028 * s, 0.03, 0.02], [Math.PI, 0, 0], null, true));
  [-1, 1].forEach((s) => [0.02, -0.02].forEach((dy, k) => {
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 5), M.dark, head, [0.18 * s, -0.01 + dy, 0.31], [0, 0, Math.PI / 2 + (k ? -0.12 : 0.12) * s], null, true);
  }));
  // kaki
  const legs = {};
  [['fl', 1, 0.33], ['fr', -1, 0.33], ['bl', 1, -0.36], ['br', -1, -0.36]].forEach(([k, s, z]) => {
    const g = new THREE.Group(); g.position.set(0.17 * s, -0.12, z); body.add(g);
    add(new THREE.CylinderGeometry(0.07, 0.065, 0.32, 14), M.fur, g, [0, -0.15, 0]);
    add(SPH, M.cream, g, [0, -0.31, 0.03], null, [0.075, 0.05, 0.09]);
    legs[k] = g;
  });
  // ekor: rantai segmen supaya bisa melingkar, tegak, dan mengembang
  const tailRoot = new THREE.Group(); tailRoot.position.set(0, 0.04, -0.56); body.add(tailRoot);
  const tail = []; let parent = tailRoot;
  for (let i = 0; i < 9; i++) {
    const seg = new THREE.Group(); if (i) seg.position.z = -0.13; parent.add(seg);
    const r = 0.065 - i * 0.003;
    add(new THREE.CylinderGeometry(r, r, 0.15, 12), i > 6 ? M.stripe : M.fur, seg, [0, 0, -0.065], [Math.PI / 2, 0, 0]);
    add(SPH, i > 6 ? M.stripe : M.fur, seg, [0, 0, -0.13], null, [r, r, r]);
    tail.push(seg); parent = seg;
  }
  // ujung ekor (sedikit di luar bola terakhir) — titik yang terinjak
  const tailTip = new THREE.Object3D(); tailTip.position.z = -0.16; parent.add(tailTip);

  // ---------- Pose ----------
  function modePose(m, t) {
    const P = Object.assign({}, BASE);
    if (m === 'sleep') {
      const br = Math.sin(t * 1.6);
      Object.assign(P, { bodyY: 0.24, tuck: 1, eye: 0, headX: 0.35, headLift: -0.08, tailUp: -0.12, tailCurl: 0.32, archY: 1 + 0.035 * br });
      P.headZ = 0.05 * Math.sin(t * 0.5); P.earsBack = 0.15 * Math.max(0, Math.sin(t * 2.3) - 0.85) * 6;
      if (sleepTail) Object.assign(P, sleepTail);
    } else if (m === 'walk') {
      const ph = walkPh, s = Math.sin(ph);
      Object.assign(P, { fl: 0.5 * s, br: 0.5 * s, fr: -0.5 * s, bl: -0.5 * s, tailUp: 0.9, swish: 0.25 });
      P.bodyY = 0.42 + Math.abs(Math.cos(ph)) * 0.02; P.headY = 0.05 * Math.sin(ph * 0.5);
    } else if (m === 'grumpy') {
      Object.assign(P, { pitch: -0.42, bodyY: 0.36, bl: 1.25, br: 1.25, fl: 0.42, fr: 0.42, eye: 0.7, brow: 1, tailUp: 0.15, tailSide: 0.5, swish: 0.55 });
      P.headX = -0.3; P.earsBack = 0.5;
      // menatap titik yang diatur (mis. foto di billboard), kalau tidak ada: menoleh ke samping
      P.headY = look.on ? look.yaw : -0.25 + 0.1 * Math.sin(t * 0.6);
      if (look.on) P.headX = Math.max(-0.75, Math.min(0.2, -0.3 + 0.45 - look.pitch));
      if (grumpyShake) {
        const G = grumpyShake, c = t % G.every;
        P.headY += G.amp * Math.sin(c * 13) * smooth(0, 0.15, c) * (1 - smooth(G.dur - 0.25, G.dur, c));
      }
    } else if (m === 'carried') {
      // digendong (Another World): badan meringkuk kecil, kaki terlipat, ekor menjuntai
      const br = Math.sin(t * 1.9);
      Object.assign(P, { bodyY: 0.3, tuck: 0.85, archY: 1.08 + 0.02 * br, pitch: 0.08, eye: 0.85, headX: 0.15, headLift: -0.02,
        tailUp: -1.25, tailCurl: 0.02, tailSide: 0.15, swish: 0.12, earsBack: 0.2 });
      P.headY = 0.5 + 0.12 * Math.sin(t * 0.7);          // menoleh ke arah kamera (badan menyamping)
    } else { // idle: duduk santai
      Object.assign(P, { pitch: -0.42, bodyY: 0.36, bl: 1.25, br: 1.25, fl: 0.42, fr: 0.42, tailUp: 0.1, tailSide: 0.6, swish: 0.15 });
      P.headX = -0.32; P.headY = 0.15 * Math.sin(t * 0.4);
    }
    P._t = t;
    return P;
  }
  // Marah karena ekor terinjak: ekor gepeng → melompat → punggung melengkung, bulu berdiri, ekor mengembang, mendesis
  const ACTIONS = {
    angry: { label: 'Marah (ekor terinjak)', dur: 2.8, next: 'grumpy', fn(t, P) {
      const leap = Math.sin(smooth(0.06, 0.5, t) * Math.PI) * 0.6;
      const a = smooth(0.1, 0.32, t);
      Object.assign(P, { tuck: 0, pitch: 0, eye: 1, brow: 1, earsBack: 1 });
      P.rootY = leap; P.bodyY = 0.42 + 0.12 * a; P.archY = 1 + 0.35 * a; P.spikes = a;
      P.fl = -0.12 * a; P.fr = -0.12 * a; P.bl = 0.12 * a; P.br = 0.12 * a;
      P.headX = 0.25 * a; P.headLift = -0.05 * a; P.headZ = Math.sin(t * 30) * 0.06 * smooth(0.3, 0.4, t) * (1 - smooth(1.2, 1.4, t));
      P.hiss = smooth(0.15, 0.3, t) * (1 - smooth(2.3, 2.6, t));
      P.tailUp = lerp(P.tailUp, 1.45, a); P.tailCurl = -0.05 * a; P.tailSide = 0; P.tailPuff = 1 + 0.9 * a; P.swish = 0;
      P.tailSquash = t < 0.12 ? 0.45 : 1;
    } },
    shake: { label: 'Geleng', dur: 1.2, fn(t, P) { P.headY += 0.4 * Math.sin(t * 14) * (1 - t / 1.2); } },
    swat: { label: 'Mencakar', dur: 0.8, fn(t, P) {
      const k = Math.sin(Math.min(1, t / 0.5) * Math.PI);
      P.fl = -1.25 * k; P.pitch = -0.12 * k; P.headX += 0.12 * k; P.brow = 1; P.eye = 0.85; P.earsBack = 0.6 * k;
    } },
    bow: { label: 'Membungkuk', dur: 1.6, fn(t, P) {
      const k = Math.sin(Math.min(1, t / 1.4) * Math.PI);
      P.pitch = 0.18 * k; P.headX += 0.65 * k; P.eye = 1 - 0.7 * k; P.tailUp = 0.35 + 0.9 * k; P.brow = 0;
    } },
    startle: { label: 'Kaget', dur: 0.8, fn(t, P) {
      const k = Math.sin(Math.min(1, t / 0.55) * Math.PI);
      P.rootY = 0.38 * k; P.eye = 1; P.brow = 1; P.earsBack = 1; P.tailUp = 1.4; P.tailPuff = 1 + 0.6 * k; P.archY = 1 + 0.15 * k;
      P.fl = -0.3 * k; P.fr = -0.3 * k; P.bl = 0.3 * k; P.br = 0.3 * k; P.tuck = 0;
    } },
    // lompatan melengkung (posisi group digerakkan dari luar): badan memanjang, kaki depan meraih
    leap: { label: 'Melompat', dur: 0.9, fn(t, P) {
      const k = Math.sin(Math.min(1, t / 0.9) * Math.PI);
      Object.assign(P, { tuck: 0, pitch: -0.25 * Math.cos(t / 0.9 * Math.PI), eye: 1, earsBack: 0.4 * k });
      P.bodyY = 0.42; P.archY = 1 - 0.08 * k; P.fl = P.fr = -0.9 * k; P.bl = P.br = 0.8 * k; P.tailUp = 0.6; P.swish = 0;
    } },
    // Melirik sinis ke pengunjung: kepala menoleh ke kamera, mata menyipit, alis turun
    // Another World: mendesis & bulu berdiri (elemen 'angry' tanpa lompatan)
    hiss: { label: 'Mendesis', dur: 1.8, fn(t, P) {
      const a = smooth(0.05, 0.3, t);
      P.archY = lerp(P.archY, 1.3, a); P.spikes = a; P.hiss = smooth(0.1, 0.25, t) * (1 - smooth(1.4, 1.75, t));
      P.brow = 1; P.eye = 1; P.earsBack = a; P.tailPuff = 1 + 0.8 * a; P.tailUp = lerp(P.tailUp, 1.3, a); P.swish = 0;
      P.headZ = Math.sin(t * 28) * 0.04 * a;
    } },
    dizzyShake: { label: 'Pusing', dur: 1.6, fn(t, P) {
      const d = 1 - smooth(0.9, 1.6, t);
      P.headY += 0.45 * Math.sin(t * 13) * d; P.headZ = 0.18 * Math.sin(t * 7) * d; P.roll = 0.06 * Math.sin(t * 6) * d;
      P.eye = 0.55 + 0.45 * (1 - d); P.earsBack = 0.4 * d;
    } },
    sideEye: { label: 'Lirik sinis', dur: 1.8, fn(t, P) {
      const k = smooth(0, 0.35, t) * (1 - smooth(1.4, 1.8, t));
      P.headY = lerp(P.headY, viewer.on ? viewer.yaw : 0.75, k); P.headX = lerp(P.headX, -0.15, k);
      P.eye = lerp(P.eye, 0.38, k); P.brow = 1; P.earsBack = lerp(P.earsBack, 0.8, k);
    } }
  };

  function applyPose(P) {
    root.position.y = P.rootY;
    body.position.y = P.bodyY; body.rotation.set(P.pitch, 0, P.roll);
    torso.scale.set(1, P.archY, 1);
    spikes.scale.set(1, Math.max(0.001, P.spikes), 1); spikes.visible = P.spikes > 0.02;
    head.rotation.set(P.headX, P.headY, P.headZ);
    head.position.set(0, 0.2 + P.headLift + (P.archY - 1) * 0.12, 0.5);
    ears.forEach((e, i) => { e.rotation.x = -0.6 * P.earsBack; e.rotation.z = (i ? 1 : -1) * (-0.32 - 0.5 * P.earsBack); });
    eyes.forEach((e) => { e.scale.y = Math.max(0.001, P.eye); e.visible = P.eye > 0.05; });
    lids.forEach((l) => { l.visible = P.eye < 0.3; });
    brows.forEach((b) => { b.visible = P.brow > 0.05; b.scale.x = Math.max(0.001, P.brow); });
    hiss.scale.set(1, Math.max(0.001, P.hiss), 1); hiss.visible = P.hiss > 0.03;
    // kaki: saat tidur dilipat ke bawah badan
    const tk = P.tuck;
    legs.fl.rotation.x = P.fl - 1.35 * tk; legs.fr.rotation.x = P.fr - 1.35 * tk;
    legs.bl.rotation.x = P.bl + 1.35 * tk; legs.br.rotation.x = P.br + 1.35 * tk;
    // ekor
    const sw = P.swish, t = P._t || 0;
    tail.forEach((s, i) => {
      s.rotation.x = i === 0 ? P.tailUp : (P.tailUp > 0.8 ? -0.04 : 0.08) + P.tailCurl * 0.3;
      s.rotation.y = (i === 0 ? P.tailSide : P.tailCurl) + sw * 0.35 * Math.sin(t * 2.6 - i * 0.5);
      if (i === 0) s.scale.set(P.tailPuff, P.tailPuff * P.tailSquash, 1);   // diskalakan sekali di pangkal; ruas lain mewarisi
    });
  }

  // ---------- Arah pandang ke titik dunia ----------
  // yaw/pitch kepala relatif terhadap arah hadap group (dihitung ulang tiap frame di update)
  const look = { on: false, point: new THREE.Vector3(), yaw: 0, pitch: 0 };
  const viewer = { on: false, point: new THREE.Vector3(), yaw: 0, pitch: 0 };
  const lv = new THREE.Vector3();
  function aim(o) {
    if (!o.on) return;
    group.updateMatrixWorld(true);
    lv.copy(o.point); group.worldToLocal(lv);
    const flat = Math.hypot(lv.x, lv.z) || 1e-6;
    o.yaw = Math.max(-1.2, Math.min(1.2, Math.atan2(lv.x, lv.z)));
    o.pitch = Math.atan2(lv.y - 0.85, flat);
  }

  // ---------- State ----------
  let walkPh = 0, walkRate = 7;
  let now = 0, mode = CAT_MODES.includes(options.mode) ? options.mode : 'sleep';
  let current = null, curStart = 0, curSpeed = 1, fadeFrom = null, fadeStart = -9, fadeDur = 0.45, lastOut = null;
  const modeListeners = [];
  function snapshot() { fadeFrom = lastOut ? Object.assign({}, lastOut) : null; fadeStart = now; }
  function setMode(m, opts = {}) {
    if (!CAT_MODES.includes(m)) return;
    if (opts.instant) { fadeFrom = null; lastOut = null; } else snapshot();
    fadeDur = 0.45; mode = m; current = null;
    modeListeners.forEach((cb) => cb(m));
  }
  // play(nama mode) = setMode. opts.duration mengatur ulang durasi action.
  function play(name, opts = {}) {
    if (CAT_MODES.includes(name)) return setMode(name, opts);
    const A = ACTIONS[name];
    if (!A) return;
    snapshot(); fadeDur = name === 'angry' ? 0.12 : 0.45;
    current = name; curStart = now; curSpeed = opts.duration ? A.dur / opts.duration : 1;
  }

  function update(dt, t) {
    now = t;
    walkPh += dt * walkRate;
    aim(look); aim(viewer);
    let out = modePose(mode, t), env = 0;
    if (current) {
      const A = ACTIONS[current], lt = (t - curStart) * curSpeed;
      if (lt >= A.dur) {
        current = null;
        if (A.next) { snapshot(); mode = A.next; modeListeners.forEach((cb) => cb(mode)); }
      } else {
        const P1 = Object.assign({}, out); A.fn(lt, P1);
        env = smooth(0, 0.08, lt) * (A.next ? 1 : 1 - smooth(A.dur - 0.3, A.dur, lt));
        const o = {}; for (const k in out) o[k] = typeof out[k] === 'number' ? lerp(out[k], P1[k], env) : out[k]; out = o;
      }
    }
    if (fadeFrom) {
      const f = smooth(0, fadeDur, t - fadeStart);
      if (f >= 1) fadeFrom = null; else for (const k in out) if (k !== '_t') out[k] = lerp(fadeFrom[k], out[k], f);
    }
    lastOut = Object.assign({}, out);
    applyPose(out);
  }

  update(0, 0);

  return {
    group,
    modes: CAT_MODES.slice(),
    actions: Object.keys(ACTIONS),
    get mode() { return mode; },
    get current() { return current; },
    play, setMode, update,
    setSleepTail(o) { sleepTail = o || null; },
    // laju langkah (rad/detik) & kecepatan berjalan yang cocok dengannya (unit/detik)
    setWalkRate(r) { walkRate = r; },
    walkSpeed() { return WALK_STRIDE_K * walkRate; },
    dispose() { disposeObject(group); },
    setGrumpyShake(o) { grumpyShake = o || null; },
    // titik dunia yang ditatap saat cemberut (null = bebas)
    setLookTarget(p) { look.on = !!p; if (p) look.point.copy(p); },
    // posisi pengunjung (kamera) untuk 'sideEye'
    setViewer(p) { viewer.on = !!p; if (p) viewer.point.copy(p); },
    onModeChange(cb) { modeListeners.push(cb); return () => { const i = modeListeners.indexOf(cb); if (i >= 0) modeListeners.splice(i, 1); }; },
    getTailTipWorldPosition(target = new THREE.Vector3()) { group.updateMatrixWorld(true); return tailTip.getWorldPosition(target); },
    getHeadWorldPosition(target = new THREE.Vector3()) { return head.getWorldPosition(target); }
  };
}

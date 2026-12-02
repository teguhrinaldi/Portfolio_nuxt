// Karakter 3D (maskot) — porting dari 3d-asset/character/karakter-3d.html.
// Geometri, material, dan sistem pose (idlePose + ACTIONS + applyPose) dipertahankan;
// yang diganti hanya bagian khusus file standalone (UI, URL params, window.Karakter, postMessage, clock sendiri).
// Tambahan: tangan 4 jari + jempol (curlL/curlR), action tiredSlow / knock / hello, gaze, dan solver jangkauan tangan.
//
// Struktur: group (diposisikan oleh timeline di dunia) > root (dipakai sistem pose, kaki di y = 0).
import * as THREE from 'three';
import { disposeObject } from './dispose.js';

// ---------- Konstanta animasi ----------
// Capek versi lambat (detik, relatif terhadap mulainya action 'tiredSlow')
export const TIRED_SLOW = {
  bendEnd: 1.0,          // 0 → 1.0: perlahan membungkuk, tangan ke lutut
  pantEnd: 4.2,          // 1.0 → 4.2: ngos-ngosan berat
  standEnd: 5.4,         // 4.2 → 5.4: perlahan berdiri tegak
  inhaleEnd: 5.85,       // 5.4 → 5.85: tarik napas panjang (dada naik)
  end: 6.5,              // 5.85 → 6.5: hembuskan (bahu turun) sambil seka keringat, lalu senyum
  breathHz: 0.9,         // ritme napas saat ngos-ngosan (~1 Hz)
  glances: [1.8, 3.2],   // kepala terangkat melirik pengunjung
  glanceDur: 0.75,
  sweatRate: 0.42,       // kecepatan tetes keringat (idle 0.75)
  // melambai sambil membungkuk ngos-ngosan (opening): [mulai, selesai] & kecepatan lambaian
  wave: [1.05, 4.0],
  waveHz: 1.9
};
// Dadah close-up (telapak terbuka menghadap kamera)
export const HELLO = { swingHz: 1.45 };
// Titik waktu di dalam action (detik sejak action dimulai)
export const THROW_RELEASE = 0.45;   // throwL: benda lepas dari tangan kiri
export const SMACK_HIT = 0.3;        // smackLeft: telapak kanan mengenai TV
// Another World
export const CROUCH_JUMP = { dur: 1.4, crouch: [0.2, 0.6], takeoff: 0.6 };   // crouchJump: jongkok 0.2–0.6, event 'takeoff' di 0.6
// Proporsi tangan khas designer toy (relatif terhadap tangan mitten asli)
const HAND_SCALE = 1.3;
// rootY di atas nilai ini = sedang melayang (fase lari tanpa kaki menapak)
const LIFT_AIR = 0.02;

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const col = (hex) => new THREE.Color(hex).convertSRGBToLinear();
// Naik lalu turun lagi: 0 di luar [a, b], 1 di tengah, transisi selebar `edge`
const bump = (a, b, x, edge) => smooth(a, a + edge, x) * (1 - smooth(b - edge, b, x));

// ---------- Helper geometri ----------
function add(geo, mat, parent, pos, rot, scale, noShadow) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = !noShadow; m.receiveShadow = true;
  parent.add(m); return m;
}
function roundRect(w, h, r) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function roundRectPath(w, h, r) {
  const p = new THREE.Path(); const x = -w / 2, y = -h / 2;
  p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r);
  p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r);
  p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y);
  return p;
}
const UP = new THREE.Vector3(0, 1, 0);
function link(a, b, radius, mat, parent) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = add(new THREE.CylinderGeometry(radius, radius, len, 10), mat, parent);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize());
  return m;
}
function noiseTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 105 + Math.random() * 100;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5);
  return t;
}

// Kaki: paha 0.6, betis 0.56, kaki 0.16 (lihat applyPose)
const legDepth = (h, k, f) => 0.6 * Math.cos(h) + 0.56 * Math.cos(h + k) + 0.16 * Math.cos(h + k + f);
const legReach = (h, k, f) => -(0.6 * Math.sin(h) + 0.56 * Math.sin(h + k) + 0.16 * Math.sin(h + k + f));

// ---------- Sinkron langkah dengan jarak tempuh (anti kaki meluncur) ----------
// Pose kaki dievaluasi pada fase tertentu: kedalaman (untuk tahu kaki mana yang menapak) & jangkauan maju.
const strideP = {};
function sampleLegs(legs, ph, out) {
  strideP.legLx = strideP.legRx = strideP.kneeL = strideP.kneeR = strideP.footL = strideP.footR = 0;
  strideP.torsoX = strideP.torsoY = strideP.headY = 0;
  legs(strideP, ph);
  out.dL = legDepth(strideP.legLx, strideP.kneeL, strideP.footL); out.zL = legReach(strideP.legLx, strideP.kneeL, strideP.footL);
  out.dR = legDepth(strideP.legRx, strideP.kneeR, strideP.footR); out.zR = legReach(strideP.legRx, strideP.kneeR, strideP.footR);
  return out;
}
// Panjang rata-rata satu siklus (dua langkah) = 2 × jangkauan kaki depan–belakang
const cycS = {};
function cycleLength(legs) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 32; i++) { sampleLegs(legs, (i / 32) * Math.PI * 2, cycS); lo = Math.min(lo, cycS.zL); hi = Math.max(hi, cycS.zL); }
  return Math.max(0.2, 2 * (hi - lo));
}
// Perubahan fase untuk jarak tempuh `distance`. Selama ada kaki yang menapak, fase dimajukan dengan laju
// yang membuat kaki itu diam di dunia (kaki bergerak relatif ke pinggul sejauh -distance). Saat melayang
// (lari) atau tidak ada kaki yang bergerak ke arah yang benar, pakai laju rata-rata.
const s0 = {}, s1 = {}, s2 = {};
function phaseStep(legs, ph, distance, airborne) {
  const avg = (distance / cycleLength(legs)) * Math.PI * 2;
  if (airborne) return avg;
  const E = 0.01;
  sampleLegs(legs, ph, s0); sampleLegs(legs, ph - E, s1); sampleLegs(legs, ph + E, s2);
  const deepest = Math.max(s0.dL, s0.dR);
  let best = null;
  [['dL', 'zL'], ['dR', 'zR']].forEach(([d, z]) => {
    if (s0[d] < deepest - 0.02) return;                  // kaki ini tidak menyentuh lantai
    const dzdph = (s2[z] - s1[z]) / (2 * E);
    if (Math.abs(dzdph) < 1e-4) return;
    const step = -distance / dzdph, ratio = step / avg;
    if (ratio <= 0.25 || ratio > 3) return;               // arah salah / terlalu ekstrem
    if (!best || s0[d] > best.depth) best = { depth: s0[d], step };
  });
  return best ? best.step : avg;
}

export function createCharacter(options = {}) {
  const reducedMotion = !!options.reducedMotion;

  // ---------- Material ----------
  const fabricBump = noiseTexture();
  const M = {
    skin:   new THREE.MeshStandardMaterial({ color: col(0xf0b592), roughness: 0.48 }),
    fabric: new THREE.MeshStandardMaterial({ color: col(0x2a2928), roughness: 0.95, bumpMap: fabricBump, bumpScale: 0.012 }),
    lapel:  new THREE.MeshStandardMaterial({ color: col(0x323130), roughness: 0.9, bumpMap: fabricBump, bumpScale: 0.01 }),
    knit:   new THREE.MeshStandardMaterial({ color: col(0x161616), roughness: 1.0, bumpMap: fabricBump, bumpScale: 0.02 }),
    hair:   new THREE.MeshStandardMaterial({ color: col(0x1d1b1a), roughness: 0.55 }),
    dark:   new THREE.MeshStandardMaterial({ color: col(0x1a1817), roughness: 0.6 }),
    cream:  new THREE.MeshStandardMaterial({ color: col(0xe8dfd3), roughness: 0.65 }),
    shoe:   new THREE.MeshStandardMaterial({ color: col(0x1f1e1e), roughness: 0.45 }),
    eye:    new THREE.MeshStandardMaterial({ color: col(0x2b1a12), roughness: 0.25 }),
    shine:  new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth:  new THREE.MeshStandardMaterial({ color: col(0x4a2620), roughness: 0.6 }),
    silver: new THREE.MeshStandardMaterial({ color: col(0xc3c6cc), metalness: 0.85, roughness: 0.3 }),
    sweat:  new THREE.MeshPhysicalMaterial({ color: col(0xa8dcff), roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 }),
    lens:   new THREE.MeshPhysicalMaterial({ color: col(0xff5d16), roughness: 0.12, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.68 }),
    frame:  new THREE.MeshStandardMaterial({ color: col(0xff5a12), roughness: 0.3, transparent: true, opacity: 0.94 }),
    watch:  new THREE.MeshStandardMaterial({ color: col(0x121212), roughness: 0.35, metalness: 0.3 })
  };

  const SPHERE = new THREE.SphereGeometry(1, 32, 24);
  const SPHERE_LO = new THREE.SphereGeometry(1, 16, 12);

  // ---------- Karakter ----------
  const group = new THREE.Group(); group.name = 'character';
  const root = new THREE.Group(); group.add(root);
  const hips = new THREE.Group(); hips.position.y = 1.32; root.add(hips);
  const J = {};

  function buildLeg(side) {
    const leg = new THREE.Group(); leg.position.set(0.2 * side, 0, 0); hips.add(leg);
    add(new THREE.CylinderGeometry(0.19, 0.2, 0.64, 28), M.fabric, leg, [0, -0.3, 0]);          // paha
    const knee = new THREE.Group(); knee.position.y = -0.6; leg.add(knee);
    add(SPHERE, M.fabric, knee, [0, 0, 0], null, [0.2, 0.2, 0.2]);                             // lutut
    add(new THREE.CylinderGeometry(0.2, 0.218, 0.58, 28), M.fabric, knee, [0, -0.27, 0]);      // betis
    add(new THREE.CylinderGeometry(0.222, 0.226, 0.07, 28), M.fabric, knee, [0, -0.54, 0]);    // lipatan bawah celana
    const ankle = new THREE.Group(); ankle.position.y = -0.56; knee.add(ankle);
    const shoe = new THREE.Group(); shoe.position.set(0.02 * side, -0.16, 0.07); ankle.add(shoe);
    if (side === 1) { J.kneeL = knee; J.footL = ankle; } else { J.kneeR = knee; J.footR = ankle; }
    // Titik tengah telapak (dasar sol) — dipakai untuk momen injakan (getFootWorldPosition)
    const sole = new THREE.Object3D(); shoe.add(sole);
    if (side === 1) J.soleL = sole; else J.soleR = sole;
    const soleGeo = new THREE.ExtrudeGeometry(roundRect(0.36, 0.62, 0.16), { depth: 0.07, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
    add(soleGeo, M.cream, shoe, [0, 0.0, 0], [-Math.PI / 2, 0, 0]);
    add(SPHERE, M.shoe, shoe, [0, 0.13, -0.03], null, [0.165, 0.13, 0.27]);
    add(SPHERE, M.cream, shoe, [0, 0.12, 0.13], null, [0.158, 0.1, 0.15]);    // toe box krem
    add(SPHERE, M.cream, shoe, [0.11 * side, 0.15, -0.02], [0, 0, 0], [0.07, 0.06, 0.15]); // panel samping
    add(SPHERE, M.shoe, shoe, [0.0, 0.15, 0.19], null, [0.12, 0.06, 0.08]);    // overlay depan hitam
    add(new THREE.CylinderGeometry(0.14, 0.15, 0.1, 20), M.shoe, shoe, [0, 0.23, -0.07]); // kerah sepatu
    return leg;
  }
  J.legL = buildLeg(1); J.legR = buildLeg(-1);

  const torso = new THREE.Group(); hips.add(torso); J.torso = torso;
  add(new THREE.CylinderGeometry(0.44, 0.43, 1.0, 36), M.fabric, torso, [0, 0.42, 0], null, [1, 1, 0.72]);
  add(new THREE.SphereGeometry(0.44, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.fabric, torso, [0, 0.92, 0], null, [1, 0.32, 0.72]);
  add(new THREE.CylinderGeometry(0.43, 0.465, 0.24, 36), M.fabric, torso, [0, -0.19, 0], null, [1, 1, 0.74]);

  // Bukaan jas: turtleneck terlihat di tengah
  const vShape = new THREE.Shape();
  vShape.moveTo(-0.08, -0.32); vShape.lineTo(0.08, -0.32); vShape.lineTo(0.17, 0.98); vShape.lineTo(-0.17, 0.98); vShape.closePath();
  add(new THREE.ExtrudeGeometry(vShape, { depth: 0.03, bevelEnabled: false }), M.knit, torso, [0, 0, 0.292]);
  // Lapel
  function lapel(side) {
    const s = new THREE.Shape();
    s.moveTo(0.17 * side, 0.98); s.lineTo(0.085 * side, 0.36); s.lineTo(0.2 * side, 0.6); s.lineTo(0.31 * side, 0.9); s.closePath();
    add(new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 }), M.lapel, torso, [0, 0, 0.29], [0, 0.22 * side, 0]);
  }
  lapel(1); lapel(-1);
  // Ikat pinggang
  add(new THREE.BoxGeometry(0.17, 0.065, 0.03), M.dark, torso, [0, 0.03, 0.315]);
  add(new THREE.BoxGeometry(0.07, 0.065, 0.02), M.silver, torso, [0, 0.03, 0.33]);
  // Saku jas
  add(new THREE.BoxGeometry(0.17, 0.035, 0.03), M.lapel, torso, [0.29, 0.18, 0.235], [0, 0.85, 0]);
  add(new THREE.BoxGeometry(0.17, 0.035, 0.03), M.lapel, torso, [-0.29, 0.18, 0.235], [0, -0.85, 0]);
  // Leher turtleneck
  add(new THREE.CylinderGeometry(0.18, 0.2, 0.24, 28), M.knit, torso, [0, 1.02, 0]);
  add(new THREE.TorusGeometry(0.18, 0.03, 10, 28), M.knit, torso, [0, 1.13, 0], [Math.PI / 2, 0, 0]);

  // Tangan: telapak + 4 jari (2 ruas) + jempol (2 ruas). Sumbu lokal: jari ke -y, telapak menghadap
  // ke badan (+x untuk tangan kanan, -x untuk kiri), jari berjajar di sumbu z (telunjuk di depan).
  const FINGERS = [ // [z, panjang ruas 1, panjang ruas 2, jari-jari]  telunjuk → kelingking
    [0.068, 0.072, 0.06, 0.026], [0.023, 0.08, 0.066, 0.027], [-0.022, 0.075, 0.062, 0.026], [-0.064, 0.058, 0.05, 0.022]
  ];
  function segment(parent, len, r) {
    add(new THREE.CylinderGeometry(r * 0.94, r, len, 12), M.skin, parent, [0, -len / 2, 0]);
    add(SPHERE_LO, M.skin, parent, [0, 0, 0], null, [r, r, r]);
    const tip = new THREE.Group(); tip.position.y = -len; parent.add(tip);
    return tip;
  }
  function buildHand(hand, side) {
    const n = -side;                                       // arah telapak (ke badan) pada sumbu x
    const hs = new THREE.Group(); hs.scale.setScalar(HAND_SCALE); hand.add(hs);
    add(SPHERE, M.skin, hs, [0, -0.01, 0], null, [0.05, 0.05, 0.062]);                // pergelangan (sebagian di manset)
    add(SPHERE, M.skin, hs, [0, -0.08, 0], null, [0.06, 0.094, 0.108]);               // telapak
    add(SPHERE, M.skin, hs, [n * 0.006, -0.13, 0], null, [0.052, 0.045, 0.1]);        // deretan buku jari (menyatu dgn telapak)
    const palmMeshes = hs.children.slice();                // pergelangan, telapak, buku jari
    const fingers = FINGERS.map(([z, l1, l2, r]) => {
      const base = new THREE.Group(); base.position.set(0, -0.16, z); hs.add(base);
      const tip1 = segment(base, l1, r);
      const seg2 = new THREE.Group(); tip1.add(seg2);
      const tip2 = segment(seg2, l2, r * 0.95);
      add(SPHERE_LO, M.skin, tip2, [0, 0, 0], null, [r * 0.95, r * 0.95, r * 0.95]);
      // ruas jari sebagai kapsul (titik awal → ujung, jari-jari) untuk cek tabrakan dengan properti
      return { base, seg2, z, caps: [[base, tip1, r], [seg2, tip2, r * 0.95]] };
    });
    const thumbBase = new THREE.Group(); thumbBase.position.set(n * 0.03, -0.05, 0.085); hs.add(thumbBase);
    const tt1 = segment(thumbBase, 0.06, 0.031);
    const thumbSeg2 = new THREE.Group(); tt1.add(thumbSeg2);
    const tt2 = segment(thumbSeg2, 0.05, 0.028);
    add(SPHERE_LO, M.skin, tt2, [0, 0, 0], null, [0.028, 0.028, 0.028]);
    // Titik buku jari (depan kepalan) — dipakai untuk mengetuk layar & getHandWorldPosition
    const knuckle = new THREE.Object3D(); knuckle.position.set(n * 0.01, -0.19, 0); hs.add(knuckle);
    return { n, hs, palmMeshes, fingers, thumbBase, thumbSeg2, thumbTip: tt2, thumbCaps: [[thumbBase, tt1, 0.031], [thumbSeg2, tt2, 0.028]], knuckle };
  }
  // curl 0..1, idx 0..1 = telunjuk lurus (point), thumbUp 0..1 = jempol ke atas (thumbs)
  function poseHand(h, curl, idx, thumbUp) {
    const spread = 0.2 * (1 - curl);
    h.fingers.forEach((f, i) => {
      const c = i === 0 ? curl * (1 - idx) : curl;
      f.base.rotation.set(-spread * (f.z / 0.07), 0, h.n * (0.08 + 1.45 * c));
      f.seg2.rotation.z = h.n * (0.1 + 1.55 * c);
    });
    const tc = curl * (1 - thumbUp);
    h.thumbBase.rotation.set(lerp(-0.55 - 0.35 * tc, -Math.PI / 2, thumbUp), 0, h.n * lerp(0.35 + 0.75 * tc, 0.1, thumbUp));
    h.thumbSeg2.rotation.z = h.n * 0.9 * tc;
  }

  function buildArm(side) {
    const sh = new THREE.Group(); sh.position.set(0.5 * side, 0.8, 0); torso.add(sh);
    add(SPHERE, M.fabric, sh, [0, 0, 0], null, [0.165, 0.165, 0.165]);
    add(new THREE.CylinderGeometry(0.148, 0.132, 0.52, 22), M.fabric, sh, [0, -0.26, 0]);
    const el = new THREE.Group(); el.position.y = -0.5; sh.add(el);
    add(SPHERE, M.fabric, el, [0, 0, 0], null, [0.133, 0.133, 0.133]);
    add(new THREE.CylinderGeometry(0.132, 0.128, 0.42, 22), M.fabric, el, [0, -0.21, 0]);
    add(new THREE.CylinderGeometry(0.132, 0.132, 0.04, 22), M.lapel, el, [0, -0.41, 0]);
    if (side === 1) add(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 20), M.watch, el, [0, -0.44, 0]); // jam tangan kiri
    const hand = new THREE.Group(); hand.position.y = -0.47; el.add(hand);
    return { sh, el, hand, h: buildHand(hand, side) };
  }
  const armL = buildArm(1), armR = buildArm(-1);

  // Kepala
  const head = new THREE.Group(); head.position.y = 1.1; torso.add(head); J.head = head;
  const HC = 0.62, R = { x: 0.62, y: 0.64, z: 0.58 };
  const surf = (x, y) => R.z * Math.sqrt(Math.max(0, 1 - (x / R.x) ** 2 - (y / R.y) ** 2));
  const face = new THREE.Group(); face.position.y = HC; head.add(face);
  add(SPHERE, M.skin, face, [0, 0, 0], null, [R.x, R.y, R.z]);
  add(SPHERE, M.skin, face, [0, -0.3, 0.05], null, [0.43, 0.32, 0.47]); // pipi/rahang
  add(SPHERE, M.skin, face, [0.6, -0.03, -0.02], [0, 0.3, 0], [0.07, 0.13, 0.1]);
  add(SPHERE, M.skin, face, [-0.6, -0.03, -0.02], [0, -0.3, 0], [0.07, 0.13, 0.1]);

  const eyes = [];
  [-1, 1].forEach((s) => {
    const e = new THREE.Group(); e.position.set(0.2 * s, 0.01, surf(0.2, 0.01) - 0.01); face.add(e);
    add(SPHERE, M.eye, e, [0, 0, 0], null, [0.075, 0.08, 0.04], true);
    add(SPHERE_LO, M.shine, e, [0.025, 0.028, 0.035], null, [0.018, 0.018, 0.01], true);
    e.userData.base = e.position.clone();
    eyes.push(e);
    add(SPHERE, M.hair, face, [0.21 * s, 0.2, surf(0.21, 0.2) + 0.01], [0, 0.32 * s, -0.1 * s], [0.12, 0.038, 0.04], true); // alis
  });
  add(SPHERE, M.skin, face, [0, -0.12, surf(0, -0.12) + 0.005], null, [0.06, 0.055, 0.055]); // hidung
  // Kumis
  [-1, 1].forEach((s) => {
    add(SPHERE, M.hair, face, [0.075 * s, -0.235, surf(0.075, -0.235) + 0.015], [0, 0.15 * s, -0.32 * s], [0.085, 0.026, 0.03], true);
    add(SPHERE, M.hair, face, [0.15 * s, -0.285, surf(0.15, -0.285) + 0.01], [0, 0.35 * s, -0.75 * s], [0.05, 0.018, 0.022], true);
  });
  const mouth = add(new THREE.TorusGeometry(0.042, 0.01, 8, 18, Math.PI), M.mouth, face, [0, -0.29, surf(0, -0.3) + 0.01], [0, 0, Math.PI], null, true);
  add(SPHERE, M.hair, face, [0, -0.375, surf(0, -0.375) + 0.01], [0.5, 0, 0], [0.018, 0.045, 0.02], true);     // soul patch
  add(SPHERE, M.hair, face, [0, -0.5, surf(0, -0.47) - 0.005], [0.5, 0, 0], [0.085, 0.075, 0.06]);            // jenggot

  // Rongga mulut untuk ekspresi terengah-engah
  const mouthOpen = add(SPHERE, M.mouth, face, [0, -0.305, surf(0, -0.3) + 0.006], null, [0.04, 0.001, 0.012], true);
  // Tetes keringat (muncul saat capek)
  const sweatDrops = [[0.46, 0.3, 0.0], [-0.44, 0.24, 0.45], [0.2, 0.33, 0.8], [-0.5, 0.05, 0.25]].map(([x, y, off]) => {
    const g = new THREE.Group(); face.add(g);
    add(SPHERE, M.sweat, g, [0, 0, 0], null, [0.03, 0.034, 0.022], true);
    add(new THREE.ConeGeometry(0.026, 0.05, 16), M.sweat, g, [0, 0.038, 0], null, [1, 1, 0.75], true);
    g.visible = false;
    return { g, x, y, off };
  });

  // Kacamata oranye
  const glasses = new THREE.Group(); glasses.position.set(0, 0.0, 0); face.add(glasses);
  [-1, 1].forEach((s) => {
    const g = new THREE.Group(); g.position.set(0.215 * s, 0.0, 0.615); g.rotation.y = 0.14 * s; glasses.add(g);
    const lens = new THREE.ExtrudeGeometry(roundRect(0.3, 0.19, 0.05), { depth: 0.012, bevelEnabled: false });
    add(lens, M.lens, g, [0, 0, -0.006], null, null, true);
    const rimShape = roundRect(0.36, 0.25, 0.08); rimShape.holes.push(roundRectPath(0.29, 0.18, 0.05));
    add(new THREE.ExtrudeGeometry(rimShape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 }), M.frame, g, [0, 0, -0.02], null, null, true);
    link([0.38 * s, 0.06, 0.57], [0.6 * s, 0.05, 0.02], 0.016, M.frame, glasses);
  });
  add(new THREE.BoxGeometry(0.1, 0.035, 0.03), M.frame, glasses, [0, 0.05, 0.635], null, null, true);

  // Rambut: cap + gumpalan bergelombang
  const hairGroup = new THREE.Group(); face.add(hairGroup);
  add(new THREE.SphereGeometry(1, 40, 28, 0, Math.PI * 2, 0, 1.58), M.hair, hairGroup, [0, 0.02, -0.01], [-0.55, 0, 0], [R.x * 1.04, R.y * 1.05, R.z * 1.06]);
  (function buildHair() {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const crown = new THREE.Vector3(0.05, 1, -0.25).normalize();
    const place = (el, az, size, sweep) => {
      const n = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
      const p = new THREE.Vector3(n.x * R.x, n.y * R.y, n.z * R.z).multiplyScalar(1.07 + rnd() * 0.06);
      const normal = n.clone().normalize();
      let d = sweep ? sweep.clone() : n.clone().sub(crown);
      d.sub(normal.clone().multiplyScalar(d.dot(normal)));
      if (d.lengthSq() < 1e-4) d.set(1, 0, 0);
      d.normalize();
      d.applyAxisAngle(normal, (rnd() - 0.5) * 0.7);
      const xAxis = new THREE.Vector3().crossVectors(d, normal).normalize();
      const m = new THREE.Mesh(SPHERE_LO, M.hair);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, d, normal));
      m.position.copy(p);
      m.scale.set(size * (0.55 + rnd() * 0.25), size * (1.0 + rnd() * 0.4), size * 0.42);
      m.castShadow = true; hairGroup.add(m);
    };
    for (let el = -0.5; el <= 1.45; el += 0.24) {
      const ring = Math.max(4, Math.round(22 * Math.cos(el)));
      for (let i = 0; i < ring; i++) {
        const az = (i / ring) * Math.PI * 2 + rnd() * 0.25 + el;
        const c = Math.cos(az);
        const minEl = c > 0 ? 0.22 + 0.5 * c : 0.22 + 0.72 * c;
        if (el < minEl) continue;
        place(el, az, 0.24 + rnd() * 0.08);
      }
    }
    // Poni bergelombang tersapu ke samping
    const sweep = new THREE.Vector3(1, -0.55, 0.15);
    for (let i = 0; i < 9; i++) place(0.8 + rnd() * 0.18, -0.75 + i * 0.18, 0.27 + rnd() * 0.06, sweep);
    for (let i = 0; i < 5; i++) place(1.1 + rnd() * 0.3, -0.6 + i * 0.3, 0.3, new THREE.Vector3(0.4, -0.3, 1));
  })();

  // ---------- Pose & animasi ----------
  function idlePose(t) {
    const br = Math.sin(t * 1.7);
    return {
      rootX: 0, rootY: 0, rootRotY: 0, kneeL: 0, kneeR: 0, footL: 0, footR: 0,
      torsoX: 0.015 * br, torsoY: 0.05 * Math.sin(t * 0.45), torsoZ: 0.015 * Math.sin(t * 0.9),
      headX: 0.02 * Math.sin(t * 1.7 + 1), headY: 0.04 * Math.sin(t * 0.37), headZ: 0.03 * Math.sin(t * 0.7),
      shLx: 0.04 * br, shLz: 0.13 + 0.015 * br, elLx: -0.18, elLz: 0,
      shRx: 0.04 * br, shRy: 0, shRz: -0.13 - 0.015 * br, elRx: -0.18, elRz: 0,
      legLx: 0, legLz: 0, legRx: 0, legRz: 0,
      thumbL: 1, thumbR: 1, idxL: 0, idxR: 0, smile: 0.25, mouthOpen: 0, sweat: 0,
      // tangan baru: tekukan jari (0 terbuka, 1 kepalan) & rotasi pergelangan
      curlL: 0.35, curlR: 0.35, wrLx: 0, wrLy: 0, wrLz: 0, wrRx: 0, wrRy: 0, wrRz: 0
    };
  }

  // Lokomotif & parameter yang digerakkan dari luar (timeline).
  // driven = false → perilaku asli (fase berdasarkan waktu). fatigue = null → kurva capek asli.
  const motion = { driven: false, ph: 0, fatigue: null, legs: null, lift: 0, dist: 0, phaseAt: null };
  const drive = { reach: 0, armUp: 1, tilt: 0 };       // dipakai action 'knock'

  // Siklus langkah: ph = fase langkah, a = kekuatan langkah (0..1)
  function walkLegs(P, ph, a) {
    const s = Math.sin(ph), c = Math.cos(ph);
    P.legLx = -0.36 * a * s; P.legRx = 0.36 * a * s;
    P.kneeL = a * (0.06 + 0.7 * Math.pow(Math.max(0, c), 1.5));
    P.kneeR = a * (0.06 + 0.7 * Math.pow(Math.max(0, -c), 1.5));
    P.footL = -(P.legLx + P.kneeL) * 0.85; P.footR = -(P.legRx + P.kneeR) * 0.85;
    P.shLx = 0.32 * a * s; P.shRx = -0.32 * a * s; P.shLz = 0.11; P.shRz = -0.11;
    P.elLx = P.elRx = -0.25 - 0.1 * a;
    P.torsoY += 0.06 * a * s; P.torsoX += 0.03 * a; P.headY -= 0.04 * a * s;
    P.smile = 0.6;
  }
  const STEP_TIME = 1.05; // detik per satu siklus (dua langkah)

  // Lari: kecepatan dan postur berubah sesuai tingkat capek (fatigue 0..1)
  const run = { last: 0, ph: 0, fatigue: 0 };
  function runLegs(P, ph, a, f) {
    const s = Math.sin(ph), c = Math.cos(ph);
    const amp = 0.62 * (1 - 0.3 * f);
    P.legLx = -amp * a * s; P.legRx = amp * a * s;
    P.kneeL = a * (0.3 + 1.1 * (1 - 0.35 * f) * Math.pow(Math.max(0, c), 1.2));
    P.kneeR = a * (0.3 + 1.1 * (1 - 0.35 * f) * Math.pow(Math.max(0, -c), 1.2));
    P.footL = -(P.legLx + P.kneeL) * 0.8; P.footR = -(P.legRx + P.kneeR) * 0.8;
  }
  function runPose(P, t) {
    // fatigue bisa di-override dari luar (motion.fatigue); tanpa override pakai kurva bawaan
    const f = motion.fatigue != null ? motion.fatigue : smooth(2.5, 11, t);
    run.fatigue = f;
    if (!motion.driven) {
      if (t < run.last) run.ph = 0;
      const period = 0.62 + 0.4 * f;                        // langkah melambat
      run.ph += (t - run.last) * Math.PI * 2 / period; run.last = t;
    }
    const ph = motion.driven ? motion.ph : run.ph;
    const a = Math.min(1, t * 2.5), s = Math.sin(ph), c = Math.cos(ph);
    runLegs(P, ph, a, f);
    motion.legs = (Q, p) => runLegs(Q, p, a, f);
    P.rootY = a * 0.09 * (1 - 0.65 * f) * Math.abs(Math.sin(ph));   // sedikit melayang tiap langkah
    const arm = 0.75 * (1 - 0.45 * f);
    P.shLx = arm * a * s; P.shRx = -arm * a * s; P.shLz = 0.14 + 0.1 * f; P.shRz = -0.14 - 0.1 * f;
    P.elLx = P.elRx = -1.45 + 0.4 * f;                    // lengan makin lunglai
    P.thumbL = P.thumbR = 1;
    P.curlL = P.curlR = 0.75 - 0.35 * f;                  // kepalan longgar, makin lemas saat capek
    P.torsoX += a * (0.16 + 0.16 * f) + 0.05 * f * Math.sin(t * 13);    // membungkuk + napas tersengal
    P.torsoY += 0.1 * a * s;
    P.headX += -0.12 * (1 - f) + 0.22 * f + 0.04 * Math.abs(c);
    P.headZ += 0.08 * f * Math.sin(ph * 0.5);
    P.smile = 0.5 * (1 - f) - 0.3 * f;
    P.mouthOpen = smooth(0.3, 0.7, f) * (0.65 + 0.35 * Math.sin(t * 13));
    P.sweat = smooth(0.35, 0.75, f);
  }

  const ACTIONS = {
    // ---- Gerakan untuk transisi ke About (dari karakter-3d.html versi baru) ----
    runBack: { label: 'Lari ke belakang', loop: true, fn(t, P) {
      runPose(P, t); P.rootRotY = Math.PI;                  // membelakangi kamera, lari menjauh
    } },
    startle: { label: 'Kaget', dur: 1.2, inT: 0.1, outT: 0.35, fn(t, P) {
      const j = Math.sin(smooth(0, 0.5, t) * Math.PI), up = smooth(0, 0.18, t);
      P.rootY = 0.5 * j;
      P.shLz = 2.5 * up; P.shRz = -2.5 * up; P.elLz = 0.35 * up; P.elRz = -0.35 * up; P.elLx = P.elRx = 0;
      P.curlL = P.curlR = lerp(P.curlR, 0.05, up);          // jari terbuka lebar
      P.legLx = -0.25 * j; P.kneeL = 0.5 * j; P.legRx = 0.15 * j; P.kneeR = 0.6 * j;
      P.torsoX += -0.15 * up; P.headX += -0.2 * up; P.headY += -0.35 * up;
      P.mouthOpen = up; P.sweat = 0.8 * up; P.smile = -0.4;
    } },
    panicRun: { label: 'Lari panik', loop: true, inT: 0.2, fn(t, P) {
      runPose(P, t + 4);                                    // langkah cepat, sudah agak capek
      P.rootRotY = Math.PI / 2;                             // menghadap kanan layar
      P.shLz = 2.45 + 0.25 * Math.sin(t * 16); P.shRz = -2.45 - 0.25 * Math.sin(t * 16 + 1.5);
      P.elLz = 0.45; P.elRz = -0.45; P.elLx = P.elRx = 0;
      P.curlL = P.curlR = 0.1;
      P.headY -= 0.55; P.headX -= 0.05;                    // menoleh ke belakang (ke arah kucing)
      P.mouthOpen = 0.9; P.sweat = 1; P.smile = -0.4;
    } },
    tiredLoop: { label: 'Capek (menunggu)', loop: true, fn(t, P) {
      const bend = smooth(0, 0.7, t), pant = Math.sin(t * 6);
      P.torsoX += bend * (0.6 + 0.04 * pant);
      P.legLx = P.legRx = -0.32 * bend; P.kneeL = P.kneeR = 0.6 * bend; P.footL = P.footR = -0.28 * bend;
      P.legLz = 0.08 * bend; P.legRz = -0.08 * bend;
      P.shLx = P.shRx = -0.62 * bend; P.shLz = 0.18 * bend + 0.13 * (1 - bend); P.shRz = -0.18 * bend - 0.13 * (1 - bend);
      P.elLx = P.elRx = -0.12 * bend - 0.18 * (1 - bend);
      P.curlL = P.curlR = 0.3;                              // telapak menumpu lutut
      P.headX += -0.42 * bend + 0.035 * pant * bend + 0.12 * Math.max(0, Math.sin(t * 0.7)) * bend;   // sesekali melirik ke atas
      P.rootY += -0.015 * pant * bend;
      P.mouthOpen = bend * (0.65 + 0.35 * pant); P.sweat = bend; P.smile = -0.2;
      P.rootRotY = -0.55 * bend;                            // serong ke arah billboard agar bungkukan terbaca
    } },
    pointRight: { label: 'Tunjuk (tangan kanan)', dur: 3.0, fn(t, P) {
      const p = smooth(0, 0.35, t);
      P.shRz = -1.5 * p + 0.05 * Math.sin(t * 8) * p; P.shRx = -0.35 * p; P.elRz = -0.05 * p; P.elRx = 0; P.idxR = p;
      P.curlR = lerp(P.curlR, 1, p);
      P.headY += -0.45 * p; P.torsoY += -0.15 * p; P.smile = 0.85;
    } },
    // Menghela napas lega: dada naik (tarik napas), bahu turun (hembuskan), lalu senyum
    sigh: { label: 'Lega', dur: 1.7, fn(t, P) {
      const inhale = smooth(0, 0.6, t), exhale = smooth(0.7, 1.4, t), chest = inhale * (1 - exhale);
      P.torsoX += -0.08 * chest; P.rootY += 0.015 * chest; P.headX += -0.12 * chest + 0.06 * exhale;
      P.shLz += 0.05 * chest - 0.05 * exhale; P.shRz -= 0.05 * chest - 0.05 * exhale;
      P.mouthOpen = 0.35 * bump(0.7, 1.35, t, 0.15); P.smile = -0.1 + 1.0 * smooth(1.0, 1.6, t);
    } },
    // ---- Gerakan untuk Projects, Products & Contact (dari karakter-3d.html versi baru) ----
    holdRemote: { label: 'Pegang remote', loop: true, fn(t, P) {
      const p = smooth(0, 0.4, t);
      P.shRx = -0.55 * p; P.shRz = -0.18 * p; P.elRx = -0.9 * p; P.elRz = 0; P.headX += 0.06 * p;
      P.curlR = lerp(P.curlR, 0.85, p);                     // menggenggam remote
    } },
    pointRemote: { label: 'Arahkan remote', dur: 1.6, fn(t, P) {
      const p = smooth(0, 0.3, t);
      P.shRx = -1.35 * p; P.shRz = -0.12 * p; P.elRx = -0.15 * p; P.elRz = 0; P.torsoY += 0.08 * p; P.smile = 0.9;
      P.curlR = lerp(P.curlR, 0.85, p);
    } },
    smackLeft: { label: 'Pukul TV', dur: 1.2, inT: 0.08, fn(t, P) {
      const wind = smooth(0, 0.25, t), hit = smooth(0.25, 0.33, t), back = smooth(0.55, 1.0, t);
      P.shRz = (-0.2 - 1.3 * wind + 0.9 * hit) * (1 - back); P.shRx = (-0.3 * wind - 0.7 * hit) * (1 - back);
      P.elRx = -0.4 * wind * (1 - back); P.torsoY += (0.12 * wind - 0.28 * hit) * (1 - back); P.headZ += 0.06 * hit * (1 - back);
      P.curlR = lerp(P.curlR, 0.1, wind * (1 - back));      // telapak terbuka menepuk TV
      P.smile = 0.7;
    } },
    cheer: { label: 'Bersorak', dur: 1.5, fn(t, P) {
      const p = smooth(0, 0.25, t), b = Math.abs(Math.sin(t * 7)) * (1 - smooth(1.0, 1.5, t));
      P.shLz = 2.55 * p; P.shRz = -2.55 * p; P.elLz = 0.3 * p; P.elRz = -0.3 * p; P.elLx = P.elRx = 0;
      P.curlL = P.curlR = lerp(P.curlR, 0.9, p);           // kepalan terangkat
      P.rootY = 0.12 * b; P.headX += -0.12 * p; P.smile = 1;
    } },
    dizzy: { label: 'Pusing', dur: 2.6, fn(t, P) {
      const d = 1 - smooth(0.6, 2.6, t), w = Math.sin(t * 9) * d;
      P.torsoZ += 0.16 * w; P.headZ += -0.24 * w; P.headY += 0.2 * Math.cos(t * 9) * d; P.rootRotY += 0.1 * w;
      P.shLz = 0.5 * d; P.shRz = -0.5 * d; P.smile = -0.2; P.mouthOpen = 0.5 * d;
    } },
    // lempar dengan tangan kiri; benda dilepas di THROW_RELEASE detik (pesawat kertas / resume)
    throwL: { label: 'Lempar (tangan kiri)', dur: 1.2, inT: 0.1, fn(t, P) {
      const wind = smooth(0, 0.35, t), rel = smooth(0.35, 0.5, t), back = smooth(0.7, 1.2, t);
      P.shLz = (2.1 * wind - 1.4 * rel) * (1 - back); P.shLx = (0.45 * wind - 1.6 * rel) * (1 - back);
      P.elLx = -0.6 * wind * (1 - rel) * (1 - back); P.torsoY += (-0.18 * wind + 0.3 * rel) * (1 - back); P.smile = 0.9;
      P.curlL = lerp(P.curlL, 0.75, wind * (1 - rel));      // menjepit kertas, terbuka saat melepas
    } },
    presentLeft: { label: 'Perkenalkan (2 tangan)', loop: true, fn(t, P) {
      // dua tangan menunjuk ke kiri layar: kanan ke atas (billboard), kiri menyilang ke bawah (kartu)
      const p = smooth(0, 0.5, t), bob = Math.sin(t * 2.2) * 0.04 * p;
      P.shRz = -2.0 * p + bob; P.shRx = -0.3 * p; P.elRz = -0.12 * p; P.elRx = 0; P.idxR = p;
      P.shLx = -1.15 * p; P.shLz = 0.2 * p - bob; P.elLx = -1.2 * p; P.elLz = -1.4 * p; P.idxL = p;   // lengan bawah kiri melintas DI DEPAN dada (tidak menembus)
      P.curlR = lerp(P.curlR, 1, p); P.curlL = lerp(P.curlL, 1, p);
      P.torsoY += -0.22 * p; P.torsoZ += 0.04 * p;
      P.headY += -0.3 * p; P.headZ += 0.08 * p; P.headX += 0.04 * p;
      P.smile = 1; P.mouthOpen = 0.4 * p;
    } },
    // ---- Another World (tambahan) ----
    // menggendong kucing di depan dada: kedua lengan bawah melintas di depan dada (tidak menembus badan)
    carry: { label: 'Gendong', loop: true, fn(t, P) {
      carryArms(P, 1, 1);
      P.headX += 0.12 + 0.02 * Math.sin(t * 1.7); P.smile = 0.7;
    } },
    // jongkok lalu melompat (posisi lompatan digerakkan dari luar); event 'takeoff' di CROUCH_JUMP.takeoff
    crouchJump: { label: 'Jongkok & lompat', dur: CROUCH_JUMP.dur, inT: 0.1, outT: 0.25, fn(t, P) {
      const C = CROUCH_JUMP, c = smooth(C.crouch[0], C.crouch[1], t) * (1 - smooth(C.takeoff, C.takeoff + 0.12, t));
      const air = smooth(C.takeoff, C.takeoff + 0.15, t) * (1 - smooth(C.dur - 0.35, C.dur, t));
      P.legLx = P.legRx = -0.9 * c - 0.5 * air; P.kneeL = P.kneeR = 1.7 * c + 0.9 * air; P.footL = P.footR = -0.8 * c - 0.2 * air;
      P.torsoX += 0.35 * c - 0.1 * air;
      P.shLx = P.shRx = 0.5 * c - 1.2 * air;
      P.headX += -0.15 * c; P.smile = 0.5 + 0.4 * air;
    } },
    tada: { label: 'Tada', dur: 1.8, fn(t, P) {
      const up = smooth(0.05, 0.35, t) * (1 - smooth(1.2, 1.7, t));
      P.shLz = 2.3 * up; P.shRz = -2.3 * up; P.elLz = 0.4 * up; P.elRz = -0.4 * up; P.elLx = P.elRx = 0;
      P.curlL = P.curlR = lerp(P.curlR, 0, up);
      P.rootY = 0.08 * Math.sin(smooth(0.05, 0.45, t) * Math.PI);
      P.headX += -0.12 * up; P.smile = 1; P.mouthOpen = 0.35 * up;
    } },
    confused: { label: 'Bingung', loop: true, fn(t, P) {
      const s = Math.sin(t * 2.2);
      P.headY += 0.42 * s; P.headZ += 0.12 * Math.sin(t * 1.1 + 1);
      P.shLz = 0.25 + 0.08 * Math.max(0, s); P.shRz = -0.25 - 0.08 * Math.max(0, -s);   // bahu naik bergantian
      P.elLx = P.elRx = -0.55; P.curlL = P.curlR = 0.4;
      P.smile = -0.1; P.mouthOpen = 0.15;
    } },
    scared: { label: 'Takut', loop: true, fn(t, P) {
      const pant = Math.sin(t * 9), tr = Math.sin(t * 31) * 0.015;
      P.shLx = P.shRx = -0.55; P.shLz = 0.35; P.shRz = -0.35; P.elLx = P.elRx = -1.25; P.elLz = -0.3; P.elRz = 0.3;
      P.curlL = P.curlR = 0.15;
      P.torsoX += -0.06 + tr; P.headX += -0.1 + 0.03 * pant; P.headY += tr * 4;
      P.rootY += 0.012 * pant;
      P.mouthOpen = 0.55 + 0.35 * pant; P.sweat = 1; P.smile = -0.5;
    } },
    run: { label: 'Lari', loop: true, fn(t, P) { runPose(P, t); } },
    runSide: { label: 'Lari ke samping', loop: true, fn(t, P) {
      runPose(P, t); P.rootRotY = Math.PI / 2; P.headY -= 0.3 * run.fatigue;
    } },
    tired: { label: 'Capek', dur: 5.2, fn(t, P) {
      // membungkuk, tangan di lutut, ngos-ngosan, lalu berdiri dan mengusap keringat
      const bend = smooth(0, 0.5, t) * (1 - smooth(2.9, 3.5, t));
      const wipe = smooth(3.1, 3.6, t) * (1 - smooth(4.5, 5.0, t));
      const pant = Math.sin(t * 12);
      P.rootRotY = 0.6 * smooth(0, 0.5, t) * (1 - smooth(4.4, 5.1, t));   // serong 3/4 agar bungkukan terlihat
      P.torsoX += bend * (0.62 + 0.05 * pant);
      P.legLx = P.legRx = -0.32 * bend; P.kneeL = P.kneeR = 0.6 * bend;
      P.footL = P.footR = -0.28 * bend;
      P.legLz = 0.08 * bend; P.legRz = -0.08 * bend;
      P.shLx = P.shRx = -0.62 * bend; P.shLz = 0.18 * bend + 0.13 * (1 - bend); P.shRz = -0.18 * bend - 0.13 * (1 - bend);
      P.elLx = P.elRx = -0.12 * bend - 0.18 * (1 - bend);
      P.headX += -0.42 * bend + 0.04 * pant * bend;
      P.rootY += -0.02 * pant * bend;
      // seka keringat di pelipis: siku terangkat ke samping, tangan menyapu pelipis
      P.shRx = lerp(P.shRx, -0.35, wipe); P.shRz = lerp(P.shRz, -2.2, wipe);
      P.elRx = lerp(P.elRx, 0, wipe); P.elRz = wipe * (-1.43 + 0.22 * Math.sin(t * 9));
      P.headX += -0.06 * wipe; P.headZ += 0.14 * wipe;
      P.mouthOpen = (1 - smooth(3.6, 4.8, t)) * (0.7 + 0.3 * pant);
      P.sweat = 1 - smooth(4.2, 5.0, t);
      P.smile = -0.2 + 1.0 * smooth(4.3, 4.9, t);
    } },
    // Capek versi lambat & berat (titik waktu: TIRED_SLOW di atas file)
    tiredSlow: { label: 'Capek (pelan)', dur: TIRED_SLOW.end, fn(t, P) {
      const T = TIRED_SLOW;
      const bend = smooth(0, T.bendEnd, t) * (1 - smooth(T.pantEnd, T.standEnd, t));
      const breath = Math.sin(t * Math.PI * 2 * T.breathHz);            // ~1 Hz, berat
      const glance = T.glances.reduce((g, s) => Math.max(g, bump(s, s + T.glanceDur, t, 0.25)), 0);
      const inhale = smooth(T.standEnd, T.inhaleEnd, t);
      const exhale = smooth(T.inhaleEnd, T.end - 0.1, t);
      const chest = inhale * (1 - exhale);                               // dada naik lalu turun
      const wipe = bump(T.inhaleEnd - 0.1, T.end, t, 0.25);
      P.rootRotY = 0.22 * bend;                                          // sedikit serong, wajah tetap terlihat
      P.torsoX += bend * (0.6 + 0.07 * breath) - 0.08 * chest;
      P.rootY += -0.035 * breath * bend + 0.015 * chest;
      P.legLx = P.legRx = -0.32 * bend; P.kneeL = P.kneeR = 0.6 * bend;
      P.footL = P.footR = -0.28 * bend;
      P.legLz = 0.08 * bend; P.legRz = -0.08 * bend;
      P.shLx = P.shRx = -0.62 * bend; P.shLz = 0.18 * bend + 0.13 * (1 - bend); P.shRz = -0.18 * bend - 0.13 * (1 - bend);
      P.shLz += 0.04 * chest - 0.05 * exhale * (1 - wipe); P.shRz -= 0.04 * chest - 0.05 * exhale;   // bahu turun saat menghembus
      P.elLx = P.elRx = -0.12 * bend - 0.18 * (1 - bend);
      P.curlL = P.curlR = 0.3;                                           // telapak menumpu lutut
      P.headX += -0.42 * bend + 0.05 * breath * bend - 0.3 * glance * bend - 0.1 * chest;
      P.headY += 0.08 * glance;
      // melambai ke pengunjung dengan tangan kanan sambil tetap membungkuk (kepala terangkat menatap kamera)
      const wv = T.wave ? bump(T.wave[0], T.wave[1], t, 0.35) : 0;
      if (wv > 0) {
        const sw = Math.sin((t - T.wave[0]) * Math.PI * 2 * T.waveHz);
        // sama dengan 'hello' (lengan bawah tegak, telapak ke kamera); shRx dikoreksi karena badan membungkuk
        P.shRx = lerp(P.shRx, -0.15 - 0.75 * bend, wv); P.shRy = lerp(P.shRy, 1.3, wv); P.shRz = lerp(P.shRz, -1.45, wv);
        P.elRx = lerp(P.elRx, 0, wv); P.elRz = lerp(P.elRz, -1.8 + 0.3 * sw, wv);
        P.wrRx = lerp(P.wrRx, -0.15, wv); P.wrRy = lerp(P.wrRy, -0.42, wv); P.wrRz = lerp(P.wrRz, 0.1 * sw, wv);
        P.curlR = lerp(P.curlR, 0, wv);
        P.headX += -0.32 * wv * bend; P.smile = lerp(P.smile, 0.35, wv);
      }
      // seka keringat di pelipis
      P.shRx = lerp(P.shRx, -0.35, wipe); P.shRz = lerp(P.shRz, -2.2, wipe);
      P.elRx = lerp(P.elRx, 0, wipe); P.elRz = wipe * (-1.43 + 0.18 * Math.sin(t * 7));
      P.curlR = lerp(P.curlR, 0.15, wipe);
      P.headX += -0.06 * wipe; P.headZ += 0.14 * wipe;
      P.mouthOpen = (1 - smooth(T.standEnd - 0.3, T.end - 0.25, t)) * (0.6 + 0.3 * breath) + 0.35 * bump(T.inhaleEnd, T.end - 0.1, t, 0.15);
      P.sweat = 1 - smooth(T.standEnd, T.end, t);
      P.smile = -0.25 + 1.15 * smooth(T.end - 0.55, T.end, t);
    } },
    // Mengetuk layar: tangan kanan mengepal, jangkauan (drive.reach) diatur solver agar buku jari
    // berhenti tepat di bidang layar. drive.armUp menurunkan lengan, drive.tilt memiringkan kepala.
    knock: { label: 'Ketuk layar', loop: true, fn(t, P) {
      const e = drive.reach, up = drive.armUp;
      P.torsoX += 0.14 + 0.12 * e * up; P.torsoY += -0.16 * up;          // condong, bahu kanan maju
      P.shRx = lerp(P.shRx, lerp(-1.25, -1.8, e), up); P.shRz = lerp(P.shRz, 0.12, up);
      P.elRx = lerp(P.elRx, lerp(-1.45, -0.1, e), up); P.elRz = 0;
      P.curlR = lerp(0.5, 1, up); P.wrRx = 0.1 * up;
      P.headX += -0.06 - 0.08 * drive.tilt; P.headZ += 0.32 * drive.tilt; P.headY += -0.14 * drive.tilt;
      P.smile = 0.45 + 0.3 * drive.tilt;
    } },
    // Dadah close-up: condong ke kamera, telapak kanan terbuka menghadap kamera, kepala miring, senyum lebar
    hello: { label: 'Halo', loop: true, fn(t, P) {
      const sw = Math.sin(t * Math.PI * 2 * HELLO.swingHz);
      P.torsoX += 0.3; P.torsoY += -0.14; P.torsoZ += 0.05;
      P.headX += -0.2; P.headZ += -0.17; P.headY += 0.06;
      // lengan atas ke samping-depan (shRy), lengan bawah tegak (elRz ≈ -π - shRz), telapak diputar ke kamera
      P.shRx = -0.15; P.shRy = 1.3; P.shRz = -1.3; P.elRx = 0; P.elRz = -1.8 + 0.3 * sw;
      P.wrRx = -0.15; P.wrRy = -0.42; P.wrRz = 0.1 * sw;
      P.curlR = 0; P.thumbR = 1;
      P.shLx = 0.1; P.shLz = 0.1; P.elLx = -0.3; P.curlL = 0.55;          // tangan kiri santai di samping
      P.smile = 1;
    } },
    walk: { label: 'Jalan', loop: true, fn(t, P) {
      // driven: fase langkah dari jarak tempuh (travel) → kaki tidak meluncur
      const a = Math.min(1, t * 2);
      walkLegs(P, motion.driven ? motion.ph : t * Math.PI * 2 / STEP_TIME, a);
      motion.legs = (Q, p) => walkLegs(Q, p, a);
    } },
    walkSide: { label: 'Jalan ke samping', loop: true, fn(t, P) {
      P.rootRotY = Math.PI / 2;
      walkLegs(P, t * Math.PI * 2 / STEP_TIME, Math.min(1, t * 2));
      P.headY -= 0.35;                      // sesekali menoleh ke pengunjung
    } },
    stroll: { label: 'Jalan-jalan', dur: 6.6, fn(t, P) {
      const sm = (a, b) => smooth(a, b, t), H = Math.PI / 2, D = 1.3;
      let rot, x, dist, a = 0;
      if (t < 0.6) { rot = H * sm(0, 0.6); x = 0; dist = 0; }
      else if (t < 2.8) { const e = (t - 0.6) / 2.2, k = e * e * (3 - 2 * e); rot = H; x = D * k; dist = x; a = Math.min(1, Math.sin(Math.PI * e) * 1.6); }
      else if (t < 3.5) { rot = H - 2 * H * sm(2.8, 3.5); x = D; dist = D; }
      else if (t < 5.7) { const e = (t - 3.5) / 2.2, k = e * e * (3 - 2 * e); rot = -H; x = D * (1 - k); dist = D + D * k; a = Math.min(1, Math.sin(Math.PI * e) * 1.6); }
      else { rot = -H * (1 - sm(5.7, 6.3)); x = 0; dist = 2 * D; }
      P.rootRotY = rot; P.rootX = x;
      walkLegs(P, dist * Math.PI * 2 / 1.0, a);
      if (t > 6) P.smile = 1;
    } },
    wave: { label: 'Dadah', dur: 2.8, fn(t, P) {
      P.shRz = -1.45; P.shRx = -0.1; P.elRx = 0; P.elRz = -1.25 + 0.4 * Math.sin(t * 13);
      P.wrRy = -1.5; P.curlR = 0;                         // telapak terbuka menghadap depan
      P.headZ += -0.1; P.headY += -0.12; P.torsoZ += -0.04; P.smile = 1;
    } },
    beckon: { label: 'Ajak ke sini', dur: 2.8, fn(t, P) {
      const c = 0.5 + 0.5 * Math.sin(t * 9 - 1.5);
      P.shRx = -1.15; P.shRz = -0.25; P.elRx = -0.35 - 1.1 * c; P.elRz = 0;
      P.curlR = 0.15 + 0.6 * c;
      P.headZ += 0.12; P.torsoX += 0.06; P.torsoY += -0.12; P.smile = 0.9;
    } },
    nod: { label: 'Angguk', dur: 2.0, fn(t, P) {
      P.headX += 0.24 * (0.5 - 0.5 * Math.cos(t * 8)); P.smile = 0.7;
    } },
    shake: { label: 'Geleng', dur: 1.9, fn(t, P) {
      P.headY += 0.42 * Math.sin(t * 11) * (1 - t / 2.2); P.headX += 0.05; P.smile = 0;
    } },
    bow: { label: 'Hormat', dur: 2.6, fn(t, P) {
      const s = smooth(0.1, 0.8, t) * (1 - smooth(1.7, 2.4, t));
      P.torsoX += 0.55 * s; P.shLx = P.shRx = -0.5 * s; P.shLz = 0.05; P.shRz = -0.05;
      P.headX += 0.12 * s; P.smile = 0.6;
    } },
    jump: { label: 'Senang', dur: 2.2, fn(t, P) {
      const b = t < 1.875 ? Math.abs(Math.sin(t * Math.PI / 0.625)) : 0;
      P.rootY = 0.32 * b;
      P.shLz = 2.5 + 0.15 * b; P.shRz = -2.5 - 0.15 * b; P.elLz = 0.3; P.elRz = -0.3; P.elLx = P.elRx = 0;
      P.curlL = P.curlR = 0.1;
      P.legLz = 0.07 * b; P.legRz = -0.07 * b; P.headX += -0.1; P.smile = 1;
    } },
    thumbs: { label: 'Jempol', dur: 2.4, fn(t, P) {
      P.shRx = -0.65; P.shRz = -0.2; P.elRx = -1.35; P.elRz = 0; P.thumbR = 2.1; P.curlR = 1;
      P.headZ += -0.1; P.headX += 0.06 * Math.sin(t * 6); P.smile = 1;
    } },
    point: { label: 'Tunjuk', dur: 2.6, fn(t, P) {
      P.shLz = 1.5 + 0.05 * Math.sin(t * 8); P.shLx = -0.35; P.elLx = 0; P.elLz = 0.05; P.idxL = 1; P.curlL = 1;
      P.headY += 0.45; P.torsoY += 0.15; P.smile = 0.8;
    } },
    think: { label: 'Berpikir', dur: 3.2, fn(t, P) {
      P.shRx = -0.9; P.shRz = 0.5; P.elRx = -2.0; P.elRz = 0.6; P.curlR = 0.7;
      P.shLx = -0.6; P.shLz = -0.15; P.elLx = -1.5; P.elLz = -0.6;
      P.headZ += 0.12; P.headX += -0.12; P.headY += -0.15 + 0.06 * Math.sin(t * 2); P.torsoY += 0.08; P.smile = 0.05;
    } },
    spin: { label: 'Putar', dur: 2.4, fn(t, P) {
      P.spin = Math.PI * 2 * smooth(0.15, 2.1, t);
      P.shLz = 0.45; P.shRz = -0.45; P.smile = 0.9;
    } }
  };

  let sweatPh = 0;
  function applyPose(P) {
    // kaki terendah selalu menapak lantai (paha 0.6, betis 0.56, kaki 0.16)
    const dL = legDepth(P.legLx, P.kneeL, P.footL), dR = legDepth(P.legRx, P.kneeR, P.footR);
    const ground = Math.max(dL, dR) - 1.32;
    root.position.set(P.rootX, P.rootY + ground, 0);
    motion.lift = P.rootY;                                // > 0 = sedang melayang (fase lari)
    contact = P.rootY > LIFT_AIR ? null : (dL >= dR ? 'L' : 'R');
    J.kneeL.rotation.x = P.kneeL; J.kneeR.rotation.x = P.kneeR;
    J.footL.rotation.x = P.footL; J.footR.rotation.x = P.footR;
    root.rotation.y = P.rootRotY;
    torso.rotation.set(P.torsoX, P.torsoY, P.torsoZ);
    head.rotation.set(P.headX, P.headY, P.headZ);
    armL.sh.rotation.set(P.shLx, 0, P.shLz); armL.el.rotation.set(P.elLx, 0, P.elLz);
    armR.sh.rotation.set(P.shRx, P.shRy, P.shRz); armR.el.rotation.set(P.elRx, 0, P.elRz);
    armL.hand.rotation.set(P.wrLx, P.wrLy, P.wrLz); armR.hand.rotation.set(P.wrRx, P.wrRy, P.wrRz);
    J.legL.rotation.set(P.legLx, 0, P.legLz); J.legR.rotation.set(P.legRx, 0, P.legRz);
    // thumbL/R > 1 (pose 'thumbs' asli) = jempol berdiri; idxL/R = telunjuk lurus (pose 'point')
    // tangan yang memegang properti memakai pose genggam hasil fitGrip (jari tidak menembus properti)
    if (grip.L) gripPose(armL.h, grip.L); else poseHand(armL.h, P.curlL, P.idxL, Math.min(1, Math.max(0, P.thumbL - 1)));
    if (grip.R) gripPose(armR.h, grip.R); else poseHand(armR.h, P.curlR, P.idxR, Math.min(1, Math.max(0, P.thumbR - 1)));
    mouth.scale.set(0.8 + P.smile * 0.5 - P.mouthOpen * 0.3, 0.35 + Math.max(0, P.smile) * 0.6 + P.mouthOpen * 1.2, 1);
    mouthOpen.scale.y = 0.001 + 0.032 * P.mouthOpen;
    sweatDrops.forEach((d) => {
      if (P.sweat < 0.02) { d.g.visible = false; return; }
      const cyc = (sweatPh + d.off) % 1;
      const y = d.y - cyc * 0.2, x = d.x * (1 - cyc * 0.04);
      d.g.visible = true;
      d.g.position.set(x, y, surf(x * 0.98, y) + 0.025);
      d.g.scale.setScalar(Math.max(0.001, P.sweat * smooth(0, 0.12, cyc) * (1 - smooth(0.75, 1, cyc))));
    });
  }

  // ---------- State ----------
  let now = 0;
  let current = null, curStart = 0, curOpts = {}, fadeFrom = null, fadeStart = -10, lastOut = null;
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  const gaze = { yaw: 0, pitch: 0, tyaw: 0, tpitch: 0 };
  let nextBlink = 2;
  let reachTargetZ = null;
  let contact = null;                                   // kaki yang sedang menapak: 'L' | 'R' | null (melayang)
  const fadeDur = () => (current && ACTIONS[current].inT) || 0.45;

  function stop() {
    if (!current) return;
    if (current === 'panicRun') { current = null; play('tiredLoop'); return; }   // berhenti lari panik → ngos-ngosan
    fadeFrom = lastOut ? Object.assign({}, lastOut) : null;
    fadeStart = now; current = null;
  }
  // opts.loop: paksa diulang (mis. wave), opts.duration: atur ulang durasi action berdurasi
  function play(name, opts = {}) {
    const A = ACTIONS[name];
    if (!A) return;
    if (name === 'run' || name === 'runSide' || name === 'runBack' || name === 'panicRun') { run.last = 0; run.ph = 0; run.fatigue = 0; }
    if (name === 'knock') { drive.reach = 0; drive.armUp = 1; drive.tilt = 0; }
    fadeFrom = lastOut ? Object.assign({}, lastOut) : null;
    fadeStart = now;
    current = name; curStart = now;
    curOpts = { loop: opts.loop != null ? !!opts.loop : !!A.loop, speed: A.dur && opts.duration ? A.dur / opts.duration : 1 };
  }
  // Langsung ke idle tanpa transisi (dipakai tombol Lewati)
  function reset() {
    current = null; fadeFrom = null; lastOut = null; reachTargetZ = null;
    motion.driven = false; motion.fatigue = null; motion.ph = 0; motion.legs = null;
    gaze.yaw = gaze.tyaw = gaze.pitch = gaze.tpitch = 0;
  }

  // Pindahkan sebagian arah hadap dari pose (rootRotY) ke group tanpa lompatan visual.
  // Dipakai setelah 'runBack' berhenti: karakter tetap membelakangi kamera walau action kembali ke idle.
  function rebaseYaw(delta) {
    group.rotation.y += delta;
    if (fadeFrom) fadeFrom.rootRotY -= delta;
    if (lastOut) lastOut.rootRotY -= delta;
  }

  // Lokomotif dari timeline: jarak tempuh (searah hadap karakter) → fase langkah
  function setDriven(on) { motion.driven = !!on; if (on) { motion.ph = 0; motion.dist = 0; } motion.phaseAt = null; }
  // Fase langkah sebagai fungsi jarak tempuh (hasil predictFootfalls): pijakan sama persis dengan rencana,
  // tidak bergantung frame rate. Berlaku sampai setDriven() dipanggil lagi.
  function setPhaseCurve(fn) { motion.phaseAt = fn || null; }
  function setFatigue(f) { motion.fatigue = f; }
  function travel(distance) {
    if (!distance) return;
    motion.dist += distance;
    if (motion.phaseAt) { motion.ph = motion.phaseAt(motion.dist); return; }
    motion.ph += motion.legs ? phaseStep(motion.legs, motion.ph, distance, motion.lift > LIFT_AIR) : (distance / 2.5) * Math.PI * 2;
  }
  // Parameter action 'knock' dari timeline: armUp (0..1), tilt (0..1)
  function setDrive(key, value) { if (key in drive) drive[key] = value; }
  // Target z dunia untuk buku jari kanan (null = bebas). Solver memastikan buku jari tidak melewatinya.
  function setReachTarget(z) { reachTargetZ = z; }

  function setLookTarget(x, y) { look.tx = x; look.ty = y; }
  // Arah pandang absolut (radian): yaw + = ke kanan layar (+x dunia), pitch + = ke atas
  function setGaze(yaw, pitch) { gaze.tyaw = yaw; gaze.tpitch = pitch; }
  function getHeadWorldPosition(target = new THREE.Vector3()) { return face.getWorldPosition(target); }
  function getHandWorldPosition(side = 'R', target = new THREE.Vector3()) {
    return (side === 'L' ? armL : armR).h.knuckle.getWorldPosition(target);
  }
  // ---------- Pasang properti ke kepala / tangan (helm proyek, remote, pesawat kertas, resume) ----------
  // Slot tangan di SISI TELAPAK (ruang lokal grup tangan): telapak kanan menghadap +x (ke badan), kiri −x.
  // Rotasi (π, ±π/2, 0): sisi tipis properti (sumbu z lokalnya) menempel ke telapak, muka depannya (tombol remote)
  // menghadap keluar, dan ujung atasnya (+y lokal, ujung IR remote) mengarah ke ujung jari — bukan ke manset.
  const SLOTS = {
    head: { node: () => head, pos: [0, 1.2, 0.02], scale: 1.25 },   // helm duduk di atas rambut (acuan: y 1.3)
    // menggendong (Another World): ruang lokal torso, di depan dada; kucing menyamping (kepala ke kiri karakter)
    chest: { node: () => torso, pos: [0, 0.3, 0.42], rot: [0, Math.PI / 2, 0], scale: 0.62, chest: true },
    handR: { node: () => armR.hand, pos: [0.11, -0.16, 0.03], rot: [Math.PI, Math.PI / 2, 0], scale: 1, side: 'R' },
    handL: { node: () => armL.hand, pos: [-0.11, -0.16, 0.03], rot: [Math.PI, -Math.PI / 2, 0], scale: 1, side: 'L' }
  };
  function attach(obj, slot, opt) {
    const sl = SLOTS[slot]; if (!sl || !obj) return;
    sl.node().add(obj);
    const p = (opt && opt.pos) || sl.pos; obj.position.set(p[0], p[1], p[2]);
    obj.scale.setScalar((opt && opt.scale) || sl.scale);
    const r = (opt && opt.rot) || sl.rot || [0, 0, 0]; obj.rotation.set(r[0], r[1], r[2]);
    if (sl.side) fitGrip(obj, sl.side);
    if (sl.chest && !(opt && opt.noFit)) fitChest(obj); else if (sl.chest) chestObj = obj;
  }
  // keepWorld: lepas ke scene dengan posisi/rotasi dunia yang sama (helm terlempar, pesawat & resume dilempar)
  function detach(obj, keepWorld) {
    if (!obj) return;
    ['L', 'R'].forEach((s) => { if (grip[s] && grip[s].obj === obj) grip[s] = null; });   // jari kembali ke pose normal
    if (chestObj === obj) chestObj = null;
    if (!obj.parent) return;
    if (keepWorld) {
      let top = obj; while (top.parent) top = top.parent;
      obj.updateWorldMatrix(true, false);
      top.attach(obj);
    } else obj.parent.remove(obj);
  }

  // ---------- Genggaman properti: tidak menembus telapak, jari, maupun manset ----------
  // Dihitung sekali saat attach, di ruang lokal grup tangan (tidak bergantung pose lengan / action).
  const GRIP = {
    cuffY: -0.005,     // ujung atas properti di bawah manset & jam tangan (manset mulai y ≈ +0.005 di ruang tangan)
    push: 0.01, pushMax: 12,
    gap: 0.003,        // jarak minimal kulit ↔ properti
    // titik tekan jempol di muka depan properti: [jarak dari ujung atas (sisi pergelangan), jarak dari tepi sisi jempol]
    // (jempol hanya ±0.14 unit dari pangkalnya, jadi titik tekan dekat pangkal jempol)
    thumbPress: [0.08, 0.03]
  };
  const grip = { L: null, R: null };     // { obj, curl, thumb: [rotX, rotZ, seg2Z] }
  const gInv = new THREE.Matrix4(), gM = new THREE.Matrix4(), gBox = new THREE.Box3(), gTmp = new THREE.Box3(), gPalm = new THREE.Box3();
  const gA = new THREE.Vector3(), gB = new THREE.Vector3(), gP = new THREE.Vector3();
  // Box3 objek di ruang lokal grup tangan (geometry.boundingBox × matriks relatif)
  function boxInHand(handNode, root, out) {
    out.makeEmpty();
    gInv.copy(handNode.matrixWorld).invert();
    root.updateWorldMatrix(false, true);
    root.traverse((m) => {
      if (!m.isMesh) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      gTmp.copy(m.geometry.boundingBox).applyMatrix4(gM.multiplyMatrices(gInv, m.matrixWorld));
      out.union(gTmp);
    });
    return out;
  }
  // kapsul ruas (grup a → grup b, jari-jari r × skala tangan) menyentuh box properti?
  function capsuleHits(caps, box) { return capsuleClearance(caps, box) < 0; }
  // jarak bebas terkecil kapsul ↔ box (negatif = menembus)
  function capsuleClearance(caps, box) {
    let min = Infinity;
    for (const [a, b, r] of caps) {
      a.getWorldPosition(gA).applyMatrix4(gInv); b.getWorldPosition(gB).applyMatrix4(gInv);
      const rr = r * HAND_SCALE + GRIP.gap;
      for (let k = 0; k <= 6; k++) { gP.lerpVectors(gA, gB, k / 6); min = Math.min(min, box.distanceToPoint(gP) - rr); }
    }
    return min;
  }
  // ---------- Gendong di dada (Another World) ----------
  // Dengan pose 'carry' penuh, objek di slot chest digeser (ke atas lalu ke depan, sesedikit mungkin) sampai
  // tidak ada verteksnya yang masuk ke mesh badan maupun lengan (uji verteks vs bounding box lokal tiap mesh).
  let chestObj = null;
  const CHEST = { stepY: 0.02, maxY: 0.4, stepZ: 0.02, maxZ: 0.4, sample: 5, shrink: -0.004 };
  const isUnder = (o, anc) => { for (let p = o; p; p = p.parent) if (p === anc) return true; return false; };
  // hasil fit bergantung hanya pada geometri objek, rig & pose gendong (konstan) → disimpan per objek & posisi awal
  const chestCache = new WeakMap();
  // Fit sinkron (dipakai attach biasa): cache → atau jalankan job sampai selesai dalam satu panggilan.
  function fitChest(obj) {
    chestObj = obj;
    const key = posKey(obj.position);
    const hit = chestCache.get(obj);
    if (hit && (hit.key === key || hit.fittedKey === key)) {
      obj.position.fromArray(hit.fitted);
      chestFit = hit.fit;
      return;
    }
    const job = chestFitJob(obj);
    job.step(Infinity);
    obj.position.fromArray(job.finish());
  }
  const posKey = (p) => p.toArray().map((x) => x.toFixed(4)).join(',');
  // Job fit yang bisa dicicil per frame (Another World: kucing melompat ke pelukan tanpa frame macet).
  // Dipanggil saat obj SUDAH terpasang di slot chest; semua matriks & sampel diambil saat itu (snapshot),
  // jadi obj boleh langsung dilepas lagi. step(ms) mengerjakan sebagian verteks; finish() → posisi lokal hasil fit.
  function chestFitJob(obj) {
    const key = posKey(obj.position);
    const P = idlePose(0); carryArms(P, 1, 1); applyPose(P);
    group.updateWorldMatrix(true, true);
    const body = [];
    torso.traverse((m) => { if (m.isMesh && !isUnder(m, head)) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); body.push({ m, inv: new THREE.Matrix4().copy(m.matrixWorld).invert(), bb: m.geometry.boundingBox.clone().expandByScalar(CHEST.shrink) }); } });
    // verteks objek (sampel) dalam ruang lokal objek
    obj.updateMatrixWorld(true);
    const objW = obj.matrixWorld.clone(), parentW = obj.parent.matrixWorld.clone();
    const objInv = new THREE.Matrix4().copy(objW).invert(), local = [];
    obj.traverse((m) => {
      if (!m.isMesh || !m.visible) return;
      const pa = m.geometry.attributes.position;
      for (let i = 0; i < pa.count; i += CHEST.sample) local.push(new THREE.Vector3().fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).applyMatrix4(objInv));
    });
    const base = obj.position.clone();
    // Kandidat geser (dy, dz) di ruang parent (torso) = translasi linear di ruang tiap mesh: q = q0 + A·d.
    // Daripada menguji tiap kandidat × verteks × mesh (dulu satu frame macet ±4 dtk saat kucing melompat),
    // tiap pasangan verteks–mesh "merasterisasi" sel kandidat yang membuatnya masuk mesh (per baris dy, interval dz).
    const dys = [], dzs = [];
    for (let dy = 0; dy <= CHEST.maxY + 1e-6; dy += CHEST.stepY) dys.push(dy);
    for (let dz = 0; dz <= CHEST.maxZ + 1e-6; dz += CHEST.stepZ) dzs.push(dz);
    const ny = dys.length, nz = dzs.length, count = new Int32Array(ny * nz), stamp = new Int32Array(ny * nz);
    const tmp = new THREE.Matrix4(), w = new THREE.Vector3(), q = new THREE.Vector3();
    // verteks di ruang parent (sekali) + kotak tiap mesh di ruang parent → penolakan murah sebelum transformasi tepat
    const pInv = new THREE.Matrix4().copy(parentW).invert(), pv = new Float32Array(local.length * 3);
    local.forEach((v, i) => { w.copy(v).applyMatrix4(objW).applyMatrix4(pInv); pv[i * 3] = w.x; pv[i * 3 + 1] = w.y; pv[i * 3 + 2] = w.z; });
    const lin = body.map((b) => {
      const pb = new THREE.Box3().copy(b.bb).applyMatrix4(tmp.multiplyMatrices(pInv, b.m.matrixWorld));
      const e = tmp.multiplyMatrices(b.inv, parentW).elements;
      // kolom sumbu y & z parent di ruang mesh; ph = kotak mesh di ruang parent
      return { inv: b.inv, mn: b.bb.min, mx: b.bb.max, y: [e[4], e[5], e[6]], z: [e[8], e[9], e[10]], ph: pb };
    });
    const c = [0, 0, 0], lo3 = ['x', 'y', 'z'];
    const reachY = dys[ny - 1], reachZ = dzs[nz - 1];
    const insideAt = (L, dy, dz) => {
      for (let a = 0; a < 3; a++) {
        const v = c[a] + L.y[a] * dy + L.z[a] * dz;
        if (v < L.mn[lo3[a]] || v > L.mx[lo3[a]]) return false;
      }
      return true;
    };
    function vertex(vi) {
      const v = local[vi], id = vi + 1, px = pv[vi * 3], py = pv[vi * 3 + 1], pz = pv[vi * 3 + 2];
      let wDone = false;
      for (const L of lin) {
        // titik bergeser [0, reachY] di y & [0, reachZ] di z (ruang parent): di luar kotak mesh → lewati
        const h = L.ph;
        if (px < h.min.x || px > h.max.x || py + reachY < h.min.y || py > h.max.y || pz + reachZ < h.min.z || pz > h.max.z) continue;
        if (!wDone) { w.copy(v).applyMatrix4(objW); wDone = true; }
        q.copy(w).applyMatrix4(L.inv); c[0] = q.x; c[1] = q.y; c[2] = q.z;
        // jangkauan q untuk seluruh kandidat tidak menyentuh kotak mesh → lewati pasangan ini
        let far = false;
        for (let a = 0; a < 3 && !far; a++) {
          const ry = L.y[a] * reachY, rz = L.z[a] * reachZ;
          const qmin = c[a] + Math.min(0, ry) + Math.min(0, rz), qmax = c[a] + Math.max(0, ry) + Math.max(0, rz);
          if (qmax < L.mn[lo3[a]] || qmin > L.mx[lo3[a]]) far = true;
        }
        if (far) continue;
        for (let iy = 0; iy < ny; iy++) {
          const dy = dys[iy];
          let lo = 0, hi = reachZ, ok = true;
          for (let a = 0; a < 3 && ok; a++) {
            const k = c[a] + L.y[a] * dy, zc = L.z[a], mn = L.mn[lo3[a]], mx = L.mx[lo3[a]];
            if (Math.abs(zc) < 1e-9) { if (k < mn || k > mx) ok = false; continue; }
            let t0 = (mn - k) / zc, t1 = (mx - k) / zc;
            if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
            if (t0 > lo) lo = t0;
            if (t1 < hi) hi = t1;
            if (lo > hi + 1e-6) ok = false;
          }
          if (!ok) continue;
          // rentang sel perkiraan ±1, lalu uji tepat (sama dengan pengujian per kandidat)
          const i0 = Math.max(0, Math.floor(lo / CHEST.stepZ) - 1), i1 = Math.min(nz - 1, Math.ceil(hi / CHEST.stepZ) + 1);
          for (let iz = i0; iz <= i1; iz++) {
            const cell = iy * nz + iz;
            if (stamp[cell] === id || !insideAt(L, dy, dzs[iz])) continue;
            stamp[cell] = id; count[cell]++;
          }
        }
      }
    }
    let next = 0;
    return {
      step(budgetMs) {
        const t0 = performance.now();
        while (next < local.length) {
          vertex(next++);
          if ((next & 63) === 0 && performance.now() - t0 > budgetMs) break;
        }
        return next >= local.length;
      },
      get done() { return next >= local.length; },
      finish() {
        const cands = [];
        for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) cands.push([dys[iy], dzs[iz], iy * nz + iz]);
        cands.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
        let best = null;
        for (const [dy, dz, cell] of cands) {
          const n = count[cell];
          if (!best || n < best.n) best = { n, dy, dz };
          if (n === 0) break;
        }
        const fitted = [base.x, base.y + best.dy, base.z + best.dz];
        chestFit = { inside: best.n, dy: best.dy, dz: best.dz, samples: local.length };
        chestCache.set(obj, { key, fitted, fittedKey: fitted.map((x) => x.toFixed(4)).join(','), fit: chestFit });
        return fitted;
      }
    };
  }
  let chestFit = null;
  // lengan memeluk ke depan dada (kanan/kiri bisa dipilih: dipakai juga saat melambai sambil menggendong)
  // siku dibuka lebar (ruang untuk badan kucing), lengan bawah bertemu di bawah perutnya
  const CARRY_POSE = { shX: -0.55, shZ: 0.5, elX: -1.45, elZ: -1.25, curl: 0.45 };
  function carryArms(P, left, right) {
    const C = CARRY_POSE;
    if (left) { P.shLx = lerp(P.shLx, C.shX, left); P.shLz = lerp(P.shLz, C.shZ, left); P.elLx = lerp(P.elLx, C.elX, left); P.elLz = lerp(P.elLz, C.elZ, left); P.curlL = lerp(P.curlL, C.curl, left); }
    if (right) { P.shRx = lerp(P.shRx, C.shX, right); P.shRz = lerp(P.shRz, -C.shZ, right); P.elRx = lerp(P.elRx, C.elX, right); P.elRz = lerp(P.elRz, -C.elZ, right); P.curlR = lerp(P.curlR, C.curl, right); }
  }
  const evListeners = {};
  function on(name, cb) { (evListeners[name] = evListeners[name] || []).push(cb); return () => { const l = evListeners[name]; const i = l.indexOf(cb); if (i >= 0) l.splice(i, 1); }; }
  function fireEv(name) { (evListeners[name] || []).slice().forEach((cb) => cb()); }
  let lastActLt = -1;

  function gripPose(h, g) {
    h.fingers.forEach((f) => {
      f.base.rotation.set(-0.2 * (1 - g.curl) * (f.z / 0.07), 0, h.n * (0.08 + 1.45 * g.curl));
      f.seg2.rotation.z = h.n * (0.1 + 1.55 * g.curl);
    });
    h.thumbBase.rotation.set(g.thumb[0], 0, h.n * g.thumb[1]);
    h.thumbSeg2.rotation.z = h.n * g.thumb[2];
  }
  function fitGrip(obj, side) {
    const arm = side === 'R' ? armR : armL, h = arm.h, node = arm.hand;
    const prev = grip[side]; grip[side] = null;
    group.updateWorldMatrix(true, true);
    poseHand(h, 0, 0, 0); h.hs.updateWorldMatrix(false, true);
    const propBox = () => boxInHand(node, obj, gBox);
    // 1) ujung atas properti tidak masuk ke manset / lengan baju
    propBox();
    if (gBox.max.y > GRIP.cuffY) { obj.position.y -= gBox.max.y - GRIP.cuffY; propBox(); }
    // 2) dorong keluar ke arah telapak sampai tidak bersinggungan dengan telapak & jari (lurus)
    const palmHit = () => h.palmMeshes.some((m) => {
      const b = boxInHand(node, m, gPalm);
      return b.intersectsBox(gBox);
    });
    const fingerCaps = h.fingers.flatMap((f) => f.caps);
    for (let i = 0; i < GRIP.pushMax; i++) {
      propBox();
      if (!palmHit() && !capsuleHits(fingerCaps, gBox)) break;
      obj.position.x += h.n * GRIP.push;
    }
    propBox();
    // 3) curl terbesar yang masih tidak menembus (cek per ruas jari)
    let curl = 0;
    for (let c = 0.02; c <= 1.0001; c += 0.02) {
      poseHand(h, c, 0, 0); h.hs.updateWorldMatrix(false, true);
      if (capsuleHits(fingerCaps, gBox)) break;
      curl = c;
    }
    poseHand(h, curl, 0, 0); h.hs.updateWorldMatrix(false, true);
    // 4) jempol menekan muka depan properti (sisi luar, menjauhi telapak) tanpa menembus
    const front = h.n > 0 ? gBox.max.x : gBox.min.x;
    const target = new THREE.Vector3(front + h.n * 0.028 * HAND_SCALE, gBox.max.y - GRIP.thumbPress[0], gBox.max.z - GRIP.thumbPress[1]);
    let best = null, leastBad = null;
    for (let ax = -2.4; ax <= 1.2001; ax += 0.1) {
      for (let az = -1.2; az <= 2.4001; az += 0.1) {
        for (let s2 = 0; s2 <= 1.6001; s2 += 0.2) {
          h.thumbBase.rotation.set(ax, 0, h.n * az); h.thumbSeg2.rotation.z = h.n * s2;
          h.thumbBase.updateWorldMatrix(false, true);
          const clr = capsuleClearance(h.thumbCaps, gBox);
          if (clr < 0) { if (!leastBad || clr > leastBad.clr) leastBad = { clr, t: [ax, az, s2] }; continue; }
          const d = h.thumbTip.getWorldPosition(gP).applyMatrix4(gInv).distanceTo(target);
          if (!best || d < best.d) best = { d, t: [ax, az, s2] };
        }
      }
    }
    // tidak ada pose jempol yang bebas tabrakan → pakai yang paling sedikit bersinggungan
    grip[side] = { obj, curl, thumb: best ? best.t : leastBad ? leastBad.t : [-0.55, 0.35, 0], thumbGap: best ? best.d : null, thumbClear: best ? 0 : leastBad ? leastBad.clr : null };
    if (prev && prev.obj !== obj && prev.obj.parent === node) node.remove(prev.obj);
    return grip[side];
  }
  function slotWorldPosition(slot, target = new THREE.Vector3()) {
    const sl = SLOTS[slot];
    group.updateMatrixWorld(true);
    if (!sl) return root.getWorldPosition(target);
    return sl.node().localToWorld(target.set(sl.pos[0], sl.pos[1], sl.pos[2]));
  }

  function getFootWorldPosition(side = 'L', target = new THREE.Vector3()) {
    return (side === 'L' ? J.soleL : J.soleR).getWorldPosition(target);
  }

  // Simulasi murni action 'run' (driven, fase dari 0) untuk mengetahui di mana kaki akan menapak.
  // distanceAt(time) = jarak tempuh sejak lari dimulai. Hasil: { falls: [{ time, distance, side, x, z }], phaseAt }
  // dengan x/z = posisi telapak relatif terhadap titik awal, dalam arah hadap (z = maju, x = kiri karakter).
  // phaseAt(jarak) dipasang lewat setPhaseCurve() supaya lari sungguhan memakai fase yang sama persis.
  function predictFootfalls({ distanceAt, duration, fatigue = 0.15, dt = 1 / 240 }) {
    const out = [], S = {}, table = [[0, 0]];
    let ph = 0, time = 0, dPrev = 0, legs = null, air = false, wasAir = false;
    for (; time < duration; ) {
      time += dt;
      const d = distanceAt(time), step = d - dPrev; dPrev = d;
      if (step) { ph += legs ? phaseStep(legs, ph, step, air) : (step / 2.5) * Math.PI * 2; table.push([d, ph]); }
      const a = Math.min(1, time * 2.5), f = fatigue;
      legs = (Q, p) => runLegs(Q, p, a, f);
      air = a * 0.09 * (1 - 0.65 * f) * Math.abs(Math.sin(ph)) > LIFT_AIR;
      if (wasAir && !air) {
        sampleLegs(legs, ph, S);
        const side = S.dL >= S.dR ? 'L' : 'R';
        const Q = strideP, A = side === 'L' ? Q.legLx + Q.kneeL + Q.footL : Q.legRx + Q.kneeR + Q.footR;
        const reach = side === 'L' ? S.zL : S.zR;
        // sol: (0.02·sisi, -0.16, 0.07) di bingkai pergelangan yang berputar sebesar A
        out.push({ time, distance: d, side, x: (side === 'L' ? 1 : -1) * 0.22, z: d + reach - 0.16 * Math.sin(A) + 0.07 * Math.cos(A) });
      }
      wasAir = air;
    }
    // interpolasi fase per jarak (lewat ujung tabel: laju rata-rata terakhir)
    const phaseAt = (d) => {
      let lo = 0, hi = table.length - 1;
      if (d >= table[hi][0]) { const [d1, p1] = table[hi], [d0, p0] = table[Math.max(0, hi - 1)]; return p1 + (d - d1) * (p1 - p0) / Math.max(1e-6, d1 - d0); }
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m][0] <= d) lo = m; else hi = m; }
      const [d0, p0] = table[lo], [d1, p1] = table[hi];
      return p0 + (p1 - p0) * (d - d0) / Math.max(1e-9, d1 - d0);
    };
    return { falls: out, phaseAt };
  }

  // Pose murni untuk waktu t (tanpa mengubah state)
  function computePose(t) {
    const P0 = idlePose(reducedMotion ? 0 : t);
    let out = P0, env = 0;
    if (current) {
      const A = ACTIONS[current], lt = (t - curStart) * curOpts.speed;
      const P1 = Object.assign({}, P0); P1.spin = 0;
      A.fn(lt, P1);
      const inT = A.inT || (curOpts.loop ? 0.45 : 0.35), outT = A.outT || 0.45;
      env = curOpts.loop ? smooth(0, inT, lt) : smooth(0, inT, lt) * (1 - smooth(A.dur - outT, A.dur, lt));
      out = {};
      for (const k in P0) out[k] = lerp(P0[k], P1[k], env);
      out.rootRotY += P1.spin;
    }
    // menggendong (slot chest terisi): lengan tetap memeluk; saat wave hanya lengan kiri yang memeluk
    if (chestObj && current !== 'carry') carryArms(out, 1, current === 'wave' ? 0 : 1);
    if (fadeFrom) {
      const f = smooth(0, fadeDur(), t - fadeStart);
      for (const k in out) out[k] = lerp(fadeFrom[k], out[k], f);
    }
    return { out, env };
  }
  // Tambahan arah pandang: kursor (look) & gaze dari timeline
  function withLook(base, env) {
    const out = Object.assign({}, base);
    const lw = 1 - 0.75 * env;
    const down = Math.max(0, -look.y), up = Math.max(0, look.y);
    out.headY += look.x * 0.45 * lw;
    out.headX += (down * 0.55 - up * 0.3) * lw;          // menunduk lebih dalam daripada mendongak
    out.torsoX += down * 0.1 * lw;                        // badan ikut sedikit condong saat menunduk
    out.torsoY += look.x * 0.08 * lw;
    // gaze dibagi ke kepala, badan, dan pinggul agar bisa menoleh jauh ke samping/belakang
    out.headY += gaze.yaw * 0.55; out.torsoY += gaze.yaw * 0.25; out.rootRotY += gaze.yaw * 0.2;
    out.headX += -gaze.pitch * 0.6;
    return out;
  }

  const knuckleV = new THREE.Vector3();
  function update(dt, t) {
    now = t;
    if (current && !curOpts.loop && (t - curStart) * curOpts.speed >= ACTIONS[current].dur) current = null;
    if (fadeFrom && t - fadeStart >= fadeDur()) fadeFrom = null;

    const k = 1 - Math.exp(-dt * 6);
    look.x += (look.tx - look.x) * k; look.y += (look.ty - look.y) * k;
    const kg = 1 - Math.exp(-dt * 3.2);
    gaze.yaw += (gaze.tyaw - gaze.yaw) * kg; gaze.pitch += (gaze.tpitch - gaze.pitch) * kg;
    sweatPh += dt * lerp(0.75, TIRED_SLOW.sweatRate, current === 'tiredSlow' || current === 'tiredLoop' ? 1 : 0);

    let { out, env } = computePose(t);
    // Solver jangkauan: cari drive.reach agar buku jari tepat di target z (tidak pernah melewatinya)
    if (current === 'knock' && reachTargetZ != null) {
      const zAt = (e) => {
        drive.reach = e;
        applyPose(withLook(computePose(t).out, env));
        group.updateMatrixWorld(true);
        return armR.h.knuckle.getWorldPosition(knuckleV).z;
      };
      let lo = 0, hi = 1;
      if (zAt(1) <= reachTargetZ) lo = 1;
      else if (zAt(0) >= reachTargetZ) lo = 0;
      else for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (zAt(mid) > reachTargetZ) hi = mid; else lo = mid; }
      drive.reach = lo;
      out = computePose(t).out;
    }
    lastOut = Object.assign({}, out);
    const final = withLook(out, env);

    // Kedip
    let blink = 1;
    if (t > nextBlink) {
      const b = (t - nextBlink) / 0.14;
      if (b >= 1) nextBlink = t + 2.2 + Math.random() * 3; else blink = 1 - Math.sin(b * Math.PI) * 0.92;
    }
    const lx = Math.max(-1, Math.min(1, look.x + gaze.yaw * 0.6)), ly = Math.max(-1, Math.min(1, look.y + gaze.pitch * 0.6));
    eyes.forEach((e) => {
      e.scale.y = blink;
      // bola mata ikut melirik ke arah kursor / gaze
      e.position.set(e.userData.base.x + lx * 0.018, e.userData.base.y + ly * 0.022, e.userData.base.z);
    });

    applyPose(final);
    // event action (Another World): 'takeoff' pada crouchJump
    const alt = current === 'crouchJump' ? (t - curStart) * curOpts.speed : -1;
    if (alt >= CROUCH_JUMP.takeoff && lastActLt < CROUCH_JUMP.takeoff && lastActLt >= 0) fireEv('takeoff');
    lastActLt = alt;
  }

  update(0, 0);

  return {
    group,
    actions: Object.keys(ACTIONS),
    get current() { return current; },
    play, stop, reset, update,
    get contactFoot() { return contact; },
    get actionTime() { return current ? (now - curStart) * curOpts.speed : -1; },
    attach, detach, slotWorldPosition, on, chestFitJob,
    get carrying() { return chestObj; },
    get chestFit() { return chestFit; },
    gripInfo: (side) => grip[side] && { curl: grip[side].curl, thumb: grip[side].thumb.slice(), thumbGap: grip[side].thumbGap, thumbClear: grip[side].thumbClear, pos: grip[side].obj.position.toArray() },
    dispose() { disposeObject(group); },
    setLookTarget, setGaze, getHeadWorldPosition, getHandWorldPosition, getFootWorldPosition,
    setDriven, setFatigue, travel, setDrive, setReachTarget, predictFootfalls, setPhaseCurve, rebaseYaw
  };
}

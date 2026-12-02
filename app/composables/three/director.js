// Sutradara: state machine untuk semua section dalam satu dunia panggung (Main → About → Projects → Products → Contact)
// dan transisi di antaranya. Semua durasi, posisi, dan urutan ada sebagai konstanta di bagian atas file.
//
// Director tidak menyentuh DOM. Ia menulis ke objek `ui` (reactive dari komponen) hanya pada kejadian diskret,
// dan memanggil hooks.fx(nama, data) untuk efek sekali jalan (MEOOW!, "!", buka link, unduh resume, dll.).
// Posisi overlay per frame dibaca komponen lewat anchors()/getter, bukan lewat ui.
import * as THREE from 'three';
import { POS as OPENING_POS, FRAMING_STAGE, FRAMING_CLOSEUP, REVEAL_SEQUENCE, easeInOutCubic, travelProfile } from './openingTimeline.js';
import { THROW_RELEASE, SMACK_HIT } from './createCharacter.js';
import { BILLBOARD } from './createAboutSet.js';
import { createAnotherWorld } from './anotherWorld.js';

// ======================= KONSTANTA =======================

// ---------- Posisi (unit dunia; kaki & permukaan panggung di y = 0) ----------
export const POS = {
  closeUp: OPENING_POS.closeUp,          // akhir opening / Main
  aboutBack: { x: -0.5, z: -3 },         // Main → About: ujung lari ke belakang panggung
  mainOut: { x: 0, z: 0.6 },             // Main → section lain (bukan About): lari ke belakang tirai
  about: { x: 3.6, z: 0.6 },             // kabur & kecapekan di kanan
  projects: { x: 4.4, z: 1.0 },
  products: { x: 4.4, z: 1.0 },
  contact: { x: 0, z: 2.0 }
};
export const CAT = {
  about: { x: -4.3, z: 1.2 },            // tidur di kiri depan (perkiraan; digeser sedikit agar ekor pas di telapak)
  sleepYaw: -Math.PI / 2,                // kepala ke kiri, ekor terjulur ke kanan
  enterFromX: -9.5,                      // meluncur masuk dari kiri seperti properti teater
  exitToX: -10.5,                        // berjalan keluar ke kiri (About → Main)
  sleepTail: { tailCurl: 0.03, tailUp: -0.55 },
  turnRate: 6, turnDelay: 0.18,
  grumpyShake: { every: 3.4, dur: 1.1, amp: 0.38 },
  walkRate: 11,                          // laju langkah saat berjalan (kecepatan = 0,1 × laju)
  turntable: { at: 0.5, radius: 2.15 },  // duduk di panggung putar, di antara proyek 1 & 2 (0.5 × jarak antarpapan)
  tv: 0, tvSeat: [-0.42, 0.62, 0.02],    // duduk di atas TV nomor 1 (koordinat lokal TV)
  contact: { x: -2.2, z: 2.0 },
  leapDur: 0.9, leapHeight: 1.6
};

// ---------- Kamera (position & lookAt dunia) ----------
// Di layar portrait kamera mundur sepanjang arah pandang (komponen). wide: framing section — di portrait mundur
// lebih jauh lagi supaya set terlihat utuh (karakter di kanan & kucing di kiri tidak terpotong).
export const FRAMING = {
  stage: { ...FRAMING_STAGE, wide: true },
  closeUp: FRAMING_CLOSEUP,
  aboutMore: { position: [0.3, 3.0, 9.6], lookAt: [0.3, 3.15, -1] },   // MORE ABOUT ME: mendekat ke kartu
  contact: { position: [0, 2.6, 12.4], lookAt: [0, 2.9, 0], wide: true }   // sedikit lebih dekat & lebih tinggi (marquee di atas kepala)
};

// ---------- Suasana cahaya per section (di-tween) ----------
// night: 0 = matahari opening, 1 = malam (pendar matahari padam). projects/contact = lampu khusus set itu.
export const MOODS = {
  main: { hemi: 0.28, key: 1.0, rim: 0.9, exposure: 0.9, charKey: 0.9, charRim: 2.2, charRim2: 1.2, night: 0, projects: 0, contact: 0 },
  about: { hemi: 0.3, key: 0.75, rim: 0.6, exposure: 0.95, charKey: 0.78, charRim: 1.7, charRim2: 0.95, night: 1, projects: 0, contact: 0 },
  projects: { hemi: 0.35, key: 0.85, rim: 0.7, exposure: 0.95, charKey: 0.8, charRim: 1.7, charRim2: 0.95, night: 1, projects: 1, contact: 0 },
  products: { hemi: 0.32, key: 0.8, rim: 0.7, exposure: 0.95, charKey: 0.8, charRim: 1.7, charRim2: 0.95, night: 1, projects: 0, contact: 0 },
  contact: { hemi: 0.34, key: 0.8, rim: 0.45, exposure: 0.97, charKey: 0.86, charRim: 1.6, charRim2: 0.95, night: 1, projects: 0, contact: 1 }
};
export const NIGHT_BACKDROP = 0.72;

// ---------- Bubble ----------
export const BUBBLE = {
  hold: 4.5,          // detik bubble kalimat tetap tampil (setelah selesai diketik) sebelum "Where to next?"
  cps: 32,            // kecepatan ketik (sama dengan komponen) — dipakai menghitung lama tampil
  closeDur: 0.26
};

// ---------- Main → About (detik sejak ABOUT diklik) ----------
export const TO_ABOUT = {
  nod: 0, bubbleOut: 0.45,
  runBack: { at: 1.0, dur: 3.4, acc: 0.12, dec: 0.28, fatigue: 0.12 },
  camera: { at: 1.15, dur: 2.9 },
  stageExit: 1.35,
  mood: { at: 1.7, dur: 2.8 },
  frame: 4.2,                            // tirai, valance, untaian bohlam turun
  catEnter: { at: 4.45, dur: 1.0 },
  turnToCat: 4.95,
  runToCat: 5.4
};
// Lari ke kucing: momen injakan = pijakan kaki (hasil simulasi langkah) yang jatuh tepat di ujung ekor
export const RUN_TO_CAT = { speed: 4.4, acc: 0.35, fatigue: 0.15, minStompTime: 0.75, stopDur: 0.22, alignBack: true, alignCat: true };
export const STOMP = { panicAfter: 0.72, alertDur: 0.95, meowDur: 1.5 };
export const PANIC = { speed: 4.8, acc: 0.12, dec: 0.3, fatigue: 0.35 };
export const ABOUT_AFTER = {
  contentDelay: 0.45,                    // aboutSet.playPart('content') setelah karakter sampai di kanan
  glances: [1.3, 3.6], glanceDur: 0.9, glance: [-1.0, 0.3],   // melirik billboard selama ngos-ngosan
  sighDelay: 0.35,                       // konten selesai → berhenti capek, menghela napas
  present: 1.6,                          // presentLeft + bubble (detik sejak menghela napas)
  presentDur: 4.2,                       // lama presentLeft sebelum kembali idle
  back: 2.4                              // tombol ← BACK muncul
};
// About → Main (← BACK)
export const TO_MAIN = {
  uiOut: 0,
  contentHide: { at: 0.15, speed: 2.0 },
  frameHide: { at: 1.25, speed: 1.7 },
  catWalk: 0.35,
  mood: { at: 0.6, dur: 2.0 },
  stageEnter: 1.4,
  runHome: { at: 0.55, dur: 2.7, acc: 0.15, dec: 0.32, fatigue: 0.12 },
  navBubble: 0.25
};
// Main → section selain About: lari ke belakang tirai, elemen opening keluar, lalu pergantian tirai
export const MAIN_OUT = {
  nod: 0, bubbleOut: 0.45,
  runBack: { at: 0.9, dur: 2.2, acc: 0.15, dec: 0.3, fatigue: 0.1 },
  camera: { at: 1.0, dur: 2.0 },
  stageExit: 1.1,
  mood: { at: 1.4, dur: 1.8 },
  curtain: 2.6
};
// Pergantian tirai beludru (kombinasi section yang tidak punya adegan khusus)
export const CURTAIN = {
  nod: 0, uiOut: 0.05,
  close: 0.55,                           // curtainClose() (durasi tirai: PROJECTS_LAYOUT.curtainDur)
  behind: 0.15,                          // jeda setelah tertutup sebelum set baru disiapkan
  open: 0.35                             // jeda setelah set baru siap sebelum curtainOpen()
};
// Kedatangan section (relatif terhadap tirai terbuka / adegan khusus selesai)
export const ARRIVE = {
  about: { card: 0, present: 0.5, back: 1.2 },
  projects: { flaps: 0, card: 1.4, point: 1.8, hat: 5.2 },
  products: { title: 0.9, remote: 0.2 },
  contact: { lower: 0, title: 1.0, bow: 1.4, signs: 3.4, email: 4.0, together: 4.2, fullStory: 9.5, nav: 17 }
};
// About → Projects tidak punya adegan khusus selain tirai (lihat CURTAIN + ARRIVE.projects).
// Projects → Products
export const TO_PRODUCTS = {
  nod: 0, uiOut: 0.05, flyOut: 0.4,
  reveal: 1.3, title: 2.2,
  catLeap: 2.9,                          // kucing melompat dari panggung putar ke atas TV 1
  sinkTurntable: 3.9,
  remote: 3.4,                           // remote ke tangan kanan + holdRemote + bubble
  done: 4.8
};
// Products → Contact
export const TO_CONTACT = {
  nod: 0, uiOut: 0.05,
  catLeap: 0.45,                         // kucing melompat dari TV ke lantai
  sink: 1.3,
  mood: { at: 1.3, dur: 1.6 },
  walk: 1.4,                             // karakter berjalan ke depan tengah
  camera: { at: 1.5, dur: 2.4 },
  lower: 2.2
};
export const WALK = { speed: 1.5, acc: 0.25, dec: 0.3 };       // jalan (langkah sinkron dengan jarak)
export const PRODUCT_FOCUS = {
  camDur: 1.0,
  charOffset: [1.5, 0.7],                // karakter berdiri di kanan TV (x) & di depan dinding (z dari TV)
  enterCamDur: 1.4,
  cheerBeforeEnter: 1.0                  // LIVE DEMO: bersorak dulu, lalu kamera masuk ke layar
};
export const HAT = { dropFrom: 1.6, dropDur: 0.45, throwDur: 1.1 };

// ======================= HELPER =======================
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (p) => 1 - Math.pow(1 - clamp01(p), 3);
const easeOutBounce = (p) => { p = clamp01(p); const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375; return n * (p -= 2.625 / d) * p + 0.984375; };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const line = (text) => [[{ text }]];
const headingOf = (dir) => Math.atan2(dir.x, dir.z);
// arah hadap bawaan action lokomotif (rootRotY di pose)
const ACTION_YAW = { run: 0, walk: 0, runBack: Math.PI, panicRun: Math.PI / 2 };

/**
 * @param {object} deps
 *   character, stage (opening), cat, sets: { about, projects, products, contact }, data (data/portfolio.js)
 *   lights: { renderer, charKey, charRim, charRim2 }
 *   ui: objek reactive dari komponen (lihat createUiState)
 *   hooks: { fx(name, data) }
 *   reducedMotion
 */
export function createDirector({ character, stage, cat, sets, data, lights = {}, ui, hooks = {}, reducedMotion = false }) {
  const { about: aboutSet, projects: projectsSet, products: productsSet, contact: contactSet } = sets;
  const cg = character.group;
  const fx = (name, payload) => { if (hooks.fx) hooks.fx(name, payload); };
  let scene = null;                        // akar scene (untuk memindah kucing / properti antar-parent)
  stage.setNightBackdrop(NIGHT_BACKDROP);
  cat.setSleepTail(CAT.sleepTail);
  cat.setGrumpyShake(CAT.grumpyShake);

  // ---------- State ----------
  let section = 'main';                    // section aktif (tujuan, saat transisi)
  let script = null;                       // transisi berjalan: { name, from, to, T, fired, ... }
  let clock = 0, now = 0;
  const timers = [];
  let move = null, catMove = null, catLeapAnim = null, hatAnim = null;
  let yawTarget = 0, catYawTarget = CAT.sleepYaw;
  let plan = null, stompInfo = null;
  let tStomp = -1, tArrive = -1, tContent = -1, tContentDone = -1, tSigh = -1, tHome = -1;
  let surfY = null;
  let hat = null, remote = null, held = null;  // properti di tangan/kepala
  let projectsArrived = false, catBusy = false, hopping = false;
  const liveSets = new Set();               // set yang di-update & dirender
  let aw = null, yawFrozen = false;          // Another World (lihat attachAnotherWorld)

  // ---------- Timer ----------
  function after(sec, fn, tag = 'section') { timers.push({ at: clock + sec, fn, tag }); }
  function clearTimers(tag) { for (let i = timers.length - 1; i >= 0; i--) if (!tag || timers[i].tag === tag) timers.splice(i, 1); }
  function runTimers() {
    for (let i = 0; i < timers.length; i++) {
      if (timers[i].at <= clock) { const tm = timers.splice(i, 1)[0]; i--; tm.fn(); }
    }
  }

  // ---------- Bubble ----------
  let bubbleId = 0;
  const typeTime = (lines) => lines.reduce((n, l) => n + l.reduce((m, s) => m + Array.from(s.text).length, 0), 0) / BUBBLE.cps + 0.4;
  function say(text, opts = {}) {
    clearTimers('bubble');
    const lines = Array.isArray(text) ? text : line(text);
    ui.bubble = { id: ++bubbleId, lines, menu: false, resume: !!opts.resume, instant: !!opts.instant };
    if (opts.thenNav !== false) after(typeTime(lines) + (opts.hold != null ? opts.hold : BUBBLE.hold), () => showNav(), 'bubble');
  }
  function showNav(instant = false) {
    clearTimers('bubble');
    const text = section === 'main' ? data.LINES.whereShould : data.LINES.whereNext;
    ui.bubble = { id: ++bubbleId, lines: line(text), menu: true, resume: section === 'contact', instant };
  }
  function hideBubble(instant = false) { clearTimers('bubble'); ui.bubble = instant ? null : { ...(ui.bubble || {}), closing: true, id: ui.bubble ? ui.bubble.id : 0 }; if (instant) return; after(BUBBLE.closeDur + 0.02, () => { if (ui.bubble && ui.bubble.closing) ui.bubble = null; }, 'bubble'); }

  // ---------- UI section ----------
  function resetUi(instant) {
    ui.aboutCard = { shown: false, more: false, instant };
    ui.caption = false;
    ui.back = false;
    ui.projectCard = { shown: false, index: ui.projectCard ? ui.projectCard.index : 0, instant };
    ui.productsTitle = false;
    ui.productPanel = { index: -1, playing: true };
    ui.entering = null;
    ui.contact = { title: false, email: false, footer: false, instant };
    ui.resume = null;
  }

  // ---------- Karakter: posisi & gerak ----------
  function place(x, z, dt) {
    const target = stage.getSurfaceY(x, z);
    // naik/turun panggung dihaluskan (tidak meloncat), tetap tidak menembus lantai
    surfY = surfY == null || dt == null ? target : surfY + (target - surfY) * (1 - Math.exp(-dt * 16));
    cg.position.set(x, Math.max(surfY, target - 0.02), z);
  }
  // gerak lurus ke `to` dengan action lokomotif; kaki sinkron dengan jarak (character.travel)
  function moveChar(to, o = {}) {
    const action = o.action || 'run';
    const S = { x: cg.position.x, z: cg.position.z };
    const dx = to.x - S.x, dz = to.z - S.z, L = Math.hypot(dx, dz) || 1e-6;
    const dir = { x: dx / L, z: dz / L };
    const acc = o.acc != null ? o.acc : 0.15, dec = o.dec != null ? o.dec : 0.3;
    const dur = o.dur || (L / (o.speed || 3) + (acc + dec) * 0.5 * (o.dur ? 0 : 1));
    if (o.fatigue != null) character.setFatigue(o.fatigue);
    character.setDriven(true); character.play(action);
    yawTarget = wrap(headingOf(dir) - (ACTION_YAW[action] || 0));
    move = {
      S, dir, t: 0, d: 0, dur, distAt: (t) => L * travelProfile(t / dur, acc, dec),
      onEnd: () => {
        character.setDriven(false); character.setFatigue(null);
        if (o.keepAction) { if (o.onEnd) o.onEnd(); return; }
        character.stop();
        if (o.faceEnd !== null) yawTarget = o.faceEnd != null ? o.faceEnd : 0;
        if (o.onEnd) o.onEnd();
      }
    };
    return move;
  }
  function stepMove(dt) {
    if (!move) return;
    const m = move;
    m.t += dt;
    const d = m.distAt(Math.min(m.t, m.dur));
    const step = d - m.d; m.d = d;
    if (step > 0) character.travel(step);
    place(m.S.x + m.dir.x * d, m.S.z + m.dir.z * d, dt);
    if (m.onStep) m.onStep(m);
    if (move === m && m.t >= m.dur) { move = null; if (m.onEnd) m.onEnd(); }
  }
  function teleportChar(p) {
    move = null; character.reset(); surfY = null;
    place(p.x, p.z); cg.rotation.y = yawTarget = 0;
  }
  function dropProps() {
    [hat, remote, held].forEach((o) => { if (o) character.detach(o); });
    hat = remote = held = null; hatAnim = null;
  }

  // ---------- Kucing ----------
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  function catToWorld() { if (scene && cat.group.parent !== scene) scene.attach(cat.group); }
  function placeCat(x, z) { catToWorld(); cat.group.position.set(x, stage.getSurfaceY(x, z), z); }
  function catFace(p, target) { return Math.atan2(target.x - p.x, target.z - p.z); }
  function catOnTurntable() {
    const tt = projectsSet.turntable, a = projectsSet.step * CAT.turntable.at;
    tt.add(cat.group);
    cat.group.position.set(Math.sin(a) * CAT.turntable.radius, 0.03, Math.cos(a) * CAT.turntable.radius);
    cat.group.rotation.set(0, a, 0); catYawTarget = null;
    cat.setLookTarget(null); cat.setMode('idle', { instant: true });
  }
  function catOnTv() {
    const tv = productsSet.tvGroup(CAT.tv);
    tv.add(cat.group);
    // TV rows can scale down; the cat keeps its normal world-space size.
    cat.group.scale.setScalar(1 / tv.getWorldScale(v1).x);
    cat.group.position.set(...CAT.tvSeat); cat.group.rotation.set(0, 0.3, 0); catYawTarget = null;
    cat.setLookTarget(null); cat.setMode('idle', { instant: true });
  }
  // lompatan melengkung ke titik dunia `to`; onLand dipanggil saat mendarat (kucing di world space)
  function catLeap(to, onLand) {
    catToWorld();
    cat.group.getWorldPosition(v1);
    const from = v1.clone(), target = new THREE.Vector3(to.x, to.y, to.z);
    catYawTarget = Math.atan2(target.x - from.x, target.z - from.z);
    cat.setLookTarget(null);
    cat.play('leap', { duration: CAT.leapDur });
    catLeapAnim = { from, to: target, t: 0, dur: reducedMotion ? 0.01 : CAT.leapDur, h: CAT.leapHeight, onLand };
  }
  function stepCatLeap(dt) {
    if (!catLeapAnim) return;
    const a = catLeapAnim; a.t += dt;
    const u = clamp01(a.t / a.dur);
    cat.group.position.lerpVectors(a.from, a.to, u);
    cat.group.position.y += Math.sin(u * Math.PI) * a.h;
    if (a.s0 != null) cat.group.scale.setScalar(a.s0 + (1 - a.s0) * u);
    if (u >= 1) { catLeapAnim = null; if (a.onLand) a.onLand(); }
  }
  // berjalan lewat titik-titik (mis. memutar di belakang karakter agar tidak menembus kakinya)
  function catWalkPath(points, onEnd) {
    const [first, ...rest] = points;
    catWalkTo(first, rest.length ? () => catWalkPath(rest, onEnd) : onEnd);
  }
  function catRoute(to) {
    const from = cat.group.position, c = cg.position, R = 0.95;
    // segmen from→to melewati karakter? → lewat belakang karakter
    const dx = to.x - from.x, dz = to.z - from.z, L2 = dx * dx + dz * dz || 1e-6;
    const u = Math.max(0, Math.min(1, ((c.x - from.x) * dx + (c.z - from.z) * dz) / L2));
    const px = from.x + dx * u - c.x, pz = from.z + dz * u - c.z;
    if (Math.hypot(px, pz) > R) return [to];
    const bz = c.z - R - 0.25;
    return [{ x: c.x + (from.x < c.x ? -R : R), z: bz }, { x: c.x + (from.x < c.x ? R : -R), z: bz }, to];
  }
  function catWalkTo(to, onEnd) {
    catToWorld();
    const from = { x: cat.group.position.x, z: cat.group.position.z };
    const L = Math.hypot(to.x - from.x, to.z - from.z);
    cat.setWalkRate(CAT.walkRate); cat.setMode('walk'); cat.setLookTarget(null);
    catYawTarget = Math.atan2(to.x - from.x, to.z - from.z);
    catMove = { from, to, t: 0, dur: Math.max(0.05, L / cat.walkSpeed()), ease: (u) => u, onEnd };
  }
  function stepCat(dt) {
    if (!catMove) return;
    const c = catMove;
    c.t += dt;
    const u = clamp01(c.t / c.dur), e = c.ease(u);
    placeCat(lerp(c.from.x, c.to.x, e), lerp(c.from.z, c.to.z, e));
    if (u >= 1) { catMove = null; if (c.onEnd) c.onEnd(); }
  }
  const billboardPhoto = () => new THREE.Vector3(BILLBOARD.x, BILLBOARD.bottom + BILLBOARD.maxHeight * 0.55, BILLBOARD.z);

  // ---------- Kamera ----------
  const cam = { from: FRAMING.closeUp, to: FRAMING.closeUp, t0: 0, dur: 0 };
  function snapFraming(k, from, to) { // pose kamera saat ini sebagai framing baru (agar tween berikutnya mulus)
    return {
      position: from.position.map((v, i) => lerp(v, to.position[i], k)),
      lookAt: from.lookAt.map((v, i) => lerp(v, to.lookAt[i], k))
    };
  }
  function camK() { return cam.dur > 0 ? easeInOutCubic((clock - cam.t0) / cam.dur) : 1; }
  function camTo(def, dur) {
    const cur = snapFraming(camK(), cam.from, cam.to);
    cam.from = cur; cam.to = def; cam.t0 = clock; cam.dur = reducedMotion ? 0 : (dur || 0);
  }
  function camSet(def) { cam.from = cam.to = def; cam.dur = 0; }
  const P0 = new THREE.Vector3(), L0 = new THREE.Vector3(), P1 = new THREE.Vector3(), L1 = new THREE.Vector3();
  // pose kamera (dunia). distScale: kamera mundur sepanjang arah pandang di layar portrait; wideScale untuk framing wide
  function cameraPose(distScale, outPos, outLook, wideScale = distScale) {
    const k = camK();
    const sc = (f) => (f.wide ? wideScale : distScale);
    L0.fromArray(cam.from.lookAt); P0.fromArray(cam.from.position).sub(L0).multiplyScalar(sc(cam.from)).add(L0);
    L1.fromArray(cam.to.lookAt); P1.fromArray(cam.to.position).sub(L1).multiplyScalar(sc(cam.to)).add(L1);
    outPos.lerpVectors(P0, P1, k); outLook.lerpVectors(L0, L1, k);
  }

  // ---------- Mood cahaya ----------
  const mood = { ...MOODS.main };
  const moodTw = { from: { ...MOODS.main }, to: MOODS.main, t0: 0, dur: 0 };
  function moodTo(name, dur) { moodTw.from = { ...mood }; moodTw.to = MOODS[name]; moodTw.t0 = clock; moodTw.dur = reducedMotion ? 0 : (dur || 0); }
  function stepMood() {
    const k = moodTw.dur > 0 ? easeInOutCubic((clock - moodTw.t0) / moodTw.dur) : 1;
    for (const key in moodTw.to) mood[key] = lerp(moodTw.from[key], moodTw.to[key], k);
    stage.setNight(mood.night);
    const L = stage.lights;
    L.hemi.intensity = mood.hemi; L.key.intensity = mood.key; L.rim.intensity = mood.rim;
    if (lights.renderer) lights.renderer.toneMappingExposure = mood.exposure;
    if (lights.charKey) lights.charKey.intensity = mood.charKey;
    if (lights.charRim) lights.charRim.intensity = mood.charRim;
    if (lights.charRim2) lights.charRim2.intensity = mood.charRim2;
    projectsSet.setLight(mood.projects);
    contactSet.setLight(mood.contact);
  }

  // ---------- Set aktif ----------
  function showSets(...names) {
    liveSets.clear(); names.forEach((n) => liveSets.add(n));
  }

  // ======================= MAIN → ABOUT (adegan pertama) =======================
  function planStomp() {
    const R = RUN_TO_CAT, S = { x: POS.aboutBack.x, z: POS.aboutBack.z };
    placeCat(CAT.about.x, CAT.about.z);
    cat.group.rotation.y = catYawTarget = CAT.sleepYaw;
    cat.setLookTarget(null);
    cat.setMode('sleep', { instant: true });
    cat.update(0, now);
    const tip = cat.getTailTipWorldPosition();
    const dx = tip.x - S.x, dz = tip.z - S.z, L = Math.hypot(dx, dz);
    const dir = { x: dx / L, z: dz / L }, heading = headingOf(dir);
    const left = { x: Math.cos(heading), z: -Math.sin(heading) };
    const distAt = (t) => R.speed * (t < R.acc ? 0.5 * t * t / R.acc : t - R.acc / 2);
    const { falls, phaseAt } = character.predictFootfalls({ distanceAt: distAt, duration: L / R.speed + 2, fatigue: R.fatigue });
    let best = null;
    falls.forEach((f) => {
      if (f.time < R.minStompTime) return;
      const x = S.x + dir.x * f.z + left.x * f.x, z = S.z + dir.z * f.z + left.z * f.x;
      const err = Math.hypot(x - tip.x, z - tip.z);
      if (!best || err < best.err) best = { ...f, x, z, err };
    });
    const catPos = { x: CAT.about.x, z: CAT.about.z };
    if (best && R.alignBack) {
      const along = (tip.x - best.x) * dir.x + (tip.z - best.z) * dir.z;
      S.x += dir.x * along; S.z += dir.z * along;
      best.x += dir.x * along; best.z += dir.z * along;
    }
    if (best && R.alignCat) { catPos.x += best.x - tip.x; catPos.z += best.z - tip.z; }
    if (best) best.err = Math.hypot(best.x - (tip.x + catPos.x - CAT.about.x), best.z - (tip.z + catPos.z - CAT.about.z));
    plan = { S, dir, heading, distAt, phaseAt, fall: best, catPos, tip: { x: tip.x, y: tip.y, z: tip.z } };
    return plan;
  }
  function stomp() {
    tStomp = script ? script.T : 0;
    cat.play('angry');                                   // frame yang sama dengan pijakan
    character.setDriven(false); character.setFatigue(null);
    character.play('startle');
    fx('meow'); fx('alert', { target: 'char' });
    stompInfo = { side: plan.fall ? plan.fall.side : null, plannedError: plan.fall ? plan.fall.err : null };
  }
  function startRunToCat() {
    const R = RUN_TO_CAT;
    character.setFatigue(R.fatigue); character.setDriven(true); character.play('run');
    character.setPhaseCurve(plan.phaseAt);
    yawTarget = plan.heading;
    const S = plan.S, dStomp = plan.fall ? plan.fall.distance : Math.hypot(plan.tip.x - S.x, plan.tip.z - S.z);
    const tStompRun = plan.fall ? plan.fall.time : dStomp / R.speed + R.acc / 2;
    let stomped = false;
    move = {
      S, dir: plan.dir, t: 0, d: 0, dur: tStompRun + R.stopDur,
      distAt: (t) => {
        if (t <= tStompRun) return plan.distAt(t);
        const u = Math.min(t - tStompRun, R.stopDur);
        return dStomp + R.speed * (u - u * u / (2 * R.stopDur));
      },
      onStep(m) { if (!stomped && m.d >= dStomp - 1e-4) { stomped = true; stomp(); } },
      onEnd() { if (!stomped) { stomped = true; stomp(); } }
    };
  }
  function scriptAboutIntro(s) {
    const C = TO_ABOUT, T = s.T, once = s.once;
    once('nod', true, () => { character.setGaze(0, 0); character.play('nod'); });
    once('bubbleOut', T >= C.bubbleOut, () => hideBubble());
    once('runBack', T >= C.runBack.at, () => {
      const R = C.runBack;
      planStomp();
      character.setFatigue(R.fatigue); character.setDriven(true); character.play('runBack');
      const dx = plan.S.x - cg.position.x, dz = plan.S.z - cg.position.z, L = Math.hypot(dx, dz);
      const dir = { x: dx / L, z: dz / L };
      move = {
        S: { x: cg.position.x, z: cg.position.z }, dir, t: 0, d: 0, dur: R.dur, distAt: (t) => L * travelProfile(t / R.dur, R.acc, R.dec),
        onEnd: () => {
          character.setDriven(false); character.setFatigue(null); character.stop();
          character.rebaseYaw(Math.PI); yawTarget = cg.rotation.y;   // tetap membelakangi kamera
        }
      };
      yawTarget = wrap(headingOf(dir) - Math.PI);
    });
    once('camera', T >= C.camera.at, () => camTo(FRAMING.stage, C.camera.dur));
    once('stageExit', T >= C.stageExit, () => stage.exit(STAGE_EXIT));
    once('mood', T >= C.mood.at, () => moodTo('about', C.mood.dur));
    once('frame', T >= C.frame, () => { liveSets.add('about'); aboutSet.playPart('frame'); });
    once('catEnter', T >= C.catEnter.at, () => {
      cat.setMode('sleep', { instant: true });
      cat.group.visible = true;
      placeCat(CAT.enterFromX, plan.catPos.z);
      catMove = { from: { x: CAT.enterFromX, z: plan.catPos.z }, to: plan.catPos, t: 0, dur: C.catEnter.dur, ease: easeOutCubic };
    });
    once('turnToCat', T >= C.turnToCat, () => { yawTarget = plan.heading; });
    once('runToCat', T >= C.runToCat, startRunToCat);
    once('catTurn', tStomp >= 0 && T >= tStomp + CAT.turnDelay, () => {
      catYawTarget = catFace(cat.group.position, POS.about);
      cat.setLookTarget(billboardPhoto());
    });
    once('panic', tStomp >= 0 && T >= tStomp + STOMP.panicAfter, () => {
      moveChar(POS.about, { action: 'panicRun', speed: PANIC.speed, acc: PANIC.acc, dec: PANIC.dec, fatigue: PANIC.fatigue, onEnd: () => { tArrive = T; } });
      // stop() dari panicRun otomatis masuk ke tiredLoop (lihat createCharacter)
    });
    once('content', tArrive >= 0 && s.T >= tArrive + ABOUT_AFTER.contentDelay, () => { tContent = s.T; aboutSet.playPart('content'); });
    if (tContent >= 0 && tContentDone < 0) {
      const lt = s.T - tContent;
      const g = ABOUT_AFTER.glances.some((st) => lt >= st && lt < st + ABOUT_AFTER.glanceDur);
      character.setGaze(g ? ABOUT_AFTER.glance[0] : 0, g ? ABOUT_AFTER.glance[1] : 0);
    }
    once('sigh', tContentDone >= 0 && s.T >= tContentDone + ABOUT_AFTER.sighDelay, () => {
      tSigh = s.T; character.setGaze(0, 0); character.play('sigh');
    });
    once('present', tSigh >= 0 && s.T >= tSigh + ABOUT_AFTER.present, () => {
      finishTransition('about');
      arriveAbout({ skipCard: true });
    });
  }

  // ======================= ABOUT → MAIN (← BACK) =======================
  function scriptBackToMain(s) {
    const C = TO_MAIN, T = s.T, once = s.once;
    once('uiOut', true, () => { character.setGaze(0, 0); character.stop(); resetUi(false); hideBubble(); });
    once('contentHide', T >= C.contentHide.at, () => aboutSet.hidePart('content', { speed: C.contentHide.speed }));
    once('frameHide', T >= C.frameHide.at, () => aboutSet.hidePart('frame', { speed: C.frameHide.speed }));
    once('catWalk', T >= C.catWalk, () => catWalkTo({ x: CAT.exitToX, z: cat.group.position.z }, () => { cat.group.visible = false; }));
    once('mood', T >= C.mood.at, () => moodTo('main', C.mood.dur));
    once('stageEnter', T >= C.stageEnter, () => stage.enterBack(STAGE_REENTER));
    once('runHome', T >= C.runHome.at, () => {
      const R = C.runHome;
      moveChar(POS.closeUp, { action: 'run', dur: R.dur, acc: R.acc, dec: R.dec, fatigue: R.fatigue, onEnd: () => { tHome = s.T; } });
      camTo(FRAMING.closeUp, R.dur);
    });
    once('nav', tHome >= 0 && s.T >= tHome + C.navBubble, () => {
      liveSets.delete('about');
      finishTransition('main');
      showNav();
    });
  }

  // ======================= MAIN → section lain =======================
  function scriptMainOut(s) {
    const C = MAIN_OUT, T = s.T, once = s.once;
    once('nod', true, () => { character.setGaze(0, 0); character.play('nod'); });
    once('bubbleOut', T >= C.bubbleOut, () => hideBubble());
    once('runBack', T >= C.runBack.at, () => {
      const R = C.runBack;
      moveChar(POS.mainOut, { action: 'runBack', dur: R.dur, acc: R.acc, dec: R.dec, fatigue: R.fatigue, faceEnd: null,
        onEnd: () => { character.rebaseYaw(Math.PI); yawTarget = cg.rotation.y; } });
    });
    once('camera', T >= C.camera.at, () => camTo(FRAMING.stage, C.camera.dur));
    once('stageExit', T >= C.stageExit, () => stage.exit(STAGE_EXIT));
    once('mood', T >= C.mood.at, () => moodTo(s.to, C.mood.dur));
    once('curtain', T >= C.curtain, () => { s.name = 'curtain'; s.T = CURTAIN.close; s.fired = { nod: true, uiOut: true }; });
  }

  // ======================= Pergantian tirai beludru (generik) =======================
  function scriptCurtain(s) {
    const C = CURTAIN, T = s.T, once = s.once;
    once('nod', true, () => { character.setGaze(0, 0); if (!s.silent) character.play('nod'); });
    once('uiOut', T >= C.uiOut, () => { resetUi(false); hideBubble(); });
    once('close', T >= C.close, () => { liveSets.add('curtain'); projectsSet.curtainClose(); });
    if (!s.closedAt && s.fired.close && projectsSet.curtainClosed) s.closedAt = T;
    once('behind', s.closedAt && T >= s.closedAt + C.behind, () => { setupSection(s.to, { arrival: true }); liveSets.add('curtain'); });
    once('open', s.closedAt && T >= s.closedAt + C.behind + C.open, () => projectsSet.curtainOpen());
    once('arrive', s.fired.open && !projectsSet.curtainMoving && !projectsSet.curtainClosed, () => {
      if (s.to !== 'projects') liveSets.delete('curtain');
      finishTransition(s.to);
      arrive(s.to);
    });
  }

  // ======================= PROJECTS → PRODUCTS =======================
  function scriptToProducts(s) {
    const C = TO_PRODUCTS, T = s.T, once = s.once;
    once('nod', true, () => { character.setGaze(0, 0); character.play('nod'); clearHat(true); });
    once('uiOut', T >= C.uiOut, () => { resetUi(false); hideBubble(); });
    once('flyOut', T >= C.flyOut, () => projectsSet.flyOut());
    once('reveal', T >= C.reveal, () => { liveSets.add('products'); productsSet.reveal(); moodTo('products', 1.5); });
    once('title', T >= C.title, () => { ui.productsTitle = true; });
    once('catLeap', T >= C.catLeap, () => {
      const tv = productsSet.tvGroup(CAT.tv);
      tv.updateWorldMatrix(true, false);
      const to = tv.localToWorld(v2.set(...CAT.tvSeat)).clone();
      catLeap(to, () => { catOnTv(); });
    });
    once('sink', T >= C.sinkTurntable, () => projectsSet.sinkTurntable(true));
    once('remote', T >= C.remote, () => { giveRemote(); say(data.LINES.channel); });
    once('done', T >= C.done && !catLeapAnim, () => { liveSets.delete('projects'); finishTransition('products'); });
  }
  function giveRemote() {
    if (!remote) { remote = productsSet.makeRemote(); character.attach(remote, 'handR'); }
    character.play('holdRemote');
  }

  // ======================= PRODUCTS → CONTACT =======================
  function scriptToContact(s) {
    const C = TO_CONTACT, T = s.T, once = s.once;
    once('nod', true, () => {
      character.setGaze(0, 0); character.play('nod');
      if (remote) { character.detach(remote); remote = null; }
      productsSet.unfocus(); productsSet.setHovered(-1); camTo(FRAMING.stage, 0.8);
    });
    once('uiOut', T >= C.uiOut, () => { resetUi(false); hideBubble(); });
    once('catLeap', T >= C.catLeap, () => catLeap({ x: CAT.contact.x, y: stage.getSurfaceY(CAT.contact.x, CAT.contact.z), z: CAT.contact.z }, () => {
      catYawTarget = catFace(cat.group.position, POS.contact); cat.setMode('idle');
    }));
    once('sink', T >= C.sink && !catLeapAnim, () => productsSet.sink());
    once('mood', T >= C.mood.at, () => moodTo('contact', C.mood.dur));
    once('walk', T >= C.walk, () => moveChar(POS.contact, { action: 'walk', speed: WALK.speed, acc: WALK.acc, dec: WALK.dec, onEnd: () => { s.walked = s.T; } }));
    once('camera', T >= C.camera.at, () => camTo(FRAMING.contact, C.camera.dur));
    once('lower', T >= C.lower, () => { liveSets.add('contact'); contactSet.lower(); });
    once('arrive', s.walked != null && s.fired.sink, () => {
      liveSets.delete('products');
      finishTransition('contact');
      arriveContact({ lowered: true });
    });
  }

  // ======================= Kedatangan section =======================
  function arrive(name) {
    if (name === 'about') arriveAbout();
    else if (name === 'projects') arriveProjects();
    else if (name === 'products') arriveProducts();
    else if (name === 'contact') arriveContact();
    else if (name === 'main') showNav();
  }
  function arriveAbout(o = {}) {
    const A = ARRIVE.about;
    if (!o.skipCard) after(A.card, () => { ui.aboutCard = { shown: true, more: false, instant: false }; ui.caption = true; });
    after(A.present, () => {
      character.play('presentLeft');
      say(data.LINES.about);
      fx('accent', { target: 'present' });
      after(ABOUT_AFTER.presentDur, () => { if (character.current === 'presentLeft') character.stop(); });
    });
    after(A.back, () => { ui.back = true; });
  }
  function arriveProjects() {
    const A = ARRIVE.projects;
    projectsArrived = false;
    after(A.flaps, () => projectsSet.dropFlaps());
    after(A.card, () => { ui.projectCard = { shown: true, index: projectsSet.current(), instant: false }; });
    after(A.point, () => { character.play('pointRight'); say(data.LINES.projects); });
    after(A.hat, () => { projectsArrived = true; projectsSet.setAuto(true); syncHat(true); });
  }
  function arriveProducts() {
    const A = ARRIVE.products;
    productsSet.reveal();
    after(A.title, () => { ui.productsTitle = true; });
    after(A.remote, () => { giveRemote(); say(data.LINES.channel); });
  }
  function arriveContact(o = {}) {
    const A = ARRIVE.contact;
    if (!o.lowered) after(A.lower, () => contactSet.lower());
    after(A.title, () => { ui.contact = { ...ui.contact, title: true, footer: true }; });
    after(A.bow, () => {
      character.play('bow'); cat.play('bow'); contactSet.confetti();
      say(data.LINES.wrap, { thenNav: false });
    });
    after(A.signs, () => contactSet.raiseSigns());
    after(A.email, () => { ui.contact = { ...ui.contact, email: true }; });
    after(A.together, () => say(data.LINES.together, { thenNav: false }));
    after(A.fullStory, () => say(data.LINES.fullStory, { resume: true, thenNav: false }));
    after(A.nav, () => { if (!ui.bubble || ui.bubble.resume) showNav(); });
  }

  // ======================= Persiapan section (di balik tirai / lompat langsung) =======================
  function setupSection(name, o = {}) {
    const arrival = !!o.arrival;
    clearTimers('section'); clearTimers('bubble');
    move = null; catMove = null; catLeapAnim = null; catBusy = false; hopping = false;
    dropProps(); clearHat(true);
    character.reset(); character.setGaze(0, 0);
    cat.group.visible = true; cat.setLookTarget(null);
    // set lama disembunyikan, set baru siap
    aboutSet.hideAll(); productsSet.hide(); contactSet.hide();
    projectsSet.setFlown(0); projectsSet.sinkTurntable(false, true); projectsSet.setAuto(false);
    showSets(name);
    if (name === 'main') {
      stage.showAll(REVEAL_SEQUENCE);
      moodTo('main', 0); camSet(FRAMING.closeUp);
      teleportChar(POS.closeUp);
      cat.group.visible = false; catToWorld();
    } else {
      stage.exit(STAGE_EXIT, { instant: true });
      moodTo(name, 0);
    }
    if (name === 'about') {
      aboutSet.showAll();
      camSet(FRAMING.stage);
      teleportChar(POS.about);
      placeCat(CAT.about.x, CAT.about.z);
      cat.group.rotation.y = catYawTarget = catFace(CAT.about, POS.about);
      cat.setLookTarget(billboardPhoto());
      cat.setMode('grumpy', { instant: true });
    } else if (name === 'projects') {
      camSet(FRAMING.stage);
      teleportChar(POS.projects);
      catOnTurntable();
      if (arrival) projectsSet.raiseFlaps(); else projectsSet.settleFlaps();
    } else if (name === 'products') {
      camSet(FRAMING.stage);
      teleportChar(POS.products);
      if (!arrival) productsSet.reveal(true);   // kedatangan lewat tirai: TV naik setelah tirai terbuka
      catOnTv();
      if (!arrival) { remote = productsSet.makeRemote(); character.attach(remote, 'handR'); character.play('holdRemote'); }
    } else if (name === 'contact') {
      camSet(FRAMING.contact);
      teleportChar(POS.contact);
      placeCat(CAT.contact.x, CAT.contact.z);
      cat.group.rotation.y = catYawTarget = catFace(CAT.contact, POS.contact);
      cat.setMode('idle', { instant: true });
      if (!arrival) { contactSet.lower(true); contactSet.raiseSigns(true); }
    }
    stage.update(0, now);
  }

  // ======================= Transisi: mulai, jalan, selesai =======================
  function makeScript(name, from, to, extra = {}) {
    const s = { name, from, to, T: 0, fired: {}, ...extra };
    s.once = (key, cond, fn) => { if (!s.fired[key] && cond) { s.fired[key] = true; fn(); } };
    return s;
  }
  function startScript(name, to, extra) {
    const from = section;
    clearTimers('section');
    tStomp = tArrive = tContent = tContentDone = tSigh = tHome = -1;
    surfY = null;
    script = makeScript(name, from, to, extra);
    section = to;
    ui.section = to; ui.transitioning = true;
  }
  function finishTransition(to) {
    script = null; section = to;
    ui.section = to; ui.transitioning = false;
  }

  function go(target) {
    if (target === 'world') { anotherWorld(); return; }
    if (aw && aw.active) return;
    if (script || target === section) return;
    const from = section;
    if (reducedMotion) { jumpTo(target); return; }
    if (from === 'main' && target === 'about') startScript('aboutIntro', 'about');
    else if (from === 'about' && target === 'main') startScript('backToMain', 'main');
    else if (from === 'projects' && target === 'products') startScript('toProducts', 'products');
    else if (from === 'products' && target === 'contact') startScript('toContact', 'contact');
    else if (from === 'main') startScript('mainOut', target);
    else startScript('curtain', target);
  }
  // Lompat langsung ke kondisi akhir section (Skip, Back browser, refresh pada hash, reduced motion)
  function jumpTo(target) {
    script = null;
    clearTimers();
    projectsSet.curtainOpen(true); liveSets.delete('curtain');
    resetUi(true);
    setupSection(target, { arrival: false });
    section = target; ui.section = target; ui.transitioning = false;
    if (target === 'about') { ui.aboutCard = { shown: true, more: false, instant: true }; ui.caption = true; ui.back = true; }
    if (target === 'projects') { ui.projectCard = { shown: true, index: projectsSet.current(), instant: true }; projectsArrived = true; projectsSet.setAuto(true); syncHat(false); }
    if (target === 'products') ui.productsTitle = true;
    if (target === 'contact') ui.contact = { title: true, email: true, footer: true, instant: true };
    showNav(true);
    aboutSet.update(0, now);
  }
  function skip() { if (aw && aw.active) { aw.skip(); return; } if (script) jumpTo(script.to); }

  // ======================= Interaksi per section =======================
  // ---- About: MORE ABOUT ME ----
  function aboutMore(open) {
    if (section !== 'about' || script) return;
    ui.aboutCard = { ...ui.aboutCard, more: !!open, instant: false };
    if (open) { camTo(FRAMING.aboutMore, 1.4); character.play('nod'); hideBubble(); }
    else { camTo(FRAMING.stage, 1.1); showNav(); }
  }

  // ---- Projects ----
  function clearHat(instant) {
    if (!hat) return;
    if (instant) { character.detach(hat); disposeHat(hat); hat = null; hatAnim = null; return; }
    // helm terlempar lepas (keepWorld) lalu jatuh berputar
    character.detach(hat, true);
    const h = hat; hat = null;
    hatAnim = { obj: h, t: 0, v: new THREE.Vector3(-1.6, 3.4, 1.2), spin: new THREE.Vector3(5, 3, 7), mode: 'throw' };
  }
  function putHat(animated) {
    if (hat) return;
    hat = projectsSet.makeHardHat();
    character.attach(hat, 'head');
    if (animated) hatAnim = { obj: hat, t: 0, mode: 'drop', baseY: hat.position.y };
  }
  function stepHat(dt) {
    if (!hatAnim) return;
    const a = hatAnim; a.t += dt;
    if (a.mode === 'drop') {
      const u = clamp01(a.t / HAT.dropDur);
      a.obj.position.y = a.baseY + HAT.dropFrom * (1 - easeOutBounce(u));
      if (u >= 1) hatAnim = null;
    } else {
      a.v.y -= 9.8 * dt;
      a.obj.position.addScaledVector(a.v, dt);
      a.obj.rotation.x += a.spin.x * dt; a.obj.rotation.y += a.spin.y * dt; a.obj.rotation.z += a.spin.z * dt;
      if (a.t > HAT.throwDur) { if (a.obj.parent) a.obj.parent.remove(a.obj); disposeHat(a.obj); hatAnim = null; }
    }
  }
  function disposeHat(o) { o.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }
  function syncHat(withLines) {
    const p = data.PROJECTS[projectsSet.current()];
    if (!p) return;
    if (p.status === 'IN PROGRESS' && !hat) { putHat(withLines); if (withLines) say(data.LINES.cooking); }
    else if (p.status !== 'IN PROGRESS' && hat) { clearHat(!withLines); if (withLines) say(data.LINES.shipped); }
  }
  projectsSet.on('change', ({ index, auto }) => {
    if (section !== 'projects') return;
    ui.projectCard = { ...ui.projectCard, index, instant: false };
    if (script) return;
    // menoleh ke papan yang sedang di depan
    character.setGaze(-0.9, 0.05);
    after(1.4, () => character.setGaze(0, 0), 'gaze');
    // putar otomatis: helm tetap berganti, tapi tanpa bubble (bubble "Where to next?" tidak terus tergantikan)
    if (projectsArrived) syncHat(!auto);
  });
  function catClickProjects() {
    if (catBusy) return;
    catBusy = true;
    cat.play('swat');
    after(0.35, () => {
      projectsSet.spin(1);
      character.play('dizzy'); say(data.LINES.whoa);
    });
    after(2.6, () => { catBusy = false; });
  }

  // ---- Products ----
  function productFocus(i) {
    if (section !== 'products' || script || i < 0) return;
    productsSet.focus(i);
    camTo(productsSet.cameraFor(i, 'focus'), PRODUCT_FOCUS.camDur);
    ui.productPanel = { index: i, playing: true };
    hideBubble();
    // karakter berjalan ke samping TV itu (kanan layar dari TV), menghadap kamera
    const s = productsSet.screenWorld(i);
    const to = { x: s.x + PRODUCT_FOCUS.charOffset[0], z: s.z + PRODUCT_FOCUS.charOffset[1] };
    character.stop();
    moveChar(to, { action: 'walk', speed: WALK.speed, acc: WALK.acc, dec: WALK.dec, onEnd: () => { if (remote) character.play('holdRemote'); } });
  }
  function productUnfocus() {
    if (section !== 'products') return;
    productsSet.unfocus();
    ui.productPanel = { index: -1, playing: true };
    ui.entering = null;
    camTo(FRAMING.stage, 1.0);
    moveChar(POS.products, { action: 'walk', speed: WALK.speed, acc: WALK.acc, dec: WALK.dec, onEnd: () => { if (remote) character.play('holdRemote'); showNav(); } });
  }
  function productPlay(play) {
    const i = productsSet.focused; if (i < 0) return;
    productsSet.setPaused(i, !play);
    ui.productPanel = { ...ui.productPanel, playing: !!play };
    if (play) character.play('pointRemote');
  }
  function productHit() {
    const i = productsSet.focused; if (i < 0 || character.current === 'smackLeft') return;
    character.play('smackLeft');
    after(SMACK_HIT, () => {
      productsSet.hit(i);
      cat.play('startle'); fx('alert', { target: 'cat' });
      say(data.LINES.oldTv, { thenNav: false });
    });
  }
  function productDemo() {
    const i = productsSet.focused; if (i < 0 || ui.entering) return;
    character.play('cheer'); say(data.LINES.seeYou, { thenNav: false });
    ui.entering = { index: i, color: productsSet.screenColor(i), link: data.PRODUCTS[i].link, phase: 'enter' };
    after(PRODUCT_FOCUS.cheerBeforeEnter, () => {
      productsSet.enter(i);
      camTo(productsSet.cameraFor(i, 'enter'), PRODUCT_FOCUS.enterCamDur);
    });
  }
  productsSet.on('entered', ({ index, link }) => {
    if (!ui.entering) return;
    ui.entering = { ...ui.entering, phase: 'covered' };
    fx('openLink', { url: link, index });
  });
  // pengunjung kembali ke tab ini setelah LIVE DEMO
  function welcomeBack() {
    if (!ui.entering) return;
    const i = ui.entering.index;
    ui.entering = null;
    productsSet.unfocus();
    camTo(productsSet.cameraFor(i, 'focus'), 0.01);
    after(0.05, () => camTo(FRAMING.stage, 1.3));
    ui.productPanel = { index: -1, playing: true };
    moveChar(POS.products, { action: 'walk', speed: WALK.speed, acc: WALK.acc, dec: WALK.dec, onEnd: () => {
      character.play('wave'); say(data.LINES.welcomeBack);
    } });
  }

  // ---- Contact ----
  function contactEmail() {
    if (section !== 'contact' || script || held) return;
    held = contactSet.makePlane();
    character.attach(held, 'handL', { rot: [Math.PI / 2, 0, Math.PI / 2], scale: 0.6 });
    character.play('throwL');
    after(THROW_RELEASE, () => {
      const p = character.slotWorldPosition('handL').clone();
      const obj = held; held = null;
      character.detach(obj, true);              // lepas tanpa meloncat: terbang dari posisi & rotasi di tangan
      contactSet.throwPlane(p, obj);
      fx('mailto', { email: data.CONTACT.email });
      say(data.LINES.flying);
    });
  }
  function contactResume() {
    if (section !== 'contact' || script || held || ui.resume) return;
    held = contactSet.makeSheet();
    character.attach(held, 'handL', { scale: 0.75 });
    character.play('throwL');
    hideBubble();
    after(THROW_RELEASE, () => {
      const p = character.slotWorldPosition('handL').clone();
      const obj = held; held = null;
      character.detach(obj, true);
      contactSet.tossResume(p, obj);
      ui.resume = { name: data.CONTACT.resumeName, done: false };
      fx('download', { url: data.CONTACT.resume, name: data.CONTACT.resumeName });
    });
  }
  contactSet.on('resumeDone', () => {
    if (ui.resume) ui.resume = { ...ui.resume, done: true };
    say(data.LINES.thanks, { hold: 2.5 });
    character.play('bow'); cat.play('bow');
  });
  // hover papan sosial: kucing berjalan ke papan terdekat lalu mencakar
  function contactSignHover(i) {
    contactSet.setHovered(i);
    if (i < 0 || section !== 'contact' || script || catLeapAnim || catBusy) return;
    catBusy = true;
    const sp = contactSet.signWorldPosition(i, v1);
    const to = { x: sp.x + (sp.x < 0 ? 0.75 : -0.75), z: sp.z + 0.45 };
    catWalkPath(catRoute(to), () => {
      catYawTarget = catFace(cat.group.position, sp);
      cat.setMode('idle');
      after(0.25, () => { cat.play('swat'); contactSet.swat(i); }, 'cat');
      after(1.1, () => { catBusy = false; }, 'cat');
    });
  }
  function contactSignClick(i) { contactSet.clickSign(i); }
  contactSet.on('sign', ({ url }) => fx('openLink', { url, newTab: true }));

  // ---- Another World (fase berikutnya) ----
  function anotherWorld() {
    if (script) return;
    if (aw) { aw.start(); return; }
    character.play('shake'); say(data.LINES.soon, { hold: 2.2 });
  }

  // ---- Klik karakter / kucing (interaksi bebas) ----
  function clickCharacter() {
    if (script || move) return;
    const pool = ['wave', 'nod', 'thumbs'];
    const keep = character.current === 'holdRemote';
    character.play(pool[Math.floor(Math.random() * pool.length)]);
    if (keep) after(2.6, () => { if (remote && !character.current) character.play('holdRemote'); }, 'gesture');
  }
  function clickCat() {
    if (script || catLeapAnim) return;
    if (section === 'projects') { catClickProjects(); return; }
    if (!cat.current) cat.play(Math.random() < 0.5 ? 'shake' : 'sideEye');
  }

  // ======================= Loop =======================
  aboutSet.on('billboardSiap', () => {
    if (script && script.name === 'aboutIntro') { ui.aboutCard = { shown: true, more: false, instant: false }; ui.caption = true; }
  });
  aboutSet.on('contentSelesai', () => { if (script && script.name === 'aboutIntro' && tContentDone < 0) tContentDone = script.T; });

  function update(dt, t) {
    now = t; clock += dt;
    if (stompInfo && stompInfo.footError == null && stompInfo.side) {
      const f = character.getFootWorldPosition(stompInfo.side), tip = cat.getTailTipWorldPosition();
      stompInfo.footError = Math.hypot(f.x - tip.x, f.z - tip.z);
    }
    if (script) {
      script.T += dt;
      const s = script;
      if (s.name === 'aboutIntro') scriptAboutIntro(s);
      else if (s.name === 'backToMain') scriptBackToMain(s);
      else if (s.name === 'mainOut') scriptMainOut(s);
      else if (s.name === 'curtain') scriptCurtain(s);
      else if (s.name === 'toProducts') scriptToProducts(s);
      else if (s.name === 'toContact') scriptToContact(s);
    }
    runTimers();
    if (aw) aw.update(dt, t);
    stepMove(dt);
    stepCat(dt);
    stepCatLeap(dt);
    stepHat(dt);
    stepMood();
    if (!yawFrozen) cg.rotation.y += wrap(yawTarget - cg.rotation.y) * (1 - Math.exp(-dt * 7));
    if (cat.group.visible && catYawTarget != null) cat.group.rotation.y += wrap(catYawTarget - cat.group.rotation.y) * (1 - Math.exp(-dt * CAT.turnRate));
  }

  // bubble opening (sambutan / "Where should we go?") tetap; hanya UI section yang di-reset
  resetUi(true);
  ui.section = 'main'; ui.transitioning = false;

  return {
    update, go, jumpTo, skip, cameraPose, say, showNav, hideBubble,
    setScene(s) { scene = s; },
    // Another World: lepas/kembalikan kendali arah hadap kucing (null = tidak diputar director, mis. saat digendong)
    setCatYaw(v) { catYawTarget = v; catMove = null; catLeapAnim = null; },
    get section() { return section; },
    get transitioning() { return !!script; },
    get script() { return script ? script.name : null; },
    isLive: (name) => liveSets.has(name),
    get stompInfo() { return stompInfo; },
    get plan() { return plan; },
    // interaksi
    aboutMore, clickCharacter, clickCat, catClickProjects,
    productFocus, productUnfocus, productPlay, productHit, productDemo, welcomeBack,
    contactEmail, contactResume, contactSignHover, contactSignClick, anotherWorld,
    get busy() { return !!script || !!move || !!(aw && aw.active); },
    // ---------- Another World ----------
    attachAnotherWorld({ portal, glitch, link }) {
      aw = createAnotherWorld({
        character, cat, stage, sets, portal, glitch, ui, link, reducedMotion, FRAMING, POS,
        fx, say, showNav, hideBubble, moveChar, camTo, camSet,
        section: () => section,
        scene: () => scene,
        setTransitioning: (on) => { ui.transitioning = !!on; },
        setYaw: (v) => { yawTarget = v; },
        freezeYaw: (on) => { yawFrozen = !!on; },
        setCatYaw: (v) => { catYawTarget = v; catMove = null; catLeapAnim = null; },
        camIsCloseUp: () => cam.to === FRAMING.closeUp,
        placeChar: (p) => { move = null; surfY = null; place(p.x, p.z); },
        dropRemote: () => { if (!remote) return false; character.detach(remote); remote = null; if (character.current === 'holdRemote') character.stop(); return true; },
        giveRemote: () => giveRemote(),
        catLeapTo: (to, dur, onLand) => {
          const s0 = cat.group.scale.x;
          catLeap(to, () => { cat.group.scale.setScalar(1); cat.setMode('idle'); catYawTarget = catFace(cat.group.position, cg.position); if (onLand) onLand(); });
          catLeapAnim.dur = reducedMotion ? 0.01 : dur; catLeapAnim.s0 = s0;
        },
        catWalkOff: () => catWalkTo({ x: CAT.exitToX, z: cat.group.position.z }, () => { cat.group.visible = false; }),
        finishCatAt: (p, hide) => { placeCat(p.x, p.z); cat.group.scale.setScalar(1); cat.setMode('idle', { instant: true }); catYawTarget = 0; if (hide) cat.group.visible = false; },
        // kembali ke posisi section setelah Return (instant = untuk Skip)
        charHome: (instant, onEnd) => {
          const p = POS[section];
          const done = () => { if (remote) character.play('holdRemote'); if (onEnd) onEnd(); };
          if (instant) { if (p) { move = null; surfY = null; place(p.x, p.z); yawTarget = 0; } done(); return; }
          if (p && Math.hypot(cg.position.x - p.x, cg.position.z - p.z) > 0.15) moveChar(p, { action: 'walk', speed: WALK.speed, acc: WALK.acc, dec: WALK.dec, faceEnd: 0, onEnd: done });
          else done();
        },
        catHome: (instant) => {
          const s = section;
          if (s === 'main') return;
          const seat = () => {
            if (s === 'contact') { placeCat(CAT.contact.x, CAT.contact.z); cat.group.rotation.y = catYawTarget = catFace(CAT.contact, POS.contact); cat.setMode('idle', { instant: !!instant }); }
            else if (s === 'about') { placeCat(CAT.about.x, CAT.about.z); cat.group.rotation.y = catYawTarget = catFace(CAT.about, POS.about); cat.setLookTarget(billboardPhoto()); cat.setMode('grumpy', { instant: !!instant }); }
            else if (s === 'projects') catOnTurntable();
            else catOnTv();
          };
          if (instant) { cat.group.visible = true; cat.group.scale.setScalar(1); catMove = null; catLeapAnim = null; seat(); return; }
          if (s === 'about' || s === 'contact') { catWalkPath(catRoute(CAT[s]), seat); return; }
          const g = s === 'projects' ? projectsSet.turntable : productsSet.tvGroup(CAT.tv), a = projectsSet.step * CAT.turntable.at;
          const local = s === 'projects' ? new THREE.Vector3(Math.sin(a) * CAT.turntable.radius, 0.03, Math.cos(a) * CAT.turntable.radius) : new THREE.Vector3(...CAT.tvSeat);
          g.updateWorldMatrix(true, false);
          catLeap(g.localToWorld(local), seat);
        }
      });
      return aw;
    },
    worldHover: (on, kind) => { if (aw && !script) aw.setHover(on, kind); },
    worldReturn: (savedSection) => { if (aw) aw.startReturn(savedSection); },
    get worldActive() { return !!(aw && aw.active); },
    get worldMode() { return aw ? aw.mode : 'idle'; }
  };
}

// Elemen opening keluar seperti tirai teater dibuka (panggung batu & batu kecil tetap).
// key = tag item / grup di createOpeningStage; to = geseran (mirror: item kiri ke kiri, kanan ke kanan).
export const STAGE_EXIT = [
  { key: 'cloudLeft', delay: 0, dur: 1.2, to: [-11, 0.4, 0] },
  { key: 'cloudRight', delay: 0.15, dur: 1.2, to: [11, 0.4, 0] },
  { key: 'strips', delay: 0.2, dur: 1.0, to: [12, 0, 0], mirror: true, stagger: 0.05 },
  { key: 'sun', delay: 0.55, dur: 1.4, to: [0, -7.5, 0] },
  { key: 'hillsBack', delay: 0.45, dur: 1.15, to: [10, 0, 0], mirror: true, stagger: 0.05 },
  { key: 'hillsFront', delay: 0.55, dur: 1.05, to: [10, 0, 0], mirror: true, stagger: 0.05 },
  { key: 'plants', delay: 0.65, dur: 0.75, to: [0, -2.2, 0], stagger: 0.06 }
];
// Masuk kembali (urutan seperti opening, jedanya dipadatkan)
export const STAGE_REENTER = REVEAL_SEQUENCE
  .filter((s) => s.key !== 'stage' && s.key !== 'rocks')
  .map((s, i) => ({ key: s.key, delay: i === 0 ? 0 : Math.min(s.delay, 0.25) }));

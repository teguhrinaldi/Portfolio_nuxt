// Scene "Move to Another World": hover bertahap pada tombol ✦ ANOTHER WORLD, klik → portal TV turun, kucing ke
// pelukan, karakter melompat masuk TV, kamera menembus layar, loading pita film, pindah ke oddlyrinaldi;
// saat pengunjung kembali → keluar dari TV, "I'm back!", properti section kembali, "Where to next?".
// Dipanggil dari director (ctx = helper director). Semua durasi, posisi, & teks ada di konstanta atas file.
import * as THREE from 'three';
import { CROUCH_JUMP } from './createCharacter.js';
import { AW_STORAGE_KEY } from './uiState.js';

// ---------- Teks (dunia: bahasa Inggris) ----------
export const AW_LINES = {
  huh: 'Huh?',
  notRight: "Something's not right!",
  phew: 'Phew. False alarm.',
  ready: 'Ready? Hold on tight!',
  seeYou: 'See you on the other side!',
  back: "I'm back! Did you miss me?",
  label: 'oddlyrinaldi',
  loading: 'OPENING ANOTHER WORLD…'
};

// ---------- Hover tombol (tanpa klik) ----------
export const AW_HOVER = {
  steps: [{ after: 0, L: 0.1 }, { after: 1, L: 0.3 }, { after: 2, L: 0.6 }],   // lama hover → level glitch
  focusMax: 0.1,          // fokus keyboard cukup sampai level ini
  tween: 0.3,
  leaveDur: 0.8,          // kursor pergi: L → 0
  phewDur: 1.5,
  wobble: 0.012           // properti panggung bergoyang kecil (rad / unit) pada level ≥ 0.3
};

// ---------- Klik: Portal (detik sejak klik) ----------
export const AW_PORTAL = {
  spike: { L: 1.0, tween: 0.12, holdAt: 0.4, holdL: 0.35, holdTween: 0.45 },
  clearProps: 0.15,       // singkirkan properti section aktif
  walk: 0.3,              // karakter ke tengah depan (kalau belum di sana)
  center: { x: 0, z: 2.0 },
  runIfFarther: 2.6,      // jarak lebih dari ini → berlari, bukan berjalan
  descend: 0.8,           // portalTV.descend() (durasi di createPortalTV)
  swirl: [0.7, 0.9],
  ready: 2.2,             // menghadap TV + "Ready? Hold on tight!"
  catLeap: 2.8, catLeapDur: 0.7, catLeapHeight: 1.1,
  fitBudgetMs: 6,          // anggaran per frame untuk mencari posisi kucing di pelukan (dicicil, tanpa frame macet)
  enter: 3.9              // mulai D3 (masuk ke TV)
};
// ---------- Masuk ke TV (detik sejak AW_PORTAL.enter) ----------
export const AW_ENTER = {
  flightDur: 0.7, flightArc: 0.8, spins: 1, scale: 0.25,
  glass: 0.35, glassDur: 0.5,
  swirlFast: [2.2, 1.0],
  wave: 2.0,              // karakter kecil di dalam TV melambai (diulang)
  label: 2.0,             // label "oddlyrinaldi" di atas TV
  bubble: 2.6,            // "See you on the other side!" keluar dari TV
  levelTo: 0.5, levelTween: 2.5,
  leave: 5.5              // mulai D4
};
// ---------- Pindah (detik sejak AW_ENTER.leave) ----------
export const AW_LEAVE = {
  camAt: 0.3, camDur: 1.5, camL: 0.9,
  coverAt: 1.5, coverL: 0.15,
  cellsFrom: 2.1, cellsTo: 3.6, cells: 10,
  linkAt: 3.65,           // label besar "oddlyrinaldi ↗"
  go: 3.9                 // buka link di tab baru (tab portofolio tetap)
};
// ---------- Kembali (detik sejak Return dimulai) ----------
export const AW_RETURN = {
  coverOut: [0, 0.5], camAt: 0.6, camDur: 1.0,
  ripple: 1.75, jumpAt: 1.8, jumpDur: 0.7, jumpArc: 1.0, squashDur: 0.28,
  catOff: 2.55, catLeapDur: 0.6, catSpot: { x: -1.15, z: 2.35 },
  tada: 2.9, glitchOff: 3.0,
  ascend: 3.3, restore: 3.7,
  nav: 5.0,
  mainRunHome: 4.4,       // section Main: berlari kembali ke close-up sebelum "Where should we go?"
  sectionHome: 3.9,       // section lain: berjalan kembali ke posisi section, lalu properti kembali
  catHome: 0.5,           // kucing kembali ke tempatnya (detik setelah properti kembali)
  navAfterHome: 0.9
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth01 = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOutCubic = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const line = (text) => [[{ text }]];

/**
 * ctx (dari director): character, cat, stage, sets, portal, glitch, ui, link, reducedMotion,
 *   say(text, opts), showNav(instant), hideBubble(instant), moveChar(to, opts), setYaw(v), freezeYaw(on),
 *   setCatYaw(v), camTo(def, dur), camSet(def), FRAMING, POS, section(), setTransitioning(on), scene(),
 *   jumpSection(name), fx(name, data)
 */
export function createAnotherWorld(ctx) {
  const { character, cat, portal, glitch, ui, sets } = ctx;
  const cg = character.group;
  let mode = 'idle';            // idle | hover | portal | enter | leave | gone | return
  let T = 0, fired = {}, section = 'main';
  let hover = null;             // { t, kind, stage }
  let phewUntil = -1, whisperId = 0;
  let flight = null, catLeap = null, catPrep = null, landSquash = null;
  const cleared = {};           // properti yang disingkirkan (untuk dikembalikan)
  let clock = 0;
  const once = (k, cond, fn) => { if (!fired[k] && cond) { fired[k] = true; fn(); } };
  const V = () => new THREE.Vector3();

  function whisper(text, dur = 0) {
    ui.world.whisper = text ? { id: ++whisperId, text, until: dur ? clock + dur : 0 } : null;
  }
  function setLevel(L, tween) { glitch.setLevel(L, { tween }); ui.world.level = Math.round(L * 100) / 100; if (glitch.reducedMotion) ui.world.dim = L * 0.45; }

  // ---------- Properti section: singkirkan & kembalikan (API yang sudah ada) ----------
  const contactSink = { from: 0, to: 0, t0: -9, dur: 0.9 };
  function clearProps(instant) {
    const s = section;
    cleared.section = s;
    if (s === 'about') { cleared.aboutCard = ui.aboutCard.shown; ui.aboutCard = { ...ui.aboutCard, shown: false, more: false, instant: !!instant }; ui.caption = false; ui.back = false; }
    if (s === 'projects') {
      cleared.projectCard = true; ui.projectCard = { ...ui.projectCard, shown: false, instant: !!instant };
      sets.projects.setAuto(false);
      if (instant) { sets.projects.setFlown(1); sets.projects.sinkTurntable(true, true); } else { sets.projects.flyOut(); sets.projects.sinkTurntable(true); }
    }
    if (s === 'products') {
      ui.productsTitle = false; ui.productPanel = { index: -1, playing: true };
      sets.products.unfocus(); sets.products.setHovered(-1);
      sets.products.sink(!!instant);
      cleared.remote = ctx.dropRemote();
    }
    if (s === 'contact') {
      cleared.contact = { ...ui.contact }; ui.contact = { ...ui.contact, title: false, email: false, instant: !!instant };
      tweenContact(-8, instant ? 0 : 0.9);
    }
  }
  function restoreProps() {
    const s = cleared.section;
    if (s === 'about' && cleared.aboutCard) { ui.aboutCard = { shown: true, more: false, instant: false }; ui.caption = true; ui.back = true; }
    if (s === 'projects') { sets.projects.flyIn(); sets.projects.sinkTurntable(false); ui.projectCard = { ...ui.projectCard, shown: true, instant: false }; sets.projects.setAuto(true); }
    if (s === 'products') { sets.products.reveal(); ui.productsTitle = true; if (cleared.remote) ctx.giveRemote(); }
    if (s === 'contact') { tweenContact(0, 0.9); ui.contact = { ...(cleared.contact || ui.contact), instant: false }; }
    Object.keys(cleared).forEach((k) => delete cleared[k]);
  }
  // seluruh set Contact turun ke bawah panggung (posisi grup tidak disentuh modul Contact)
  function tweenContact(y, dur) { contactSink.from = sets.contact.group.position.y; contactSink.to = y; contactSink.t0 = clock; contactSink.dur = Math.max(0.001, dur); }
  function stepContact() {
    const k = smooth01((clock - contactSink.t0) / contactSink.dur);
    if (contactSink.t0 > -9) sets.contact.group.position.y = contactSink.from + (contactSink.to - contactSink.from) * k;
  }

  // ---------- Hover tombol ✦ ANOTHER WORLD ----------
  function setHover(on, kind = 'pointer') {
    if (mode !== 'idle' && mode !== 'hover') return;
    if (on) {
      if (!hover) { hover = { t: 0, kind, stage: -1 }; mode = 'hover'; section = ctx.section(); }
      else hover.kind = kind;
      return;
    }
    if (!hover) return;
    const was = hover.stage;
    hover = null; mode = 'idle';
    setLevel(0, AW_HOVER.leaveDur);
    ui.world.level = 0;
    stopWobble();
    if (was >= 1) {
      if (character.current === 'confused' || character.current === 'scared') character.stop();
      character.setGaze(0, 0);
      whisper(AW_LINES.phew, AW_HOVER.phewDur);
    } else { character.setGaze(0, 0); whisper(null); }
  }
  function stepHover(dt) {
    hover.t += dt;
    const max = hover.kind === 'focus' ? AW_HOVER.focusMax : 1;
    let stage = 0;
    AW_HOVER.steps.forEach((s, i) => { if (hover.t >= s.after && s.L <= max) stage = i; });
    if (stage === hover.stage) return;
    hover.stage = stage;
    const L = AW_HOVER.steps[stage].L;
    setLevel(L, AW_HOVER.tween);
    if (stage === 0) { character.setGaze(0.35, 0.25); }                   // melirik ke tombol
    if (stage === 1) { character.setGaze(0, 0); character.play('confused'); whisper(AW_LINES.huh); }
    if (stage === 2) {
      character.play('scared'); whisper(AW_LINES.notRight);
      if (cat.group.visible && !cat.current) cat.play('hiss');
    }
  }
  // properti panggung bergoyang kecil saat glitch ≥ 0.3
  const wobbleTargets = () => [sets.about.group, sets.projects.group, sets.products.group, sets.contact.group, ctx.stage.group];
  function stepWobble(t) {
    const L = glitch.level, amp = L >= 0.25 ? AW_HOVER.wobble * (L / 0.6) : 0;
    wobbleTargets().forEach((g, i) => { if (g.visible) { g.rotation.z = Math.sin(t * 11 + i * 1.7) * amp; } });
  }
  function stopWobble() { wobbleTargets().forEach((g) => { g.rotation.z = 0; }); }

  // ---------- Lompatan kucing ke pelukan (posisi akhir dihitung dulu dengan fitChest) ----------
  function startCatLeap() {
    ctx.setCatYaw(null);
    const scene = ctx.scene();
    // posisi awal dunia
    scene.attach(cat.group);
    const fromPos = cat.group.getWorldPosition(V()), fromQ = cat.group.getWorldQuaternion(new THREE.Quaternion()), fromS = cat.group.getWorldScale(V()).x;
    // posisi akhir di slot chest: pasang sebentar dengan pose 'carried' & ambil snapshot fit (murah), lalu lepas lagi.
    // Pencarian fit-nya dicicil beberapa frame (catPrep) — dulu dihitung sekaligus dan membekukan layar saat "Ready?".
    cat.setMode('carried', { instant: true }); cat.update(0, clock);
    character.attach(cat.group, 'chest', { noFit: true });
    const job = character.chestFitJob(cat.group);
    const local = { p: null, q: cat.group.quaternion.clone(), s: cat.group.scale.x };
    const parent = cat.group.parent;
    character.detach(cat.group, true);   // lepas status chest (dipasang lagi saat mendarat), kembali ke scene
    cat.group.position.copy(fromPos); cat.group.quaternion.copy(fromQ); cat.group.scale.setScalar(fromS);
    cat.setMode('idle', { instant: true });
    catPrep = { job, fromPos, fromQ, fromS, local, parent };
  }
  function stepCatPrep() {
    if (!catPrep.job.step(AW_PORTAL.fitBudgetMs)) return;
    const C = catPrep; catPrep = null;
    C.local.p = new THREE.Vector3().fromArray(C.job.finish());
    cat.play('leap', { duration: AW_PORTAL.catLeapDur });
    catLeap = { t: 0, fromPos: C.fromPos, fromQ: C.fromQ, fromS: C.fromS, local: C.local, parent: C.parent, dur: ctx.reducedMotion ? 0.01 : AW_PORTAL.catLeapDur };
  }
  const mW = new THREE.Matrix4(), tP = V(), tQ = new THREE.Quaternion(), tS = V();
  function stepCatLeap(dt) {
    const L = catLeap; L.t += dt;
    const u = clamp01(L.t / L.dur), e = easeInOutCubic(u);
    // transform akhir di dunia (slot mengikuti karakter yang masih bergerak)
    L.parent.updateWorldMatrix(true, false);
    mW.compose(L.local.p, L.local.q, tS.setScalar(L.local.s)).premultiply(L.parent.matrixWorld);
    mW.decompose(tP, tQ, tS);
    cat.group.position.lerpVectors(L.fromPos, tP, e);
    cat.group.position.y += Math.sin(u * Math.PI) * AW_PORTAL.catLeapHeight;
    cat.group.quaternion.copy(L.fromQ).slerp(tQ, e);
    cat.group.scale.setScalar(L.fromS + (tS.x - L.fromS) * e);
    if (u >= 1) {
      catLeap = null;
      cat.setMode('carried', { instant: true }); cat.update(0, clock);
      character.attach(cat.group, 'chest', { pos: L.local.p.toArray(), rot: [0, Math.PI / 2, 0], scale: L.local.s, noFit: true });
      cat.group.quaternion.copy(L.local.q);
      character.play('carry');
    }
  }

  // ---------- Terbang (karakter + kucing) ----------
  function startFlight(from, to, o) {
    ctx.freezeYaw(true);
    flight = { t: 0, from: from.clone(), to: to.clone(), dur: o.dur, arc: o.arc, s0: o.s0, s1: o.s1, yaw0: cg.rotation.y, spins: o.spins, yawEnd: o.yawEnd, onCross: o.onCross, crossed: false, crossZ: o.crossZ, onEnd: o.onEnd, scaleEase: o.scaleEase };
  }
  function stepFlight(dt) {
    const F = flight; F.t += dt;
    const u = clamp01(F.t / F.dur), e = easeInOutCubic(u);
    cg.position.lerpVectors(F.from, F.to, e);
    cg.position.y += Math.sin(u * Math.PI) * F.arc;
    const se = F.scaleEase === 'in' ? 1 - Math.pow(1 - u, 2) : easeInOutCubic(u);
    cg.scale.setScalar(F.s0 + (F.s1 - F.s0) * se);
    cg.rotation.y = F.yaw0 + (F.yawEnd - F.yaw0 + Math.PI * 2 * F.spins) * e;
    if (!F.crossed && F.crossZ != null && ((F.to.z < F.from.z && cg.position.z <= F.crossZ) || (F.to.z > F.from.z && cg.position.z >= F.crossZ))) { F.crossed = true; if (F.onCross) F.onCross(); }
    if (u >= 1) { flight = null; cg.rotation.y = F.yawEnd; if (F.onEnd) F.onEnd(); }
  }

  // ---------- Klik: Portal → Masuk → Pindah ----------
  function start() {
    if (mode !== 'idle' && mode !== 'hover') return;
    section = ctx.section();
    hover = null; whisper(null); stopWobble();
    mode = 'portal'; T = 0; fired = {};
    ctx.setTransitioning(true);
    ctx.hideBubble();
    if (ctx.reducedMotion) { mode = 'leave'; T = AW_LEAVE.coverAt; fired = {}; return; }
    setLevel(AW_PORTAL.spike.L, AW_PORTAL.spike.tween);
  }
  function stepPortal() {
    const P = AW_PORTAL;
    once('hold', T >= P.spike.holdAt, () => setLevel(P.spike.holdL, P.spike.holdTween));
    once('clear', T >= P.clearProps, () => {
      if (character.current === 'confused' || character.current === 'scared') character.stop();
      clearProps(false);
    });
    once('walk', T >= P.walk, () => {
      if (section === 'main' || ctx.camIsCloseUp()) ctx.camTo(ctx.FRAMING.stage, 1.4);
      const d = Math.hypot(cg.position.x - P.center.x, cg.position.z - P.center.z);
      if (d > 0.15) {
        const back = cg.position.z > P.center.z + 1;     // dari close-up: berlari menjauhi kamera ke arah TV
        ctx.moveChar(P.center, d > P.runIfFarther ? { action: back ? 'runBack' : 'run', speed: 3.6, faceEnd: Math.PI } : { action: 'walk', speed: 1.5, faceEnd: Math.PI });
      } else ctx.setYaw(Math.PI);
    });
    once('descend', T >= P.descend, () => { portal.descend(); portal.setSwirl(P.swirl[0], P.swirl[1], 0.8); portal.setGlassOpacity(1, 0.01); });
    once('ready', T >= P.ready, () => {
      character.stop(); character.setGaze(0, 0.15); ctx.setYaw(Math.PI);
      ctx.say(AW_LINES.ready, { thenNav: false });
    });
    once('catLeap', T >= P.catLeap, () => { if (!cat.group.visible) { cat.group.visible = true; } startCatLeap(); });
    once('enter', T >= P.enter && !catLeap && !catPrep, () => { mode = 'enter'; T = 0; fired = {}; });
  }
  function stepEnter() {
    const E = AW_ENTER;
    once('crouch', true, () => {
      ctx.hideBubble();
      character.play('crouchJump');
      const off = character.on('takeoff', () => {
        off();
        const to = portal.getScreenCenterWorld(V());
        startFlight(cg.position, to, {
          dur: E.flightDur, arc: E.flightArc, s0: 1, s1: E.scale, spins: E.spins, yawEnd: 0, scaleEase: 'in',
          crossZ: to.z + 0.05,
          onCross: () => { portal.ripple(); portal.setSwirl(E.swirlFast[0], E.swirlFast[1], 0.5); },
          onEnd: () => {
            // di dalam rongga: berdiri di lantai kecil, menghadap kamera; kaca dibuat agak transparan
            const a = portal.getInsideAnchor(V());
            cg.position.copy(a); cg.rotation.y = 0; ctx.setYaw(0);
            portal.setGlassOpacity(E.glass, E.glassDur);
            character.play('carry');
            fired.inside = T;
          }
        });
      });
    });
    once('wave', fired.inside != null && T >= E.wave, () => character.play('wave', { loop: true }));
    once('label', fired.inside != null && T >= E.label, () => { ui.world.label = true; });
    once('bubble', fired.inside != null && T >= E.bubble, () => { ui.world.tvBubble = { id: ++whisperId, text: AW_LINES.seeYou }; setLevel(E.levelTo, E.levelTween); });
    once('leave', fired.inside != null && T >= E.leave, () => { mode = 'leave'; T = 0; fired = {}; });
  }
  function stepLeave() {
    const D = AW_LEAVE;
    once('cam', T >= D.camAt, () => {
      const p = portal.getInteriorPoint(V()), s = portal.getScreenCenterWorld(V());
      // menembus layar: dari depan layar menuju bagian dalam rongga
      ctx.camTo({ position: [p.x, p.y + 0.05, p.z + 0.35], lookAt: [p.x, p.y, p.z - 2] }, D.camDur);
      setLevel(D.camL, D.camDur);
      void s;
    });
    once('cover', T >= D.coverAt, () => {
      ui.world.tvBubble = null; ui.world.label = false;
      ui.world.cover = true; ui.world.cells = 0; ui.world.showLink = false;
      setLevel(ctx.reducedMotion ? 0 : D.coverL, 0.4);
    });
    if (T >= D.cellsFrom) {
      const n = Math.min(D.cells, Math.floor(((T - D.cellsFrom) / (D.cellsTo - D.cellsFrom)) * D.cells) + 1);
      if (n !== ui.world.cells) ui.world.cells = n;
    }
    once('link', T >= D.linkAt, () => { ui.world.showLink = true; });
    once('go', T >= D.go, () => {
      // penanda kepulangan, lalu buka di tab baru; Return diputar saat pengguna kembali ke tab ini
      try { localStorage.setItem(AW_STORAGE_KEY, JSON.stringify({ returnFromAnotherWorld: true, section, at: Date.now() })); } catch { /* storage diblokir */ }
      mode = 'gone';
      ctx.fx('openWorld', { url: ctx.link });
    });
  }

  // ---------- Kembali: Return ----------
  // Dipanggil setelah section yang tersimpan disiapkan (jumpTo) — memasang kondisi "masih di dalam TV" lalu bermain.
  function startReturn(savedSection) {
    section = savedSection || ctx.section();
    flight = null; catLeap = null; catPrep = null; hover = null;
    ctx.setTransitioning(true);
    ctx.hideBubble(true);
    whisper(null); ui.world.tvBubble = null; ui.world.label = false; ui.world.await = false;
    clearProps(true);
    if (ctx.reducedMotion) {
      // tanpa lompatan & glitch: fade-in, karakter & kucing sudah di posisi section (jumpTo)
      cg.scale.setScalar(1); ctx.setYaw(0);
      ui.world.cover = true; ui.world.cells = AW_LEAVE.cells; ui.world.showLink = true;
      mode = 'return'; T = 0; fired = { reduced: true };
      return;
    }
    portal.descend(true); portal.update(0, clock); portal.setSwirl(AW_ENTER.swirlFast[0], AW_ENTER.swirlFast[1], 0.01); portal.setGlassOpacity(AW_ENTER.glass, 0.01);
    // karakter & kucing kecil di dalam rongga, melambai
    character.reset();
    cat.group.visible = true; ctx.setCatYaw(null);
    cat.setMode('carried', { instant: true }); cat.update(0, clock);
    cg.scale.setScalar(1); cg.rotation.y = 0; ctx.setYaw(0);
    ctx.placeChar(AW_PORTAL.center);
    character.attach(cat.group, 'chest');
    const a = portal.getInsideAnchor(V());
    cg.position.copy(a); cg.scale.setScalar(AW_ENTER.scale);
    ctx.freezeYaw(true);
    character.play('wave', { loop: true });
    // kamera di dalam layar, loading masih menutup
    const p = portal.getInteriorPoint(V());
    ctx.camSet({ position: [p.x, p.y + 0.05, p.z + 0.35], lookAt: [p.x, p.y, p.z - 2] });
    ui.world.cover = true; ui.world.cells = AW_LEAVE.cells; ui.world.showLink = true;
    glitch.setLevel(AW_LEAVE.coverL, {}); ui.world.level = AW_LEAVE.coverL;
    mode = 'return'; T = 0; fired = {};
  }
  function stepReturn() {
    const R = AW_RETURN;
    if (fired.reduced) {
      once('fade', true, () => { ui.world.cover = false; });
      once('back', T >= 0.6, () => { character.play('tada'); ctx.say(AW_LINES.back, { thenNav: false }); restoreProps(); });
      once('nav', T >= 3.2, finish);
      return;
    }
    once('coverOut', T >= R.coverOut[0], () => { ui.world.cover = false; });
    once('cam', T >= R.camAt, () => {
      ctx.camTo(section === 'contact' ? ctx.FRAMING.contact : ctx.FRAMING.stage, R.camDur);
      // kamera mundur dari dalam layar: framing kontak/panggung sesuai section
    });
    once('ripple', T >= R.ripple, () => { portal.ripple(); });
    once('jump', T >= R.jumpAt, () => {
      character.play('carry');
      const to = new THREE.Vector3(AW_PORTAL.center.x, ctx.stage.getSurfaceY(AW_PORTAL.center.x, AW_PORTAL.center.z), AW_PORTAL.center.z);
      startFlight(cg.position, to, {
        dur: R.jumpDur, arc: R.jumpArc, s0: AW_ENTER.scale, s1: 1, spins: 1, yawEnd: 0, scaleEase: 'inout',
        onEnd: () => { landSquash = { t: 0 }; ctx.freezeYaw(false); ctx.setYaw(0); portal.setGlassOpacity(1, 0.6); portal.setSwirl(AW_PORTAL.swirl[0], AW_PORTAL.swirl[1], 0.8); }
      });
    });
    once('catOff', T >= R.catOff && !flight, () => {
      character.detach(cat.group, true);
      character.stop();
      const to = { x: AW_PORTAL.center.x + R.catSpot.x, z: R.catSpot.z };
      ctx.catLeapTo({ x: to.x, y: ctx.stage.getSurfaceY(to.x, to.z), z: to.z }, R.catLeapDur, () => { cat.play('dizzyShake'); });
    });
    once('tada', T >= R.tada, () => { character.play('tada'); ctx.say(AW_LINES.back, { thenNav: false }); });
    once('glitch', T >= R.glitchOff, () => { setLevel(0, 0.5); });
    once('ascend', T >= R.ascend, () => portal.ascend());
    once('restore', section === 'main' ? T >= R.restore : fired.home != null, () => restoreProps());
    if (section === 'main') {
      once('home', T >= R.mainRunHome, () => {
        ctx.camTo(ctx.FRAMING.closeUp, 2.2);
        ctx.moveChar(ctx.POS.closeUp, { action: 'run', speed: 3.6, faceEnd: 0 });
        ctx.catWalkOff();
      });
      once('nav', T >= R.nav + 1.6, finish);
    } else {
      once('walkHome', T >= R.sectionHome, () => { ctx.charHome(false, () => { fired.home = T; }); });
      once('catHome', fired.home != null && T >= fired.home + R.catHome, () => ctx.catHome(false));
      once('nav', fired.home != null && T >= Math.max(R.nav, fired.home + R.navAfterHome), finish);
    }
  }
  function finish() {
    mode = 'idle'; flight = null; catLeap = null; catPrep = null; landSquash = null;
    cg.scale.setScalar(1); ctx.freezeYaw(false);
    ui.world.cover = false; ui.world.tvBubble = null; ui.world.label = false; ui.world.level = 0;
    glitch.setLevel(0, { tween: 0.3 });
    ctx.setTransitioning(false);
    ctx.showNav();
  }

  // ---------- Skip ----------
  function skip() {
    if (mode === 'portal' || mode === 'enter' || mode === 'leave') {
      // pergi: langsung ke loading lalu pindah
      catPrep = null;
      ui.world.tvBubble = null; ui.world.label = false;
      ui.world.cover = true; ui.world.cells = AW_LEAVE.cells; ui.world.showLink = true;
      mode = 'leave'; T = AW_LEAVE.go - 0.6; fired = { cam: true, cover: true, link: true };
      setLevel(0, 0.2);
    } else if (mode === 'return') {
      // pulang: langsung ke kondisi mendarat + "Where to next?"
      flight = null; catLeap = null; catPrep = null; landSquash = null;
      if (cat.group.parent !== ctx.scene()) character.detach(cat.group, true);
      ctx.finishCatAt({ x: AW_PORTAL.center.x + AW_RETURN.catSpot.x, z: AW_RETURN.catSpot.z }, section === 'main');
      character.reset(); cg.scale.setScalar(1); ctx.freezeYaw(false);
      if (section === 'main') { ctx.placeChar(ctx.POS.closeUp); ctx.camSet(ctx.FRAMING.closeUp); }
      else { ctx.charHome(true); ctx.catHome(true); ctx.camSet(section === 'contact' ? ctx.FRAMING.contact : ctx.FRAMING.stage); }
      ctx.setYaw(0); cg.rotation.y = 0;
      portal.hide(); restoreProps(); stopWobble();
      if (sets.contact.group.position.y !== 0) { contactSink.t0 = -9; sets.contact.group.position.y = 0; }
      finish();
    }
  }

  function update(dt, t) {
    clock += dt;
    if (ui.world.whisper && ui.world.whisper.until && clock >= ui.world.whisper.until) ui.world.whisper = null;
    stepContact();
    if (mode === 'hover' && hover) { stepHover(dt); stepWobble(t); }
    if (mode === 'portal' || mode === 'enter' || mode === 'leave' || mode === 'return') {
      T += dt;
      if (mode === 'portal') { stepPortal(); stepWobble(t * 0.5); if (T > 1.2) stopWobble(); }
      else if (mode === 'enter') stepEnter();
      else if (mode === 'leave') stepLeave();
      else stepReturn();
    }
    if (catPrep) stepCatPrep();
    if (catLeap) stepCatLeap(dt);
    if (flight) stepFlight(dt);
    if (landSquash) {
      landSquash.t += dt;
      const k = clamp01(landSquash.t / AW_RETURN.squashDur), sq = Math.sin(k * Math.PI) * 0.12;
      cg.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      if (k >= 1) { landSquash = null; cg.scale.setScalar(1); }
    }
  }

  return {
    start, startReturn, setHover, skip, update,
    get active() { return mode !== 'idle' && mode !== 'hover'; },
    get mode() { return mode; },
    get hovering() { return mode === 'hover'; }
  };
}

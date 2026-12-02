// Set Projects — porting dari 3d-asset/projects/projects-3d.html.
// Panggung putar 9 papan proyek, papan angka split-flap, helm proyek, dan tirai beludru pergantian adegan.
// Tidak diporting: renderer/kamera, latar, lantai, panggung batu pratinjau, lampu global.
// Input (drag/scroll/panah/klik) diteruskan dari komponen lewat dragStart/dragMove/dragEnd/next/prev/goTo.
//
// group     : panggung putar + papan angka (disembunyikan saat section lain aktif)
// curtain   : tirai beludru (selalu ada di scene; dipakai untuk semua pergantian adegan)
// lights    : lampu sorot depan (selalu di scene, intensitas diatur lewat setLight)
import * as THREE from 'three';
import { disposeObject } from './dispose.js';

export const PROJECTS_LAYOUT = { ring: 3.05, curtainDur: 1.1, flyDur: 1.2, dropDur: 0.9, autoAfter: 6, autoEvery: 3.5 };

const col = (h) => new THREE.Color(h).convertSRGBToLinear();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const easeOutBack = (p) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * @param {object} options
 *   projects: [{ name, color, thumbnail }], stats: [[digit, label]], reducedMotion
 */
export function createProjectsSet(options = {}) {
  const PROJECTS = options.projects || [];
  const STATS = options.stats || [];
  const reduceMotion = !!options.reducedMotion;
  const N = PROJECTS.length, STEP = Math.PI * 2 / N, RING = PROJECTS_LAYOUT.ring;
  const boardScale = Math.min(1, (2 * RING * Math.sin(Math.PI / N) - 0.08) / 1.85);

  const group = new THREE.Group(); group.name = 'projectsSet';
  const curtainGroup = new THREE.Group(); curtainGroup.name = 'velvetCurtain';
  const lights = new THREE.Group(); lights.name = 'projectsLights';

  // ---------- Material & helper ----------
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
    dark: felt(0x2a221f), darker: felt(0x1c1614), top: felt(0x3a2a20), rim: felt(0xe2702a, { roughness: 0.7 }),
    copper: new THREE.MeshStandardMaterial({ color: col(0xd88a4e), roughness: 0.45, metalness: 0.35 }),
    wood: felt(0xc98552, { roughness: 0.75 }), hat: felt(0xff6a1a, { roughness: 0.55 }),
    velvet: felt(0x4a1d12, { roughness: 1 })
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
  const extrude = (shape, depth, bevel) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 24 }); g.translate(0, 0, -depth / 2); return g; };

  // ---------- Lampu sorot depan ----------
  const frontSpot = new THREE.SpotLight(0xffc890, 0, 16, 0.32, 0.6, 1.2);
  frontSpot.position.set(0, 6.5, 7); frontSpot.target.position.set(0, 1.8, RING);
  lights.add(frontSpot, frontSpot.target);
  const SPOT_MAX = 1.2;

  // ---------- 1. Panggung putar ----------
  const turnRoot = new THREE.Group(); group.add(turnRoot);
  mesh(new THREE.CylinderGeometry(3.55, 3.68, 0.22, 96), M.darker, turnRoot, [0, 0.11, 0]);
  const tt = new THREE.Group(); tt.position.y = 0.22; turnRoot.add(tt);       // bagian yang berputar
  mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.02, 96), M.top, tt, [0, 0.01, 0]);
  mesh(new THREE.TorusGeometry(3.15, 0.018, 6, 120), M.copper, tt, [0, 0.03, 0], [Math.PI / 2, 0, 0], null, true);
  mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.07, 40), M.dark, tt, [0, 0.05, 0]);
  const stud = new THREE.SphereGeometry(0.045, 10, 8);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; mesh(stud, M.copper, tt, [Math.sin(a) * 3.38, 0.04, Math.cos(a) * 3.38], null, null, true); }

  // thumbnail tiruan (diganti gambar asli lewat setThumbnail)
  function mockThumb(p, i) {
    const t = canvasTex(512, 390, (g, w, h) => {
      g.fillStyle = p.color || '#2a221f'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(242,242,242,.14)'; g.fillRect(0, 0, w, 44);
      g.fillStyle = '#ff6a1a'; g.fillRect(34, 84, 110, 18);
      g.fillStyle = 'rgba(242,242,242,.32)'; g.fillRect(34, 120, 290, 34); g.fillRect(34, 166, 200, 34);
      g.fillStyle = 'rgba(242,242,242,.18)'; for (let k = 0; k < 3; k++) g.fillRect(34 + k * 150, 236, 130, 96);
      g.fillStyle = 'rgba(242,242,242,.75)'; g.font = '500 22px "JetBrains Mono", ui-monospace, monospace'; g.fillText(String(i + 1).padStart(2, '0'), 34, 368);
    });
    t.encoding = THREE.sRGBEncoding; return t;
  }
  const standees = [];
  const screenMats = [];
  const boardGeo = extrude(roundRect(1.8, 1.42, 0.12), 0.08, 0.025), screenGeo = new THREE.PlaneGeometry(1.62, 1.24);
  PROJECTS.forEach((p, i) => {
    const a = i * STEP;
    const pivot = new THREE.Group(); pivot.rotation.y = a; tt.add(pivot);
    const g = new THREE.Group(); g.position.z = RING; pivot.add(g);            // menghadap keluar lingkaran
    g.scale.setScalar(boardScale);
    mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.05, 28), M.dark, g, [0, 0.025, 0]);          // kaki tatakan
    mesh(new THREE.CylinderGeometry(0.05, 0.055, 1.3, 10), M.wood, g, [0, 0.67, -0.04]);        // tiang
    const board = new THREE.Group(); board.position.y = 1.95; board.rotation.x = -0.06; g.add(board);
    mesh(boardGeo, M.dark, board);
    const sm = new THREE.MeshStandardMaterial({ map: mockThumb(p, i), roughness: 0.75, emissive: col(0xffffff), emissiveIntensity: 0 });
    sm.emissiveMap = sm.map;
    mesh(screenGeo, sm, board, [0, 0, 0.075], null, null, true);
    screenMats.push(sm);
    standees.push({ g, board, pivot });
  });

  // ---------- 2. Papan angka split-flap ----------
  function glyphTex(ch) {
    const t = canvasTex(160, 200, (g, w, h) => {
      g.fillStyle = '#161210'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h / 2 - 2, w, 4);
      g.fillStyle = '#ff6a1a'; g.font = '700 160px "Outfit", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, w / 2, h / 2 + 8);
    });
    t.encoding = THREE.sRGBEncoding; return t;
  }
  const GLYPH = {}; '0123456789+'.split('').forEach((c) => { GLYPH[c] = glyphTex(c); });
  function labelTex(text) {
    const t = canvasTex(1024, 80, (g, w, h) => { g.fillStyle = '#c8b7a6'; g.font = '400 34px "JetBrains Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text.split('').join(String.fromCharCode(8202)), w / 2, h / 2); });
    t.encoding = THREE.sRGBEncoding; return t;
  }
  const flapRoot = new THREE.Group(); group.add(flapRoot);
  const flaps = [];
  const tileGeo = new THREE.PlaneGeometry(0.62, 0.78);
  STATS.forEach((s, i) => {
    const b = new THREE.Group(); b.position.set(-2.9 + i * 2.9, 4.45, -1.6); flapRoot.add(b);
    mesh(extrude(roundRect(2.5, 1.5, 0.16), 0.1, 0.03), M.dark, b);
    [-0.95, 0.95].forEach((x) => mesh(new THREE.CylinderGeometry(0.018, 0.018, 4, 6), M.copper, b, [x, 2.75, 0], null, null, true));
    const tiles = [];
    [-0.36, 0.36].forEach((x, k) => {
      const tg = new THREE.Group(); tg.position.set(x, 0.16, 0.12); b.add(tg);
      const mat = new THREE.MeshStandardMaterial({ map: k ? GLYPH['+'] : GLYPH['0'], roughness: 0.6 });
      mesh(tileGeo, mat, tg, null, null, null, true);
      tiles.push({ tg, mat });
    });
    const lab = new THREE.MeshBasicMaterial({ map: labelTex(s[1]), transparent: true });
    mesh(new THREE.PlaneGeometry(2.3, 0.18), lab, b, [0, -0.52, 0.12], null, null, true);
    flaps.push({ b, digit: tiles[0], home: b.position.clone(), value: s[0] });
  });

  // ---------- 3. Helm proyek (dipasang ke kepala karakter) ----------
  function makeHardHat() {
    const h = new THREE.Group(); h.name = 'hardHat';
    mesh(new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.hat, h, [0, 0, 0], null, [1, 0.82, 1.05]);
    mesh(new THREE.CylinderGeometry(0.62, 0.64, 0.05, 40), M.hat, h, [0, 0.02, 0.08], null, [1, 1, 1.12]);
    mesh(new THREE.BoxGeometry(0.1, 0.06, 0.9), M.copper, h, [0, 0.4, 0]);
    return h;
  }

  // ---------- 4. Tirai beludru utama (pergantian adegan) ----------
  function velvetPanel(side) {
    const W = 7.6, H = 9.2, s = new THREE.Shape(), K = Math.PI * 2 / 0.75;
    const wv = (x) => 0.2 * Math.sin(x * K) + 0.07 * Math.sin(x * K * 0.41 + side);
    s.moveTo(0, wv(0)); for (let i = 1; i <= 90; i++) { const x = i / 90 * W; s.lineTo(x, wv(x)); }
    for (let i = 90; i >= 0; i--) { const x = i / 90 * W; s.lineTo(x, wv(x) + 0.12); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, steps: 1 }); geo.rotateX(-Math.PI / 2); geo.computeVertexNormals();
    const g = new THREE.Group(); mesh(geo, M.velvet, g, [0, 0, 0]);
    mesh(new THREE.BoxGeometry(0.16, H, 0.3), M.rim, g, [W - 0.05, H / 2, 0]);
    mesh(new THREE.BoxGeometry(W, 0.24, 0.32), M.rim, g, [W / 2, 0.12, 0]);
    if (side > 0) { g.scale.x = -1; }
    g.position.set(side > 0 ? 15.5 : -15.5, -0.34, 3.6);
    return { g, closedX: side > 0 ? 7.6 : -7.6, openX: side > 0 ? 15.5 : -15.5, side };
  }
  const velvet = [velvetPanel(-1), velvetPanel(1)];
  velvet.forEach((v) => { curtainGroup.add(v.g); });

  // ---------- State & animasi ----------
  let now = 0;
  let rot = 0, vel = 0, target = 0, dragging = false, lastInput = 0, auto = !!options.auto, hovering = false;
  let spinAnim = null, flapAnim = null, curtainAnim = null, flyAnim = { from: 0, to: 0, t0: -9, dur: 1 }, flyState = 0, dropT0 = -9;
  let curtainV = 0, curtainClosed = false, sinkAnim = { from: 0, to: 0, t0: -9 }, sinkState = 0;
  const listeners = {};
  function emit(name, detail) { (listeners[name] || []).slice().forEach((f) => f(detail)); }
  function on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); return () => { const l = listeners[name]; const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }
  function frontIndex(r) { return ((Math.round(-r / STEP) % N) + N) % N; }
  function goTo(i) { const cur = frontIndex(target); let d = ((i - cur) % N + N) % N; if (d > N / 2) d -= N; target -= d * STEP; lastInput = now; }
  const next = () => goTo((frontIndex(target) + 1) % N), prev = () => goTo((frontIndex(target) + N - 1) % N);
  function spin(turns) { const from = rot, extra = (turns == null ? 1 : turns) * Math.PI * 2 + STEP; spinAnim = { t0: now, from, to: target - extra, dur: 1.75 }; target -= extra; lastInput = now; }
  function flapTo(values, stagger) { flapAnim = { t0: now, values: values || flaps.map((f) => f.value), stagger: stagger == null ? 0.35 : stagger }; }
  function dropFlaps() { dropT0 = now; flapAnim = { t0: now + 0.9, values: flaps.map((f) => f.value), stagger: 0.35 }; flaps.forEach((f) => { f.digit.mat.map = GLYPH['0']; }); }
  // papan angka langsung di atas (sebelum dropFlaps) / langsung di tempat dengan angka final
  function raiseFlaps() { dropT0 = 1e9; flapAnim = null; }
  function settleFlaps() { dropT0 = -9; flapAnim = null; flaps.forEach((f) => { f.digit.mat.map = GLYPH[String(f.value)]; f.digit.tg.rotation.x = 0; }); }
  function curtain(close, instant) {
    curtainClosed = !!close;
    if (instant) { curtainAnim = null; curtainV = close ? 1 : 0; return; }
    curtainAnim = { t0: now, from: curtainV, to: close ? 1 : 0, dur: reduceMotion ? 0.01 : PROJECTS_LAYOUT.curtainDur };
  }
  function flyOut() { flyAnim = { from: flyState, to: 1, t0: now, dur: PROJECTS_LAYOUT.flyDur }; }
  function flyIn() { flyAnim = { from: flyState, to: 0, t0: now, dur: PROJECTS_LAYOUT.flyDur, back: true }; }
  function setFlown(v) { flyState = v; flyAnim = { from: v, to: v, t0: -9, dur: 1 }; }
  // panggung putar turun ke bawah lantai (dipakai saat Products: dinding TV berdiri di panggung batu)
  function sinkTurntable(down, instant) { sinkAnim = { from: sinkState, to: down ? 1 : 0, t0: instant ? -99 : now }; if (instant) sinkState = down ? 1 : 0; }
  function setThumbnail(i, url) {
    new THREE.TextureLoader().load(url, (t) => {
      t.encoding = THREE.sRGBEncoding;
      const a = t.image.width / t.image.height, box = 1.62 / 1.24;
      if (a > box) { t.repeat.set(box / a, 1); t.offset.set((1 - box / a) / 2, 0); } else { t.repeat.set(1, a / box); t.offset.set(0, (1 - a / box) / 2); }
      const old = screenMats[i].map;
      screenMats[i].map = t; screenMats[i].emissiveMap = t; screenMats[i].needsUpdate = true;
      if (old && old !== t) old.dispose();
    }, undefined, () => console.warn('[projects] thumbnail tidak ditemukan:', url));
  }
  PROJECTS.forEach((p, i) => { if (p.thumbnail) setThumbnail(i, p.thumbnail); });

  // ---------- Input ----------
  let lastX = 0, lastT = 0, moved = 0;
  function dragStart(x) { dragging = true; lastX = x; lastT = performance.now(); moved = 0; vel = 0; spinAnim = null; }
  function dragMove(x) {
    if (!dragging) return;
    const dx = x - lastX, t = performance.now();
    rot += dx * 0.006; moved += Math.abs(dx); vel = dx * 0.006 / Math.max(1, t - lastT) * 16;
    lastX = x; lastT = t; lastInput = now;
  }
  // return true bila ini klik (bukan drag)
  function dragEnd() {
    if (!dragging) return false;
    dragging = false;
    if (moved < 6) return true;
    target = -Math.round(-(rot + vel * 12) / STEP) * STEP;     // lanjutkan sesuai lemparan lalu kunci ke proyek terdekat
    return false;
  }
  // klik papan: index papan dari objek hasil raycast
  function boardIndexOf(obj) { let o = obj; while (o) { const i = standees.findIndex((s) => s.board === o); if (i >= 0) return i; o = o.parent; } return -1; }

  // ---------- Update ----------
  let lastFront = -1, autoNext = 0, light = 0, autoStep = false;
  function update(dt, t) {
    now += dt;
    const nt = now;
    if (spinAnim) {
      const p = Math.min(1, (nt - spinAnim.t0) / spinAnim.dur);
      rot = spinAnim.from + (spinAnim.to - spinAnim.from) * (1 - Math.pow(1 - p, 4));
      if (p >= 1) { spinAnim = null; emit('spinDone', {}); }
    } else if (!dragging) {
      rot += vel; vel *= Math.pow(0.04, dt);
      rot += (target - rot) * (1 - Math.exp(-dt * (reduceMotion ? 30 : 6)));
    }
    // putar otomatis pelan saat pengunjung diam (berhenti saat di-hover)
    if (auto && !hovering && !dragging && !spinAnim && nt - lastInput > PROJECTS_LAYOUT.autoAfter && nt > autoNext) { next(); autoStep = true; autoNext = nt + PROJECTS_LAYOUT.autoEvery; lastInput = nt - PROJECTS_LAYOUT.autoAfter; }
    tt.rotation.y = rot;
    const front = frontIndex(dragging ? rot : target);
    if (front !== lastFront) { lastFront = front; emit('change', { index: front, project: PROJECTS[front], auto: autoStep }); autoStep = false; }
    // papan terdepan sedikit terangkat & menyala lembut
    standees.forEach((s, i) => {
      const w = Math.abs(wrap(rot + i * STEP)), f = Math.max(0, 1 - w / 0.35);
      s.g.position.y = f * 0.12 + Math.sin(t * 1.4 + i) * 0.01;
      screenMats[i].emissiveIntensity = 0.12 * f;
    });
    // terbang ke atas / turun (papan proyek & papan angka)
    const fp = Math.min(1, (nt - flyAnim.t0) / flyAnim.dur);
    flyState = flyAnim.from + (flyAnim.to - flyAnim.from) * (flyAnim.back ? easeOutBack(fp) : fp * fp);
    standees.forEach((s, i) => { const d = Math.max(0, Math.min(1, flyState * 1.3 - (i % 4) * 0.08)); s.g.position.y += d * 9; s.g.visible = d < 1; });
    const lt = nt - dropT0;
    const drop = lt < 0 ? 7 : 7 * (1 - easeOutBack(Math.min(1, lt / PROJECTS_LAYOUT.dropDur)));
    flaps.forEach((f, i) => { f.b.position.y = f.home.y + flyState * 7 + (lt < PROJECTS_LAYOUT.dropDur ? drop : 0) + Math.sin(t * 1.1 + i) * 0.02; f.b.rotation.z = Math.sin(t * 0.9 + i) * 0.01; });
    // angka berputar lalu berhenti
    if (flapAnim) {
      let done = true;
      flaps.forEach((f, i) => {
        const at = nt - flapAnim.t0 - i * flapAnim.stagger;
        if (at < 0) { done = false; return; }
        if (at < 0.9) { done = false; const k = Math.floor(at * 9); f.digit.mat.map = GLYPH[String((k + i * 3 + 1) % 10)]; f.digit.tg.rotation.x = -Math.sin(((at * 9) % 1) * Math.PI) * 0.9; }
        else { f.digit.mat.map = GLYPH[String(flapAnim.values[i])]; f.digit.tg.rotation.x = 0; }
      });
      if (done) { flapAnim = null; emit('flapsDone', {}); }
    }
    // panggung putar turun/naik
    const sp = Math.min(1, (nt - sinkAnim.t0) / 0.8);
    sinkState = sinkAnim.from + (sinkAnim.to - sinkAnim.from) * smooth(0, 1, sp);
    turnRoot.position.y = -0.5 * sinkState;
    turnRoot.visible = sinkState < 0.999;
    // tirai
    if (curtainAnim) {
      const p = Math.min(1, (nt - curtainAnim.t0) / curtainAnim.dur);
      curtainV = curtainAnim.from + (curtainAnim.to - curtainAnim.from) * smooth(0, 1, p);
      if (p >= 1) { const closed = !!curtainAnim.to; curtainAnim = null; emit(closed ? 'curtainClosed' : 'curtainOpened', {}); }
    }
    velvet.forEach((c) => { c.g.position.x = c.openX + (c.closedX - c.openX) * curtainV; });
    curtainGroup.visible = curtainV > 0.001;
    frontSpot.intensity = SPOT_MAX * light * (group.visible ? 1 : 0);
  }

  const v = new THREE.Vector3();
  return {
    group, curtain: curtainGroup, lights,
    turntable: tt, step: STEP, ring: RING, count: N,
    boards: standees.map((s) => s.board),
    goTo, next, prev, spin, flapTo, dropFlaps, raiseFlaps, settleFlaps, flyOut, flyIn, setFlown, sinkTurntable,
    curtainClose: (instant) => curtain(true, instant), curtainOpen: (instant) => curtain(false, instant),
    get curtainClosed() { return curtainClosed && !curtainAnim; },
    get curtainMoving() { return !!curtainAnim; },
    setThumbnail, makeHardHat, boardIndexOf,
    dragStart, dragMove, dragEnd,
    get dragging() { return dragging; },
    current: () => frontIndex(target),
    setAuto: (val) => { auto = !!val; lastInput = now; },
    setHovering: (val) => { hovering = !!val; if (val) lastInput = now; },
    setLight: (k) => { light = k; },
    // posisi dunia papan proyek ke-i (untuk arah pandang karakter)
    boardWorldPosition(i, target2 = new THREE.Vector3()) { standees[i].board.updateWorldMatrix(true, false); return standees[i].board.getWorldPosition(target2); },
    frontWorldPosition(target2 = v) { return this.boardWorldPosition(frontIndex(target), target2); },
    on, update,
    dispose() { disposeObject(group, curtainGroup, lights); Object.values(GLYPH).forEach((g) => g.dispose()); }
  };
}

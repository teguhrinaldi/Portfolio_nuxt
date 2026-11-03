// Set panggung malam untuk About — porting dari 3d-asset/about/set-about-3d.html.
// Yang diporting: tirai + valance, untaian bohlam, billboard foto bertongkat, lampu sorot + berkas cahaya,
// bintang bertongkat. Yang TIDAK diporting: panggung batu pratinjau, latar & lantai (dipakai dari createStage),
// lampu global (cahaya malam diatur director.js dengan men-tween lampu panggung opening).
// Tidak ada teks 3D: semua teks About dibuat sebagai HTML (posisinya dari anchors()).
//
// Animasi dibagi dua bagian: 'frame' (tirai, valance, bohlam) dan 'content' (bohlam menyala, billboard,
// lampu sorot, bintang). hidePart() memutar bagian itu mundur.
import * as THREE from 'three';
import { disposeObject } from './dispose.js';

// Billboard menyesuaikan proporsi foto: foto selalu tampil utuh, tidak terpotong.
export const BILLBOARD = {
  maxHeight: 3.1,   // batas tinggi bingkai (unit scene)
  maxWidth: 5.6,    // batas lebar bingkai (untuk foto landscape)
  border: 0.16,     // tebal tepi bingkai di sekeliling foto
  x: -3.2, bottom: 1.9, z: -1.9   // dasar bingkai tetap; bingkai tumbuh ke atas (kiri panggung)
};
// Waktu billboard dianggap "sudah mendarat" (detik sejak content mulai) → event billboardSiap
const BILLBOARD_READY_AT = 1.6;
// Titik acuan untuk teks/bubble HTML di atas canvas
const ANCHOR_POINTS = {
  card: [-1.35, 4.0, -1.0]     // pojok kiri-atas kartu About (HTML) — di kanan billboard, tidak menutupi tangan yang menunjuk
};

const col = (h) => new THREE.Color(h).convertSRGBToLinear();
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOutBack = (p) => { const c1 = 1.3, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);

/**
 * @param {object} [options]
 *   photo: URL foto billboard (folder public/)
 *   reducedMotion: tanpa animasi (langsung tampil/hilang)
 */
export function createAboutSet(options = {}) {
  const reducedMotion = !!options.reducedMotion;
  const root = new THREE.Group(); root.name = 'aboutSet';

  // ---------- Tekstur & material ----------
  function canvasTex(size, draw, rep) {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); return t;
  }
  const fiber = canvasTex(256, (g, s) => {
    const img = g.createImageData(s, s);
    for (let i = 0; i < img.data.length; i += 4) { const v = 110 + Math.random() * 40; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0);
  }, 2);
  const felt = (hex, o) => new THREE.MeshStandardMaterial(Object.assign({ color: col(hex), roughness: 0.95, bumpMap: fiber, bumpScale: 0.012 }, o || {}));
  const M = {
    curtain: felt(0x2b211d), rim: felt(0xe2702a, { roughness: 0.7 }),
    copper: new THREE.MeshStandardMaterial({ color: col(0xd88a4e), roughness: 0.45, metalness: 0.35 }),
    wood: felt(0xc98552, { roughness: 0.75 }), frame: felt(0x2e2522), lamp: felt(0x2a2320), star: felt(0xd08a52, { roughness: 0.6 })
  };

  function mesh(geo, mat, parent, pos, rot, scl, noShadow) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); if (scl) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = !noShadow; m.receiveShadow = true; parent.add(m); return m;
  }
  const extrude = (shape, depth, bevel, seg) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: seg || 32 });
    g.translate(0, 0, -depth / 2); return g;
  };
  function roundRect(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  }
  function spiralGeo(R, tube) {
    const pts = [];
    for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 3.2, r = R * (0.12 + 0.88 * t); pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, tube, 8, false);
  }
  const glowTex = canvasTex(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,140,50,0.95)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }, 1);
  function glowSprite(size, opacity) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(size, size, 1); return sp;
  }

  // ---------- Item beranimasi ----------
  const items = [];
  function reg(obj, part, delay, dur, from, opts) {
    opts = opts || {};
    obj.userData.home = obj.position.clone();
    items.push({ obj, part, delay, dur, from: new THREE.Vector3(from[0], from[1], from[2]), back: opts.back !== false });
    obj.visible = false;
    root.add(obj); return obj;
  }

  // 1. Tirai kiri-kanan (felt bergelombang, diikat pita oranye)
  function curtainPanel(side) {
    const g = new THREE.Group();
    const W = 2.6, H = 7.2, s = new THREE.Shape();
    const N = 60, A = 0.18, k = Math.PI * 2 / 0.65;
    s.moveTo(0, 0);
    for (let i = 0; i <= N; i++) { const x = (i / N) * W; s.lineTo(x, A * Math.sin(x * k)); }
    for (let i = N; i >= 0; i--) { const x = (i / N) * W; s.lineTo(x, A * Math.sin(x * k) + 0.14); }
    const geo = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false, steps: 40 });
    geo.rotateX(-Math.PI / 2);                       // tinggi ke atas (sumbu y)
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), h = y / H;
      const tie = 1 - 0.42 * Math.exp(-(((h - 0.34) / 0.14) ** 2));
      p.setX(i, x * tie * (1 + 0.12 * Math.max(0, 0.3 - h)));
    }
    geo.computeVertexNormals();
    mesh(geo, M.curtain, g);
    const tieY = H * 0.34 - 0.4;
    mesh(new THREE.TorusGeometry(0.42, 0.07, 10, 32), M.rim, g, [W * 0.58 * 0.6, tieY, 0.05], [Math.PI / 2, 0, 0], [1.4, 1, 0.5]);
    mesh(spiralGeo(0.2, 0.025), M.copper, g, [W * 0.58 * 0.6 + 0.35, tieY, 0.32]);
    g.position.set(-7.4, -0.4, 1.7);
    if (side > 0) { g.scale.x = -1; g.position.x = 7.4; }
    return g;
  }
  const curtains = new THREE.Group(); curtains.add(curtainPanel(-1)); curtains.add(curtainPanel(1));
  // valance atas dengan lengkungan bulat berpinggiran oranye (gema awan di opening)
  mesh(new THREE.BoxGeometry(16, 0.7, 0.3), M.curtain, curtains, [0, 5.95, 1.9]);
  const scallopRim = new THREE.CylinderGeometry(0.44, 0.44, 0.08, 40), scallop = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 40);
  for (let x = -7.6; x <= 7.6; x += 0.8) {
    mesh(scallopRim, M.rim, curtains, [x, 5.5, 1.84], [Math.PI / 2, 0, 0]);
    mesh(scallop, M.curtain, curtains, [x, 5.56, 1.92], [Math.PI / 2, 0, 0]);
  }
  curtains.traverse((o) => { o.castShadow = false; });   // tirai & valance tidak membayangi billboard
  reg(curtains, 'frame', 0.0, 1.1, [0, 8, 0]);

  // 2. Untaian bohlam
  const garland = new THREE.Group();
  const wire = new THREE.CatmullRomCurve3([new THREE.Vector3(-5.2, 5.1, 1.6), new THREE.Vector3(-2.6, 4.72, 1.6), new THREE.Vector3(0, 4.6, 1.6), new THREE.Vector3(2.6, 4.72, 1.6), new THREE.Vector3(5.2, 5.1, 1.6)]);
  mesh(new THREE.TubeGeometry(wire, 120, 0.018, 6, false), M.copper, garland, null, null, null, true);
  const bulbs = [];
  const socketGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.09, 12), bulbGeo = new THREE.SphereGeometry(0.1, 16, 12);
  for (let i = 0; i < 13; i++) {
    const p = wire.getPointAt((i + 0.5) / 13);
    const b = new THREE.Group(); b.position.copy(p); garland.add(b);
    mesh(socketGeo, M.copper, b, [0, -0.06, 0], null, null, true);
    const mat = new THREE.MeshStandardMaterial({ color: col(0x7a3a1a), emissive: col(0xff7a2a), emissiveIntensity: 0, roughness: 0.3 });
    mesh(bulbGeo, mat, b, [0, -0.17, 0], null, [1, 1.15, 1], true);
    const gl = glowSprite(0.9, 0); gl.position.set(0, -0.17, 0.05); b.add(gl);
    bulbs.push({ mat, gl });
  }
  garland.traverse((o) => { o.castShadow = false; });
  reg(garland, 'frame', 0.35, 1.0, [0, 3, 0]);

  // 3. Billboard foto bertongkat — ukurannya mengikuti proporsi foto
  const B = BILLBOARD;
  const board = new THREE.Group(); board.position.set(B.x, B.bottom, B.z);
  const boardParts = new THREE.Group(); board.add(boardParts);
  const photoMat = new THREE.MeshStandardMaterial({ color: col(0x1a1412), roughness: 0.8, transparent: true, alphaTest: 0.02 });
  const boardCenter = new THREE.Vector3(B.x, B.bottom + B.maxHeight / 2, B.z);
  const boardTop = new THREE.Vector3(B.x, B.bottom + B.maxHeight, B.z);
  const boardCaption = new THREE.Vector3();
  let boardSize = { w: B.maxHeight, h: B.maxHeight };
  function buildBoard(aspect) {
    boardParts.children.slice().forEach((m) => { boardParts.remove(m); if (m.geometry) m.geometry.dispose(); });
    const pad = B.border;
    let ph = B.maxHeight - pad * 2, pw = ph * aspect;
    if (pw > B.maxWidth - pad * 2) { pw = B.maxWidth - pad * 2; ph = pw / aspect; }
    const fw = pw + pad * 2, fh = ph + pad * 2;
    mesh(extrude(roundRect(fw, fh, Math.min(0.25, fw * 0.08)), 0.14, 0.04), M.frame, boardParts, [0, fh / 2, 0]);
    mesh(new THREE.PlaneGeometry(fw - pad * 0.8, fh - pad * 0.8), M.lamp, boardParts, [0, fh / 2, 0.115], null, null, true);   // panel gelap di belakang foto
    const photo = mesh(new THREE.PlaneGeometry(pw, ph), photoMat, boardParts, [0, fh / 2, 0.13], null, null, true);
    photo.renderOrder = 1;
    const stickLen = B.bottom + 0.34, sx = Math.min(fw * 0.3, 1.45);
    [-sx, sx].forEach((x) => mesh(new THREE.CylinderGeometry(0.06, 0.06, stickLen, 10), M.wood, boardParts, [x, -stickLen / 2 + 0.1, -0.1]));
    boardCenter.set(B.x, B.bottom + fh / 2, B.z);
    boardTop.set(B.x, B.bottom + fh, B.z);
    boardCaption.set(B.x - fw / 2 + pad, B.bottom + pad, B.z + 0.2);   // pojok kiri-bawah (caption kecil)
    boardSize = { w: fw, h: fh };
  }
  buildBoard(1);   // ukuran sementara sampai foto selesai dimuat
  let photoTex = null;
  const ready = new Promise((resolve) => {
    if (!options.photo) { resolve(false); return; }
    new THREE.TextureLoader().load(options.photo, (img) => {
      // foto halaman About ditampilkan hitam-putih
      let tex = img;
      if (options.grayscale) {
        const im = img.image, c = document.createElement('canvas');
        c.width = im.width; c.height = im.height;
        const g = c.getContext('2d'); g.filter = 'grayscale(1)'; g.drawImage(im, 0, 0);
        tex = new THREE.CanvasTexture(c); img.dispose();
      }
      tex.encoding = THREE.sRGBEncoding;
      photoTex = tex;
      photoMat.map = tex; photoMat.color.set(0xffffff); photoMat.needsUpdate = true;
      buildBoard((tex.image.width || 1) / (tex.image.height || 1));
      resolve(true);
    }, undefined, () => { console.warn('[aboutSet] Foto billboard tidak ditemukan:', options.photo); resolve(false); });
  });
  reg(board, 'content', 0.6, 1.0, [0, -7, 0]);

  // 4. Lampu sorot bertongkat + berkas cahaya
  const lampTarget = new THREE.Vector3(B.x, B.bottom + B.maxHeight * 0.45, B.z);
  const beams = [];
  function lamp(x) {
    const g = new THREE.Group(); g.position.set(x, 0, 0.9);
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 10), M.wood, g, [0, 0.85, 0]);
    const head = new THREE.Group(); head.position.set(0, 1.8, 0); g.add(head);
    const hc = new THREE.CylinderGeometry(0.26, 0.2, 0.5, 24); hc.rotateX(Math.PI / 2);
    mesh(hc, M.lamp, head);
    mesh(new THREE.TorusGeometry(0.25, 0.04, 8, 28), M.rim, head, [0, 0, 0.25]);
    mesh(new THREE.CircleGeometry(0.22, 24), new THREE.MeshBasicMaterial({ color: col(0xffd2a0) }), head, [0, 0, 0.26], null, null, true);
    const L = 6.2, cone = new THREE.ConeGeometry(1.15, L, 32, 1, true); cone.translate(0, -L / 2, 0); cone.rotateX(-Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({ color: col(0xff8a3a), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide });
    const beam = new THREE.Mesh(cone, beamMat); beam.position.z = 0.25; head.add(beam);
    // Spot ditaruh di root (selalu terlihat), bukan di kepala lampu yang awalnya tersembunyi: jumlah lampu
    // di scene tidak berubah saat lampu naik, jadi shader tidak dikompilasi ulang di tengah animasi.
    const spot = new THREE.SpotLight(0xffb070, 0, 14, 0.36, 0.6, 1.2); root.add(spot);
    const tgt = new THREE.Object3D(); root.add(tgt); tgt.position.copy(lampTarget); spot.target = tgt;
    g.updateMatrixWorld(true);
    head.lookAt(lampTarget);
    beams.push({ beamMat, spot, head, base: head.quaternion.clone() });
    return g;
  }
  // (acuan terbaru tidak memasang lampu sorot; fungsi lamp() disimpan bila ingin dipakai lagi)

  // 5. Bintang kertas bertongkat
  function starShape(r) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    s.closePath(); return s;
  }
  const stars = [];
  function star(x, y, z, r) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    mesh(extrude(starShape(r), 0.1, 0.02), M.star, g);
    mesh(extrude(starShape(r + 0.06), 0.06, 0.015), M.rim, g, [0, -0.04, -0.07]);
    mesh(new THREE.CylinderGeometry(0.04, 0.04, y + 0.4, 8), M.wood, g, [0, -(y + 0.4) / 2 - r * 0.4, -0.04]);
    stars.push(g); return g;
  }
  // (acuan: x 5.1, y 4.25 — digeser agar tidak tepat di belakang kepala karakter di kanan panggung)
  reg(star(5.6, 4.6, -2.2, 0.48), 'content', 2.45, 0.7, [0, -6, 0]);

  // ---------- Timeline per bagian ----------
  // c(p) = waktu efektif bagian p: maju saat playPart, mundur saat hidePart. null = tersembunyi.
  const partEnd = (p) => Math.max(...items.filter((i) => i.part === p).map((i) => i.delay + i.dur), 0);
  const END = { frame: partEnd('frame'), content: partEnd('content') };
  const parts = { frame: null, content: null };   // { dir: 1 | -1, t0, speed }
  let now = 0;
  const listeners = {};
  const fired = {};
  function emit(name) { (listeners[name] || []).slice().forEach((cb) => cb()); }
  function on(name, cb) { (listeners[name] || (listeners[name] = [])).push(cb); return () => { const l = listeners[name]; const i = l.indexOf(cb); if (i >= 0) l.splice(i, 1); }; }

  function eff(p) {
    const s = parts[p];
    if (!s) return -1;
    return s.dir > 0 ? (now - s.t0) * s.speed : END[p] - (now - s.t0) * s.speed;
  }
  function playPart(p, opts = {}) {
    parts[p] = { dir: 1, t0: now, speed: opts.speed || 1 };
    if (reducedMotion) parts[p].t0 = now - 999;
    fired[p] = false; if (p === 'content') fired.board = false;
  }
  // Animasi kebalikan: item terakhir turun/naik lebih dulu. speed > 1 = lebih cepat dari animasi masuk.
  function hidePart(p, opts = {}) {
    const c = Math.min(eff(p), END[p]);
    if (c < 0) return;
    const speed = opts.speed || 1;
    // lanjutkan dari titik sekarang (bisa dipanggil di tengah animasi masuk)
    parts[p] = { dir: -1, t0: now - (END[p] - Math.max(0, c)) / speed, speed };
    if (reducedMotion) parts[p].t0 = now - 999;
    fired['hidden-' + p] = false;
  }
  function showAll() { parts.frame = { dir: 1, t0: now - 999, speed: 1 }; parts.content = { dir: 1, t0: now - 999, speed: 1 }; fired.frame = fired.content = fired.board = true; }
  function hideAll() { parts.frame = null; parts.content = null; }

  // Titik acuan untuk teks/bubble HTML (koordinat piksel relatif canvas)
  const anchorV = new THREE.Vector3();
  const ANCHORS = {
    billboard: boardCenter,
    billboardTop: boardTop,
    caption: boardCaption,
    card: new THREE.Vector3(...ANCHOR_POINTS.card)
  };
  function anchors(camera, width, height) {
    const out = {};
    for (const k in ANCHORS) {
      anchorV.copy(ANCHORS[k]).project(camera);
      out[k] = { x: (anchorV.x * 0.5 + 0.5) * width, y: (-anchorV.y * 0.5 + 0.5) * height };
    }
    return out;
  }

  const sway = new THREE.Quaternion(), swayE = new THREE.Euler();
  function update(dt, t) {
    now += dt;
    items.forEach((it) => {
      const p = clamp01((eff(it.part) - it.delay) / it.dur), o = it.obj;
      o.visible = p > 0;
      const e = reducedMotion ? (p > 0 ? 1 : 0) : (it.back ? easeOutBack(p) : easeOutCubic(p));
      o.position.copy(o.userData.home).addScaledVector(it.from, 1 - e);
    });
    const c = eff('content');
    // bohlam menyala satu per satu, lalu berkedip lembut
    bulbs.forEach((b, i) => { const p = clamp01((c - 0.4 - i * 0.08) / 0.2); const tw = 0.85 + 0.15 * Math.sin(t * 2 + i); b.mat.emissiveIntensity = 2.2 * p * tw; b.gl.material.opacity = 0.55 * p * tw; });
    // berkas lampu sorot
    const bp = clamp01((c - 2.0) / 0.6);
    beams.forEach((b, i) => {
      b.beamMat.opacity = 0.022 * bp; b.spot.intensity = 0.9 * bp;
      sway.setFromEuler(swayE.set(0, Math.sin(t * 0.8 + i * 1.8) * 0.035 * bp, 0));
      b.head.quaternion.copy(b.base).multiply(sway);
      b.head.updateWorldMatrix(true, false);
      b.spot.position.set(0, 0, 0.3).applyMatrix4(b.head.matrixWorld);   // root set berada di titik asal dunia
    });
    stars.forEach((s, i) => { if (s.visible) s.rotation.z = Math.sin(t * 1.2 + i) * 0.05; });

    if (parts.content && parts.content.dir > 0 && !fired.board && c >= BILLBOARD_READY_AT) { fired.board = true; emit('billboardSiap'); }
    ['frame', 'content'].forEach((p) => {
      const s = parts[p];
      if (!s) return;
      if (s.dir > 0 && !fired[p] && eff(p) >= END[p]) { fired[p] = true; emit(p === 'frame' ? 'frameSelesai' : 'contentSelesai'); }
      if (s.dir < 0 && !fired['hidden-' + p] && eff(p) <= 0) { fired['hidden-' + p] = true; parts[p] = null; emit(p === 'frame' ? 'frameHilang' : 'contentHilang'); }
    });
  }

  update(0, 0);

  return {
    group: root,
    ready,
    durations: { ...END },
    get boardSize() { return boardSize; },
    get photoTexture() { return photoTex; },
    playPart, hidePart, showAll, hideAll, anchors, update, on,
    // dipanggil sekali untuk pre-compile shader: tampilkan semua item tanpa mengubah state animasi
    forEachObject(fn) { items.forEach((it) => fn(it.obj)); },
    get visibleNow() { return parts.frame != null || parts.content != null; },
    dispose() { disposeObject(root); }
  };
}

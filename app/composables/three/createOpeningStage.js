// Panggung/latar 3D paper-craft — porting dari 3d-asset/panggung-3d.html.
// Semua elemen dibangun ke dalam satu THREE.Group. Animasi masuk (easeOutBack, dari pinggir/bawah,
// gerakan idle halus) dipertahankan, tapi dikelompokkan per "reveal group" agar urutannya bisa diatur
// lewat array konfigurasi (lihat REVEAL_SEQUENCE di openingTimeline.js).
import * as THREE from 'three';
import { disposeObject } from './dispose.js';

export const FLOOR_Y = -0.34;

const col = (hex) => new THREE.Color(hex).convertSRGBToLinear();
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOutBack = (p) => { const c1 = 1.25, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
const easeInCubic = (p) => p * p * p;
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- Tekstur kertas / felt ----------
function canvasTex(size, draw, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  return t;
}
function noise(g, s, lo, hi) {
  const img = g.createImageData(s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = lo + Math.random() * (hi - lo);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

export function createOpeningStage(options = {}) {
  const reducedMotion = !!options.reducedMotion;
  const root = new THREE.Group(); root.name = 'stage';

  // Serat felt halus
  const fiberTex = canvasTex(256, (g, s) => {
    noise(g, s, 110, 150);
    g.globalAlpha = 0.25; g.lineWidth = 1;
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * s, y = Math.random() * s, a = Math.random() * Math.PI, l = 3 + Math.random() * 7;
      g.strokeStyle = Math.random() < 0.5 ? '#fff' : '#000';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }, 2);
  // Motif awan timbul (seperti kertas emboss pada awan referensi)
  const swirlTex = canvasTex(512, (g, s) => {
    noise(g, s, 115, 140);
    g.lineWidth = 2.2; g.strokeStyle = 'rgba(255,255,255,0.32)';
    for (let i = 0; i < 70; i++) {
      const cx = Math.random() * s, cy = Math.random() * s, r = 8 + Math.random() * 14;
      g.beginPath();
      for (let k = 0; k <= 40; k++) {
        const t = (k / 40) * Math.PI * 3, rr = r * (k / 40);
        g.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr);
      }
      g.stroke();
      g.beginPath(); g.arc(cx + r * 1.3, cy + r * 0.2, r * 0.9, Math.PI, Math.PI * 1.9); g.stroke();
    }
  }, 1.2);
  // Retakan batu
  const stoneTex = canvasTex(512, (g, s) => {
    noise(g, s, 100, 160);
    g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      let x = Math.random() * s, y = Math.random() * s;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 9; k++) { x += (Math.random() - 0.5) * 60; y += (Math.random() - 0.3) * 40; g.lineTo(x, y); }
      g.stroke();
    }
  }, 1);

  // ---------- Material ----------
  const felt = (hex, bump, opts) => new THREE.MeshStandardMaterial(Object.assign({
    color: col(hex), roughness: 0.95, bumpMap: bump || fiberTex, bumpScale: 0.012
  }, opts || {}));
  const M = {
    cloud:   felt(0x2c2421, swirlTex, { bumpScale: 0.02 }),
    cloudRim: felt(0xd97a3c, fiberTex, { roughness: 0.7 }),
    copper:  new THREE.MeshStandardMaterial({ color: col(0xd88a4e), roughness: 0.45, metalness: 0.35 }),
    wood:    felt(0xc98552, fiberTex, { roughness: 0.75 }),
    orange:  felt(0xe2702a),
    orangeL: felt(0xf0934a),
    orangeD: felt(0xb8521c),
    dark:    felt(0x2a2320),
    dark2:   felt(0x1d1715),
    sunFace: felt(0xec8a42, swirlTex, { bumpScale: 0.012, emissive: col(0xff5a00), emissiveIntensity: 0.12 }),
    sunRay:  felt(0xff7420, fiberTex, { emissive: col(0xff5a00), emissiveIntensity: 0.35 }),
    stone:   felt(0x332b27, stoneTex, { bumpScale: 0.03 }),
    stone2:  felt(0x2a2320, stoneTex, { bumpScale: 0.03 }),
    strip:   felt(0xb86a3a, fiberTex, { roughness: 0.8 })
  };

  // ---------- Cahaya ----------
  const hemi = new THREE.HemisphereLight(0xffd2b0, 0x1a0e08, 0.28); root.add(hemi);
  const key = new THREE.DirectionalLight(0xffe2c8, 1.0);
  key.position.set(2.5, 7, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  // bottom diperluas (asli -2) agar bayangan karakter di posisi close-up (z ≈ 8.5) tetap tertangkap
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8.5, near: 1, far: 30 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 5;
  root.add(key);
  const rimL = new THREE.DirectionalLight(0xff8a3a, 0.9); rimL.position.set(-8, 3, -6); root.add(rimL);
  const sunLight = new THREE.PointLight(0xff7a2a, 0, 14, 1.6); root.add(sunLight);
  const lowGlow = new THREE.PointLight(0xff6a20, 0, 12, 1.8); lowGlow.position.set(-6, 0.5, -2); root.add(lowGlow);

  // ---------- Helper geometri ----------
  function mesh(geo, mat, parent, pos, rot, scl) {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scl) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m); return m;
  }
  const extrude = (shape, depth, bevel, seg) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: seg || 48 });
    g.translate(0, 0, -depth / 2); return g;
  };
  function circleShape(r) { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false); return s; }
  function discGeo(r, depth, bevel) { return extrude(circleShape(r), depth, bevel == null ? 0.045 : bevel, 64); }
  function spiralGeo(R, turns, tube) {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const t = i / 80, a = t * Math.PI * 2 * turns, r = R * (0.12 + 0.88 * t);
      pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, tube, 8, false);
  }

  // Awan bergulung: tumpukan lingkaran gelap dengan pinggiran oranye + spiral tembaga
  function cloud(puffs) {
    const g = new THREE.Group();
    puffs.forEach(([x, y, r, z, sp]) => {
      mesh(discGeo(r, 0.16), M.cloud, g, [x, y, z]);
      mesh(discGeo(r + 0.045, 0.1, 0.03), M.cloudRim, g, [x, y - 0.06, z - 0.09]);
      if (sp) {
        const m = mesh(spiralGeo(r * sp[0], 1.6, 0.03), M.copper, g, [x + r * sp[1], y + r * sp[2], z + 0.14]);
        m.rotation.z = sp[3] || 0;
      }
    });
    return g;
  }
  // Awan garis kecil (bertingkat seperti potongan kertas)
  function strip(w, flip) {
    const g = new THREE.Group();
    const bar = (len, x, y) => {
      const s = new THREE.Shape(); const h = 0.16, r = h / 2;
      s.moveTo(-len / 2 + r, -h / 2); s.lineTo(len / 2 - r, -h / 2); s.absarc(len / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
      s.lineTo(-len / 2 + r, h / 2); s.absarc(-len / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
      mesh(extrude(s, 0.05, 0.015, 16), M.strip, g, [x, y, 0]);
    };
    const f = flip ? -1 : 1;
    bar(w * 0.55, f * w * 0.18, 0.13); bar(w * 0.62, -f * w * 0.12, -0.04); bar(w * 0.28, f * w * 0.05, 0.05);
    return g;
  }
  // Bukit setengah lingkaran berlapis
  function hill(r, mat, rimMat) {
    const g = new THREE.Group();
    const half = (rr) => { const s = new THREE.Shape(); s.moveTo(rr, 0); s.absarc(0, 0, rr, 0, Math.PI, false); s.lineTo(rr, 0); return s; };
    mesh(extrude(half(r), 0.22, 0.05, 64), mat, g, [0, 0, 0]);
    if (rimMat) mesh(extrude(half(r + 0.07), 0.12, 0.03, 64), rimMat, g, [0, 0, -0.14]);
    return g;
  }
  // Tanaman daun dengan alur tulang daun
  function leafGeo(len, w) {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.quadraticCurveTo(w, len * 0.42, 0, len); s.quadraticCurveTo(-w, len * 0.42, 0, 0);
    return extrude(s, 0.035, 0.014, 24);
  }
  function plant(mat, leaves, stemLen) {
    const g = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.025, 0.035, stemLen, 8), mat, g, [0, stemLen / 2, 0]);
    leaves.forEach(([y, ang, len, w]) => {
      const p = new THREE.Group(); p.position.set(0, y, 0.01); p.rotation.z = ang; g.add(p);
      mesh(leafGeo(len, w), mat, p, [0, 0, 0]);
      mesh(new THREE.BoxGeometry(0.018, len * 0.82, 0.01), M.dark2, p, [0, len * 0.43, 0.033]); // alur tulang daun
    });
    return g;
  }
  function rock(r, sx, sy, sz, mat, seed) {
    const geo = new THREE.SphereGeometry(r, 20, 14);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const n = 1 + 0.12 * Math.sin(v.x * 7 + seed) * Math.sin(v.y * 6 + seed * 2) * Math.sin(v.z * 5 + seed);
      p.setXYZ(i, v.x * sx * n, Math.max(v.y * sy * n, -0.02), v.z * sz * n);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  // ---------- Latar & lantai (selalu tampil) ----------
  const bdTex = canvasTex(512, (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, '#0b0605'); gr.addColorStop(0.55, '#130a06'); gr.addColorStop(0.85, '#2a1206'); gr.addColorStop(1, '#3a1806');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }, 1);
  bdTex.repeat.set(1, 1); bdTex.encoding = THREE.sRGBEncoding;
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(44, 16), new THREE.MeshBasicMaterial({ map: bdTex, color: 0xffffff }));
  backdrop.position.set(0, 7.2, -7); root.add(backdrop);
  // Lantai diperpanjang ke arah kamera agar tepinya tidak terlihat saat kamera mundur (layar sempit)
  // (tekstur serat diulang sebanding dengan ukuran lantai asli 44×20 supaya butirannya tetap halus)
  const floorTex = fiberTex.clone(); floorTex.repeat.set(2 * 60 / 44, 2 * 60 / 20); floorTex.needsUpdate = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), felt(0x0e0907, floorTex, { roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, FLOOR_Y, 20); floor.receiveShadow = true; root.add(floor);

  // Cahaya pendar (sprite)
  function glowSprite(color, size, opacity) {
    const tex = canvasTex(256, (g, s) => {
      const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }, 1);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(size, size, 1); sp.userData.maxOpacity = opacity;
    return sp;
  }

  // ---------- Reveal groups ----------
  // groups[key] = { items: [{ obj, tag, delay, dur, from, fromScale, back }], fx(elapsedSinceGroupStart) }
  // tag = nama item untuk animasi keluar (exit); default = key grup
  const groups = {};
  const idle = [];            // gerakan halus setelah tampil
  function reg(key, obj, delay, dur, from, opts) {
    opts = opts || {};
    obj.userData.home = obj.position.clone();
    obj.userData.homeRotZ = obj.rotation.z;
    obj.userData.homeScale = obj.scale.clone();
    obj.visible = false;
    const g = groups[key] || (groups[key] = { items: [], fx: null });
    g.items.push({
      obj, tag: opts.tag || key, delay, dur, from: new THREE.Vector3(from[0], from[1], from[2]),
      fromScale: opts.pop ? 0 : (opts.fromScale != null ? opts.fromScale : 1), back: opts.back !== false
    });
    if (opts.idle) idle.push({ obj, fn: opts.idle });
    root.add(obj);
    return obj;
  }

  // Panggung batu utama + lempeng batu yang tersambung
  const stage = new THREE.Group();
  (function buildStage() {
    const prof = [[3.95, 0], [4.08, -0.015], [4.16, -0.07], [4.2, -0.17], [4.22, -0.36]].map(([r, y]) => new THREE.Vector2(r, y));
    const rim = new THREE.LatheGeometry(prof, 96);
    const top = new THREE.CircleGeometry(3.96, 96); top.rotateX(-Math.PI / 2);
    const main = new THREE.Group(); main.scale.set(1.24, 1, 0.55); main.position.z = 0.7; stage.add(main);
    mesh(rim, M.stone, main); mesh(top, M.stone, main, [0, 0.0, 0]);
    M.stone.side = THREE.DoubleSide;
    // lempeng samping yang lebih rendah
    [[-5.7, -0.13, -0.7, 2.1, 0.5], [5.8, -0.12, -0.6, 2.3, 0.5], [8.3, -0.2, -1.4, 1.6, 0.45], [-8.2, -0.22, -1.3, 1.7, 0.45]].forEach(([x, y, z, r, sz]) => {
      const sl = new THREE.Group(); sl.position.set(x, y, z); sl.scale.set(1, 1, sz); stage.add(sl);
      const p2 = [[r - 0.05, 0], [r + 0.05, -0.03], [r + 0.1, -0.12], [r + 0.12, -0.25]].map(([a, b]) => new THREE.Vector2(a, b));
      mesh(new THREE.LatheGeometry(p2, 72), M.stone2, sl);
      const t2 = new THREE.CircleGeometry(r - 0.04, 72); t2.rotateX(-Math.PI / 2);
      mesh(t2, M.stone2, sl);
    });
    M.stone2.side = THREE.DoubleSide;
  })();
  // Tanpa easeOutBack: permukaan atas panggung tidak boleh melewati y = 0 (kaki karakter)
  reg('stage', stage, 0.0, 1.1, [0, -3.5, 0], { back: false });
  // Elips permukaan atas panggung utama (untuk menempatkan kaki karakter)
  const STAGE_TOP = { ax: 3.96 * 1.24, az: 3.96 * 0.55, cz: 0.7 };

  // Batu-batu kecil yang menyambung di kaki panggung
  const rockSet = [
    [-4.6, -0.3, 1.45, 0.32, 1.5, 0.75, 1.0], [-3.5, -0.32, 1.95, 0.24, 1.3, 0.7, 1.0], [4.4, -0.3, 1.55, 0.3, 1.6, 0.7, 1.0],
    [3.3, -0.33, 2.0, 0.2, 1.4, 0.7, 1.0], [-6.9, -0.3, 0.6, 0.36, 1.5, 0.8, 1.0], [7.0, -0.3, 0.7, 0.34, 1.6, 0.75, 1.0],
    [5.4, -0.32, 1.25, 0.18, 1.3, 0.7, 1.0], [-5.5, -0.32, 1.1, 0.2, 1.4, 0.7, 1.0]
  ];
  rockSet.forEach(([x, y, z, r, sx, sy, sz], i) => {
    const rk = rock(r, sx, sy, sz, i % 2 ? M.stone : M.stone2, i * 1.7);
    rk.castShadow = rk.receiveShadow = true;
    rk.position.set(x, y, z); rk.rotation.y = i * 0.9;
    reg('rocks', rk, i * 0.05, 0.5, [0, -1.2, 0], { pop: true });
  });

  // Bukit belakang (oranye) masuk dari samping, bukit depan (gelap) dari bawah
  const hillsBack = [
    [-6.2, -0.34, -3.6, 2.5, M.orange, M.orangeL, -1], [-2.6, -0.34, -3.9, 1.55, M.orange, M.orangeL, -1],
    [-1.3, -0.34, -4.3, 0.9, M.orangeD, null, -1],
    [3.1, -0.34, -3.3, 1.6, M.orange, M.orangeL, 1], [6.1, -0.34, -3.9, 2.3, M.orange, M.orangeL, 1]
  ];
  hillsBack.forEach(([x, y, z, r, m, rm, side], i) => {
    const h = hill(r, m, rm); h.position.set(x, y, z);
    reg('hillsBack', h, i * 0.09, 0.95, [side * 9, 0, 0]);
  });
  const hillsFront = [[-6.3, -0.34, -2.2, 2.0], [-3.6, -0.34, -2.6, 1.3], [5.0, -0.34, -2.3, 1.75], [7.3, -0.34, -2.0, 1.4]];
  hillsFront.forEach(([x, y, z, r], i) => {
    const h = hill(r, M.dark, null); h.position.set(x, y, z);
    reg('hillsFront', h, i * 0.08, 0.85, [0, -3, 0]);
  });

  // Awan bertongkat (seperti properti teater) naik dari bawah
  const cloudL = cloud([
    [-1.75, -0.25, 0.55, 0.02, null], [-0.7, 0.2, 0.9, 0.0, [0.42, -0.05, 0.3, 0.4]],
    [0.55, 0.35, 0.8, 0.03, null], [1.55, -0.05, 0.62, 0.05, [0.42, 0.0, 0.05, 1.2]],
    [2.25, -0.32, 0.42, 0.07, null], [-0.25, -0.32, 0.62, 0.09, [0.45, -0.1, 0.1, 2.2]],
    [-1.2, -0.42, 0.45, 0.11, null], [0.95, -0.38, 0.5, 0.11, null]
  ]);
  mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.2, 10), M.wood, cloudL, [0, -2.6, -0.12]);
  cloudL.position.set(-4.3, 3.0, -1.8);
  reg('cloudLeft', cloudL, 0, 1.1, [0, -7, 0], { tag: 'cloudLeft', idle: (t, o) => { o.position.y += Math.sin(t * 0.9) * 0.05; o.rotation.z = Math.sin(t * 0.7) * 0.012; } });

  // Awan kanan + matahari yang terbit dari balik awan
  const cloudR = cloud([
    [-2.75, -0.3, 0.55, 0.0, null], [-1.75, -0.05, 0.68, 0.06, [0.4, 0.0, 0.0, 0.6]], [-0.6, 0.3, 0.82, 0.02, [0.42, 0.05, 0.1, 2.0]],
    [0.75, 0.55, 0.95, 0.0, [0.28, -0.1, 0.5, 1]], [2.05, 0.2, 0.8, 0.04, [0.38, -0.05, 0.0, 2.5]],
    [3.05, -0.2, 0.55, 0.08, null], [0.6, -0.35, 0.7, 0.1, null], [-1.0, -0.42, 0.55, 0.12, null], [2.1, -0.42, 0.5, 0.12, null]
  ]);
  mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.6, 10), M.wood, cloudR, [0.3, -2.8, -0.12]);
  mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.6, 10), M.wood, cloudR, [2.1, -2.8, -0.12]);
  cloudR.position.set(3.7, 3.0, -2.2);
  reg('sunCloudRight', cloudR, 0, 1.15, [0, -7.5, 0], { tag: 'cloudRight', idle: (t, o) => { o.position.y += Math.sin(t * 0.8 + 1.5) * 0.05; o.rotation.z = Math.sin(t * 0.6 + 1) * 0.01; } });

  const sun = new THREE.Group();
  mesh(discGeo(1.15, 0.16, 0.05), M.sunFace, sun, [0, 0, 0.05]);
  const rays = new THREE.Group(); sun.add(rays);
  (function buildRays() {
    const flame = (len, w, bend) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, 0);
      s.bezierCurveTo(-w * 0.7, len * 0.35, -w * 0.05 + bend * 0.4, len * 0.55, bend * 0.2, len * 0.62);
      s.bezierCurveTo(bend * 0.35, len * 0.75, bend * 0.7 - w * 0.1, len * 0.85, bend, len);
      s.bezierCurveTo(w * 0.35, len * 0.7, w * 0.75, len * 0.4, w / 2, 0);
      return extrude(s, 0.05, 0.018, 24);
    };
    const N = 13;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, len = 0.75 + (i % 2) * 0.3, w = 0.55 + (i % 3) * 0.08;
      const p = new THREE.Group(); p.rotation.z = a - Math.PI / 2; rays.add(p);
      mesh(flame(len, w, (i % 2 ? 0.22 : -0.18)), M.sunRay, p, [0, 0.95, -0.08]);
    }
  })();
  const sunGlow = glowSprite('rgba(255,110,30,0.9)', 6.5, 0.4); sunGlow.position.set(0, 0, -0.4); sun.add(sunGlow);
  sun.position.set(3.2, 4.0, -3.1);
  // Mulai lebih rendah & kecil, tersembunyi di balik awan kanan, lalu terbit
  const SUN_DELAY = 0.45;
  reg('sunCloudRight', sun, SUN_DELAY, 1.3, [0, -1.9, 0], { tag: 'sun', fromScale: 0.55, idle: (t) => { rays.rotation.z = t * 0.06; rays.scale.setScalar(1 + Math.sin(t * 1.6) * 0.025); } });
  sunLight.position.set(3.0, 4.0, -2.2);
  groups.sunCloudRight.fx = (tt) => {
    const p = clamp01((tt - SUN_DELAY - 0.2) / 1.2);       // pendar & point light ikut menyala saat matahari terbit
    sunLight.intensity = 1.5 * p * (1 - night);
    sunGlow.material.opacity = sunGlow.userData.maxOpacity * p * (1 - night);
  };

  // Awan garis kecil meluncur dari samping
  [[-3.3, 4.75, -2.6, 1.9, false, -1], [-4.6, 3.95, -2.0, 1.5, true, -1], [1.35, 1.4, -1.0, 1.3, false, 1], [5.3, 4.35, -2.6, 1.3, true, 1]].forEach(([x, y, z, w, flip, side], i) => {
    const st = strip(w, flip); st.position.set(x, y, z);
    reg('strips', st, i * 0.12, 1.0, [side * 11, 0, 0], { back: false, idle: (t, o) => { o.position.x += Math.sin(t * 0.35 + i * 2) * 0.12; } });
  });

  // Tanaman muncul dari bawah
  const plants = [
    [-5.2, -0.34, -0.9, M.orange, 0.95, [[0.35, 0.75, 0.42, 0.14], [0.35, -0.75, 0.42, 0.14], [0.6, 0.6, 0.38, 0.13], [0.6, -0.6, 0.38, 0.13], [0.95, 0, 0.42, 0.14]]],
    [4.2, -0.34, -0.95, M.dark, 1.25, [[0.15, 1.0, 0.7, 0.22], [0.2, -1.0, 0.7, 0.22], [0.45, 0.55, 0.75, 0.22], [0.5, -0.5, 0.75, 0.22], [1.25, 0, 0.6, 0.2]]],
    [5.35, -0.34, -0.7, M.orange, 0.8, [[0.2, 0.85, 0.4, 0.14], [0.25, -0.85, 0.4, 0.14], [0.48, 0.55, 0.38, 0.13], [0.5, -0.55, 0.38, 0.13], [0.8, 0, 0.42, 0.14]]],
    [-3.6, -0.34, -1.3, M.dark, 0.7, [[0.2, 0.9, 0.45, 0.15], [0.25, -0.85, 0.45, 0.15], [0.7, 0, 0.4, 0.14]]]
  ];
  plants.forEach(([x, y, z, m, len, leaves], i) => {
    const pl = plant(m, leaves, len); pl.position.set(x, y, z);
    reg('plants', pl, i * 0.12, 0.7, [0, -1.5, 0], { pop: true, idle: (t, o) => { o.rotation.z = Math.sin(t * 1.3 + i) * 0.035; } });
  });

  // Cahaya pendar bawah-kiri (seperti di referensi) menyala bersama bukit belakang
  const glowL = glowSprite('rgba(255,110,30,0.8)', 9, 0.35); glowL.position.set(-7, 0.8, -4); root.add(glowL);
  const glowR = glowSprite('rgba(255,110,30,0.8)', 7, 0.18); glowR.position.set(7.5, 1.2, -4); root.add(glowR);
  groups.hillsBack.fx = (tt) => {
    const p = clamp01(tt / 1.5);
    lowGlow.intensity = 1.4 * p * (1 - night);
    glowL.material.opacity = glowL.userData.maxOpacity * p * (1 - night);
    glowR.material.opacity = glowR.userData.maxOpacity * p * (1 - night);
  };

  // ---------- Animasi reveal ----------
  let night = 0;              // 0 = suasana opening (matahari), 1 = malam: pendar & point light padam
  let speed = 1;              // kecepatan reveal (lihat reveal opts.speed)
  let starts = null;          // { key: detik mulai } — null = belum di-reveal (semua tersembunyi)
  let elapsed = 0, total = 0, playing = false, doneFired = false;
  const doneCallbacks = [];

  // sequence: [{ key, delay }] — delay = jeda (detik) setelah langkah SEBELUMNYA dimulai
  function computeStarts(sequence) {
    const s = {}; let at = 0, end = 0;
    sequence.forEach((step, i) => {
      if (!groups[step.key]) return;
      at += i === 0 ? 0 : (step.delay || 0);
      s[step.key] = at;
      groups[step.key].items.forEach((it) => { end = Math.max(end, at + it.delay + it.dur); });
    });
    return { s, end };
  }
  const DEFAULT_SEQUENCE = Object.keys(groups).map((key) => ({ key, delay: 0.4 }));

  // opts.speed > 1: seluruh urutan dipadatkan (mis. agar selesai tepat saat karakter tiba di close-up)
  function reveal(sequence, opts = {}) {
    const r = computeStarts(sequence && sequence.length ? sequence : DEFAULT_SEQUENCE);
    starts = r.s; total = r.end; elapsed = 0; playing = true; doneFired = false; speed = opts.speed || 1;
    if (reducedMotion) elapsed = total;
  }
  function showAll(sequence) {
    reveal(sequence);
    speed = 1;
    elapsed = total + 10; playing = true; exitPlan = null;
  }

  // ---------- Animasi keluar (seperti tirai teater dibuka) ----------
  // sequence: [{ key: tag/grup, delay, dur, to: [x, y, z], mirror }] — delay relatif terhadap exit() dipanggil.
  // mirror: arah x dibalik untuk item di kiri (x < 0), jadi item kiri keluar ke kiri & kanan ke kanan.
  // Item yang tidak disebut (panggung batu, batu kecil) tetap di tempat.
  let exitPlan = null, exitT = 0, exitTotal = 0;
  function exit(sequence, opts = {}) {
    exitPlan = {}; exitTotal = 0;
    sequence.forEach((s) => {
      exitPlan[s.key] = { delay: s.delay || 0, dur: s.dur || 1, to: new THREE.Vector3(s.to[0], s.to[1], s.to[2]), mirror: !!s.mirror, stagger: s.stagger == null ? 0.06 : s.stagger };
    });
    Object.keys(groups).forEach((key) => groups[key].items.forEach((it, i) => {
      const pl = exitPlan[it.tag] || exitPlan[key];
      if (pl) exitTotal = Math.max(exitTotal, pl.delay + i * pl.stagger + pl.dur);
    }));
    exitT = opts.instant || reducedMotion ? exitTotal + 1 : 0;
  }
  // Masuk kembali seperti di opening: grup di sequence di-reveal ulang dari awal (urutan & delay sama
  // dengan REVEAL_SEQUENCE). Grup lain (panggung batu) tidak tersentuh.
  function enterBack(sequence) {
    if (!starts) { reveal(sequence); exitPlan = null; return; }
    let at = 0;
    sequence.forEach((step, i) => {
      if (!groups[step.key]) return;
      at += i === 0 ? 0 : (step.delay || 0);
      starts[step.key] = elapsed + at;
      groups[step.key].items.forEach((it) => { total = Math.max(total, elapsed + at + it.delay + it.dur); });
    });
    exitPlan = null; doneFired = false; speed = 1;
    if (reducedMotion) elapsed = total;
  }
  function setNight(k) {
    night = clamp01(k);
    backdrop.material.color.setScalar(lerp(1, nightBackdrop, night));
  }
  let nightBackdrop = 0.72;
  function onRevealDone(cb) { doneCallbacks.push(cb); return () => { const i = doneCallbacks.indexOf(cb); if (i >= 0) doneCallbacks.splice(i, 1); }; }

  function update(dt, t) {
    if (playing) elapsed += dt * speed;
    if (exitPlan) exitT += dt;
    Object.keys(groups).forEach((key) => {
      const g = groups[key];
      const tt = starts && starts[key] != null ? elapsed - starts[key] : -1e9;
      g.items.forEach((it, i) => {
        const o = it.obj, p = clamp01((tt - it.delay) / it.dur);
        const pl = exitPlan && (exitPlan[it.tag] || exitPlan[key]);
        const xp = pl ? clamp01((exitT - pl.delay - i * pl.stagger) / pl.dur) : 0;
        o.visible = p > 0 && xp < 1;
        const e = reducedMotion ? (p > 0 ? 1 : 0) : (it.back ? easeOutBack(p) : easeOutCubic(p));
        o.position.copy(o.userData.home).addScaledVector(it.from, 1 - e);
        if (xp > 0) {
          const k = easeInCubic(xp), sx = pl.mirror && o.userData.home.x < 0 ? -1 : 1;
          o.position.x += pl.to.x * sx * k; o.position.y += pl.to.y * k; o.position.z += pl.to.z * k;
        }
        if (it.fromScale !== 1) o.scale.copy(o.userData.homeScale).multiplyScalar(Math.max(0.001, it.fromScale + (1 - it.fromScale) * e));
        o.rotation.z = o.userData.homeRotZ;
      });
      if (g.fx) g.fx(reducedMotion && tt > 0 ? 1e9 : Math.max(0, tt));
    });
    if (!reducedMotion) idle.forEach((d) => { if (d.obj.visible) d.fn(t, d.obj); });

    if (starts && elapsed >= total && !doneFired) {
      doneFired = true;
      doneCallbacks.slice().forEach((cb) => cb());
    }
  }

  // Tinggi permukaan tempat kaki berpijak: panggung utama (bila sudah naik melewati lantai) atau lantai
  function getSurfaceY(x, z) {
    if (!stage.visible) return FLOOR_Y;
    const u = x / STAGE_TOP.ax, v = (z - STAGE_TOP.cz) / STAGE_TOP.az;
    if (u * u + v * v > 1) return FLOOR_Y;
    return Math.max(FLOOR_Y, Math.min(0, stage.position.y));
  }

  update(0, 0);

  return {
    group: root,
    groups: Object.keys(groups),
    reveal, showAll, update, onRevealDone, getSurfaceY,
    exit, enterBack, setNight,
    dispose() { disposeObject(root); },
    setNightBackdrop(v) { nightBackdrop = v; setNight(night); },
    lights: { hemi, key, rim: rimL },
    get exitDuration() { return exitTotal; },
    get night() { return night; },
    get progress() { return total > 0 ? clamp01(elapsed / total) : 0; },
    get duration() { return total / speed; },
    get revealing() { return !!starts; }
  };
}

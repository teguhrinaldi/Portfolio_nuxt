// Pengatur urutan opening: state machine berbasis waktu.
// Alur: layar gelap → karakter berlari mendekat SAMBIL panggung & latar bermunculan → tiba di close-up,
// membungkuk ngos-ngosan sambil melambai + bubble sambutan → berdiri → bubble "Where should we go?".
// Semua angka yang biasa ingin diubah ada di bagian atas file ini.
import { TIRED_SLOW } from './createCharacter.js';

// ---------- Durasi tiap tahap (detik) ----------
export const DURATION = {
  fadeIn: 0.6,           // layar hitam → terang
  run: 3.2,              // lari mendekat ke kamera
  runDecel: 0.8,         //   ...melambat bertahap di bagian akhir lari
  tired: TIRED_SLOW.end, // capek versi lambat (titik waktunya: TIRED_SLOW di createCharacter.js)
  greetAt: TIRED_SLOW.wave[0] + 0.15,   // bubble sambutan muncul saat mulai melambai (detik sejak tiba)
  stoodAt: TIRED_SLOW.standEnd + 0.15   // sudah berdiri → bubble "Where should we go?" (detik sejak tiba)
};

// ---------- Posisi (unit dunia) ----------
export const POS = {
  runStartZ: -6,                // karakter mulai kecil di kejauhan
  closeUp: { x: 0, z: 7.8 }     // posisi akhir: dekat layar, di depan panggung
};
export const FATIGUE = { start: 0.15, end: 0.55 };

// ---------- Framing kamera ----------
// position & lookAt dalam koordinat dunia. Di layar sempit jaraknya diperpanjang otomatis (StageCanvas.vue).
export const FRAMING_STAGE = { position: [0, 2.1, 13.2], lookAt: [0, 2.05, 0] };
export const FRAMING_CLOSEUP = { position: [0, 2.1, 13.2], lookAt: [0, 2.12, 7.8] };
export const FRAMING_BLEND = { from: 0.15, to: 1.0 };   // rentang progres lari tempat framing berpindah (ease)

// ---------- Panggung & latar bermunculan selama karakter berlari ----------
// Ubah urutan cukup dengan memindah baris. delay = jeda (detik, sebelum dipadatkan) setelah langkah sebelumnya mulai.
// Panggung batu naik paling awal (karakter berlari melintasinya); seluruh urutan dipadatkan otomatis supaya
// selesai RUN_REVEAL.doneAfterArrive detik setelah karakter tiba (saat ia sudah ngos-ngosan).
export const REVEAL_SEQUENCE = [
  { key: 'stage', delay: 0 },               // panggung batu + lempeng samping naik
  { key: 'rocks', delay: 0.35 },            // batu kecil
  { key: 'sunCloudRight', delay: 0.3 },     // awan kanan + matahari terbit dari baliknya
  { key: 'cloudLeft', delay: 0.4 },
  { key: 'hillsBack', delay: 0.35 },        // bukit oranye dari kiri & kanan
  { key: 'hillsFront', delay: 0.3 },        // bukit gelap dari bawah
  { key: 'strips', delay: 0.3 },            // awan garis kecil meluncur dari samping
  { key: 'plants', delay: 0.3 }
];
export const RUN_REVEAL = {
  start: 0.1,             // detik setelah lari dimulai
  doneAfterArrive: 0.5    // semua elemen sudah tampil sekian detik setelah karakter tiba
};
// Naik/turun panggung saat berlari melintasinya: tinggi kaki dihaluskan (tidak meloncat)
const SURFACE_EASE = 14;

// ---------- Helper ----------
const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const easeInOutCubic = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
// Profil gerak: percepat → konstan → perlambat. acc/dec = porsi waktu (0..1). Hasil 0..1
export function travelProfile(u, acc, dec) {
  u = clamp01(u);
  const vmax = 1 / (1 - acc / 2 - dec / 2);
  if (u < acc) return 0.5 * vmax * u * u / acc;
  if (u > 1 - dec) { const r = 1 - u; return 1 - 0.5 * vmax * r * r / dec; }
  return vmax * (u - acc / 2);
}

/**
 * @param {object} deps
 *   character, stage: hasil createCharacter / createOpeningStage
 *   hooks: { onFade(alpha), onSwing(), onBubble(), onStood(), onDone() }
 * framing (0 = FRAMING_STAGE, 1 = FRAMING_CLOSEUP) dibaca tiap frame oleh komponen.
 */
export function createOpeningTimeline({ character, stage, hooks = {} }) {
  const cg = character.group;
  const PHASES = ['fadeIn', 'run', 'tired', 'idle'];
  let phase = null, phaseT = 0, z = POS.runStartZ, lastZ = z, framing = 0, surfY = null;
  let bubbleShown = false, stoodFired = false, doneFired = false, revealStarted = false, swings = 0;

  function placeCharacter(x, zz, dt) {
    const target = stage.getSurfaceY(x, zz);
    surfY = surfY == null || dt == null ? target : surfY + (target - surfY) * (1 - Math.exp(-dt * SURFACE_EASE));
    cg.position.set(x, Math.max(surfY, target - 0.02), zz);
  }

  function startReveal() {
    revealStarted = true;
    // padatkan urutan supaya selesai tepat setelah karakter tiba
    stage.reveal(REVEAL_SEQUENCE);
    const natural = stage.duration;
    const target = Math.max(0.5, DURATION.run - RUN_REVEAL.start + RUN_REVEAL.doneAfterArrive);
    stage.reveal(REVEAL_SEQUENCE, { speed: Math.max(1, natural / target) });
  }

  function enter(name) {
    phase = name; phaseT = 0;
    switch (name) {
      case 'fadeIn':
        z = lastZ = POS.runStartZ; surfY = null; placeCharacter(POS.closeUp.x, z);
        framing = 0;
        if (hooks.onFade) hooks.onFade(1);
        break;
      case 'run':
        character.setFatigue(FATIGUE.start);
        character.setDriven(true);
        character.play('run');
        break;
      case 'tired':
        character.setDriven(false);
        character.setFatigue(null);
        character.setGaze(0, 0);
        character.play('tiredSlow');   // membungkuk ngos-ngosan + melambai (TIRED_SLOW.wave), lalu berdiri
        swings = 0;
        break;
      case 'idle':
        finish();
        break;
    }
  }
  function next() { enter(PHASES[PHASES.indexOf(phase) + 1]); }

  function finish() {
    phase = 'idle';
    character.setGaze(0, 0);
    if (!bubbleShown) { bubbleShown = true; if (hooks.onBubble) hooks.onBubble(); }
    if (!stoodFired) { stoodFired = true; if (hooks.onStood) hooks.onStood(); }
    if (!doneFired) { doneFired = true; if (hooks.onDone) hooks.onDone(); }
  }

  function update(dt) {
    if (!phase || phase === 'idle') return;
    phaseT += dt;
    switch (phase) {
      case 'fadeIn':
        if (hooks.onFade) hooks.onFade(1 - clamp01(phaseT / DURATION.fadeIn));
        if (phaseT >= DURATION.fadeIn) next();
        break;
      case 'run': {
        if (!revealStarted && phaseT >= RUN_REVEAL.start) startReveal();
        const u = phaseT / DURATION.run;
        character.setFatigue(FATIGUE.start + (FATIGUE.end - FATIGUE.start) * clamp01(u));
        z = POS.runStartZ + (POS.closeUp.z - POS.runStartZ) * travelProfile(u, 0.12, DURATION.runDecel / DURATION.run);
        character.travel(z - lastZ); lastZ = z;            // fase langkah sinkron dengan jarak tempuh
        placeCharacter(POS.closeUp.x, z, dt);
        framing = easeInOutCubic((u - FRAMING_BLEND.from) / (FRAMING_BLEND.to - FRAMING_BLEND.from));
        if (phaseT >= DURATION.run) next();
        break;
      }
      case 'tired': {
        placeCharacter(POS.closeUp.x, POS.closeUp.z, dt);
        const W = TIRED_SLOW.wave;
        // satu ayunan tiap setengah siklus lambaian → pop garis aksen
        if (W && phaseT >= W[0] && phaseT < W[1]) {
          const n = Math.floor((phaseT - W[0]) * TIRED_SLOW.waveHz * 2 + 0.5);
          if (n > swings) { swings = n; if (hooks.onSwing) hooks.onSwing(); }
        }
        if (!bubbleShown && phaseT >= DURATION.greetAt) { bubbleShown = true; if (hooks.onBubble) hooks.onBubble(); }
        if (!stoodFired && phaseT >= DURATION.stoodAt) { stoodFired = true; if (hooks.onStood) hooks.onStood(); }
        if (phaseT >= DURATION.tired) next();
        break;
      }
    }
  }

  // Lompat langsung ke kondisi akhir (tombol Skip / sekali per sesi / reduced motion)
  function skip() {
    stage.showAll(REVEAL_SEQUENCE);
    stage.update(0, 0);
    character.reset();
    surfY = null;
    placeCharacter(POS.closeUp.x, POS.closeUp.z);
    framing = 1;
    if (hooks.onFade) hooks.onFade(0);
    finish();
  }

  return {
    start() { enter('fadeIn'); },
    update,
    skip,
    get phase() { return phase; },
    get done() { return doneFired; },
    get framing() { return framing; },
    get waving() { const W = TIRED_SLOW.wave; return phase === 'tired' && W && phaseT >= W[0] && phaseT < W[1]; }
  };
}

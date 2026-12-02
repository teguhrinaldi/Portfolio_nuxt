// Bentuk awal objek `ui` yang ditulis director (komponen membungkusnya dengan reactive()).
// Sengaja tanpa import three.js supaya bisa dipakai saat SSR.

// Another World: penanda kepulangan di localStorage (dibaca StageCanvas sebelum dunia 3D dimuat)
export const AW_STORAGE_KEY = 'anotherWorldReturn';
export const AW_RETURN_MAX_AGE = 24 * 60 * 60 * 1000;   // berlaku 24 jam
export function createUiState() {
  return {
    section: 'main', transitioning: false,
    bubble: null,              // { id, lines: [[{ text, bold }]], menu, resume, instant, closing }
    aboutCard: { shown: false, more: false, instant: true },
    caption: false, back: false,
    projectCard: { shown: false, index: 0, instant: true },
    productsTitle: false,
    productPanel: { index: -1, playing: true },
    entering: null,            // { index, color, link, phase: 'enter' | 'covered' }
    contact: { title: false, email: false, footer: false, instant: true },
    resume: null,              // { name, done }
    // Another World: level glitch (untuk tombol), bisikan kecil, label & bubble dari TV, layar loading
    world: { level: 0, whisper: null, label: false, tvBubble: null, cover: false, cells: 0, showLink: false, dim: 0, await: false }
  };
}

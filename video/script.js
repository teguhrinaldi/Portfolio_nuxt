// Naskah video promo LinkedIn (≈75 dtk). Satu sesi kontinu di situs (?capture=1); tiap clip berisi satu atau
// beberapa "shot" (rentang yang direkam). Bagian lambat dipotong dengan berhenti merekam — waktu tetap berjalan normal,
// tidak ada percepatan. compose.mjs menyambung semua shot dengan crossfade.
export const VIEWPORT = { width: 1600, height: 900 };

export const OUTRO = {
	enabled: false, // kartu outro tidak dipakai di video (permintaan pemilik)
	clip: 8,
	seconds: 5.2,
	name: 'Teguh Rinaldi',
	role: 'Frontend Engineer',
	url: 'https://teguhrinaldi.pages.dev/',
	built: 'Built with <b>Nuxt</b>, <b>Vue</b> &amp; <b>three.js</b>',
};

// ---------- predikat & target (dievaluasi di halaman) ----------
const S = 'window.__stage';
const menuReady = (id) =>
	new Function(
		`const b = document.querySelector('[data-testid="nav-${id}"]');
		 return !!(b && ${S}.ui.bubble && ${S}.ui.bubble.menu && getComputedStyle(b).visibility === 'visible' && getComputedStyle(b).opacity === '1');`,
	);
const settledIn = (section) => new Function(`return ${S}.ui.section === '${section}' && !${S}.ui.transitioning;`);
const bubbleIs = (text) => new Function(`const b = ${S}.ui.bubble; return !!b && b.lines.map((l) => l.map((s) => s.text).join('')).join(' ').includes(${JSON.stringify(text)});`);
// titik dunia → koordinat layar
const at3d = (expr, dx = 0, dy = 0) => ({
	world: `(() => { const St = ${S}; const V = St.camera.position.constructor; const v = (${expr}); v.project(St.camera);
		return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; })()`,
	dx,
	dy,
});
const tv = (i) => at3d(`St.world.sets.products.tvGroup(${i}).localToWorld(new V(0, 0.05, 0.4))`);
const sign = (i) => at3d(`St.world.sets.contact.signFaces[${i}].getWorldPosition(new V())`);
const catHead = () => at3d(`St.world.cat.group.localToWorld(new V(0, 0.55, 0.35))`);
const N = (i) => `0${i} / 07`;

export const CLIPS = [
	{
		n: 1,
		title: 'Opening',
		async run(c) {
			c.shot('opening');
			await c.wait(0.9);
			await c.lower(N(1), 'Hi, I’m Teguh — <em>and this is my portfolio.</em>', 3.4);
			await c.until(menuReady('about'), { max: 30 });
			await c.settle(new Function(`return !!${S}.world;`)); // dunia 3D dimuat setelah opening (waktu nyata)
			await c.wait(0.5);
			await c.showCursor(true);
			await c.moveTo({ sel: '[data-testid="nav-about"]' }, 0.9);
			c.cut();
		},
	},
	{
		n: 2,
		title: 'Main → About',
		async run(c) {
			c.shot('to-about');
			await c.lower(N(2), 'Every section is <em>a scene.</em>', 3.6);
			await c.wait(0.25);
			await c.click();
			await c.wait(3.2); // lari ke belakang panggung
			c.cut(); // panggung kosong & gelap: dipotong
			await c.wait(1.9);
			c.shot('about-arrive'); // tirai, ekor kucing terinjak, "MEOOW!", kabur & kecapekan
			await c.until(new Function(`return ${S}.ui.aboutCard && ${S}.ui.aboutCard.shown;`), { max: 20 });
			await c.wait(1.2);
			c.cut();
			await c.until(settledIn('about'), { max: 20 });
		},
	},
	{
		n: 3,
		title: 'About',
		async run(c) {
			c.shot('about');
			await c.lower(N(3), 'About <em>me</em>', 2.6);
			await c.moveTo({ sel: '[data-testid="about-more"]' }, 0.9);
			await c.wait(0.2);
			await c.click();
			await c.wait(2.4);
			await c.moveTo(catHead(), 1.0);
			await c.wait(0.15);
			await c.click();
			await c.wait(1.9);
			await c.moveTo({ sel: '[data-testid="about-close"]' }, 0.8);
			await c.click();
			await c.wait(0.6);
			c.cut();
			await c.until(menuReady('projects'), { max: 20 });
		},
	},
	{
		n: 4,
		title: 'Projects',
		async run(c) {
			c.shot('to-projects');
			await c.moveTo({ sel: '[data-testid="nav-projects"]' }, 0.8);
			await c.click();
			await c.wait(1.2);
			c.cut(); // tirai menutup penuh: bagian lambat dipotong
			await c.until(new Function(`return ${S}.ui.section === 'projects' && !!${S}.ui.projectCard && ${S}.ui.projectCard.shown;`), { max: 20 });
			await c.wait(0.2);
			c.shot('projects');
			await c.lower(N(4), 'Selected work — <em>spin the stage</em>', 3.4);
			await c.wait(0.9);
			await c.moveTo({ x: 1010, y: 610 }, 0.8);
			await c.drag(-440, 0.75);
			await c.wait(1.7);
			await c.moveTo({ sel: '[data-testid="project-next"]' }, 0.8);
			await c.click();
			await c.wait(2.2);
			c.cut();
			await c.until(menuReady('products'), { max: 25 });
		},
	},
	{
		n: 5,
		title: 'Products',
		async run(c) {
			c.shot('to-products');
			await c.moveTo({ sel: '[data-testid="nav-products"]' }, 0.8);
			await c.click();
			await c.wait(1.1);
			c.cut();
			await c.until(settledIn('products'), { max: 25 });
			c.shot('products');
			await c.lower(N(5), 'Products — <em>pick a channel</em>', 3.2);
			await c.moveTo(tv(1), 0.9);
			await c.wait(0.5);
			await c.moveTo(tv(10), 0.7);
			await c.wait(0.45);
			await c.moveTo(tv(6), 0.7);
			await c.wait(0.25);
			await c.click();
			await c.wait(3.6);
			await c.key('Escape');
			await c.wait(1.0);
			c.cut();
			await c.until(menuReady('contact'), { max: 25 });
		},
	},
	{
		n: 6,
		title: 'Contact',
		async run(c) {
			c.shot('to-contact');
			await c.moveTo({ sel: '[data-testid="nav-contact"]' }, 0.8);
			await c.click();
			await c.wait(1.1);
			c.cut();
			await c.until(new Function(`return ${S}.ui.section === 'contact' && ${S}.ui.contact.email;`), { max: 25 });
			c.shot('contact');
			await c.lower(N(6), 'Let’s <em>talk</em>', 2.8);
			await c.moveTo(sign(0), 0.9);
			await c.wait(0.8);
			await c.moveTo(sign(2), 0.9);
			await c.wait(0.8);
			await c.moveTo({ sel: '[data-testid="contact-email"]' }, 0.8);
			await c.wait(0.15);
			await c.click();
			await c.until(bubbleIs('flying'), { max: 8 });
			await c.wait(2.2);
			c.cut();
			await c.until(menuReady('world'), { max: 25 });
		},
	},
	{
		n: 7,
		title: 'Another World',
		async run(c) {
			c.shot('world-hover');
			await c.lower(N(7), '…and <em>another world.</em>', 3.6);
			await c.moveTo({ sel: '[data-testid="nav-world"]' }, 1.0);
			await c.wait(2.7); // glitch 0.1 → 0.3 → 0.6: lirik, "Huh?", "Something's not right!"
			await c.click();
			await c.wait(1.3);
			await c.showCursor(false);
			await c.until(new Function(`return !!${S}.ui.world.tvBubble;`), { max: 14 }); // di dalam TV: "See you on the other side!"
			await c.wait(1.4);
			c.cut();
			await c.until(new Function(`return ${S}.world.director.worldMode === 'leave';`), { max: 10 });
			c.shot('world-dive');
			await c.wait(1.35); // kamera menembus layar — dipotong sebelum layar loading & redirect
			c.cut();
		},
	},
];

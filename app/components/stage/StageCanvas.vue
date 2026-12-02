<script setup lang="ts">
// Satu canvas, satu renderer, satu scene, satu loop untuk seluruh web: opening → About → Projects → Products → Contact.
// Opening diatur openingTimeline; section & transisi diatur director (dimuat diam-diam setelah opening).
// Overlay HTML diposisikan tiap frame lewat ref (style langsung), bukan reactive state per frame.
import { ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import type * as THREEType from 'three';
import Bubble from './Bubble.vue';
import AboutCard from '../sections/AboutCard.vue';
import ProjectCard from '../sections/ProjectCard.vue';
import ProductPanel from '../sections/ProductPanel.vue';
import ContactOverlay from '../sections/ContactOverlay.vue';
import AnotherWorldOverlay from './AnotherWorldOverlay.vue';
import { createUiState, AW_STORAGE_KEY, AW_RETURN_MAX_AGE } from '../../composables/three/uiState.js';
import * as DATA from '../../../data/portfolio.js';

const emit = defineEmits<{ (e: 'opening-done'): void }>();

const SESSION_KEY = 'opening-hero:played';
type Section = 'main' | 'about' | 'projects' | 'products' | 'contact';
const HASHES: Record<Exclude<Section, 'main'>, string> = {
	about: '#about',
	projects: '#projects',
	products: '#products',
	contact: '#contact',
};
const sectionFromHash = (h: string): Section | null =>
	(Object.keys(HASHES) as (keyof typeof HASHES)[]).find((k) => HASHES[k] === h) ?? null;

// Alur bubble opening: sambutan → (ditahan) → menutup → "Where should we go?"
// Bubble sambutan muncul saat karakter ngos-ngosan sambil melambai; menutup setelah ia berdiri
// (minimal minHold detik setelah selesai diketik), lalu "Where should we go?".
const GREET = { minHold: 1.2, closeDur: 0.26, gap: 0.35 };
const TYPE_CPS = 32; // karakter per detik
const TYPE_LINE_PAUSE = 0.35; // jeda antarbaris (detik)
const TYPE_START_DELAY = 0.3; // tunggu animasi pop selesai

type Seg = { text: string; bold?: boolean };
type BubbleState = { id: number; lines: Seg[][]; menu?: boolean; resume?: boolean; instant?: boolean; closing?: boolean } | null;

// Ditulis director pada kejadian diskret (lihat composables/three/uiState.js)
type UiState = {
	section: Section;
	transitioning: boolean;
	bubble: BubbleState;
	aboutCard: { shown: boolean; more: boolean; instant: boolean };
	caption: boolean;
	back: boolean;
	projectCard: { shown: boolean; index: number; instant: boolean };
	productsTitle: boolean;
	productPanel: { index: number; playing: boolean };
	entering: { index: number; color: string; link: string | null; phase: string } | null;
	contact: { title: boolean; email: boolean; footer: boolean; instant: boolean };
	resume: { name: string; done: boolean } | null;
	world: {
		level: number;
		whisper: { id: number; text: string; until?: number } | null;
		label: boolean;
		tvBubble: { id: number; text: string } | null;
		cover: boolean;
		cells: number;
		showLink: boolean;
		dim: number;
		await: boolean;
	};
};
// Another World: link tujuan diambil dari data yang sudah ada (papan sosial "oddlyrinaldi")
const OTHER_WORLD_LINK = DATA.CONTACT.socials.find((x: { label: string }) => x.label === 'oddlyrinaldi')?.url ?? '';
const AW_TEXT = { label: 'oddlyrinaldi', loading: 'OPENING ANOTHER WORLD…', cells: 10 };
// jeda sebelum menganggap tab baru terbuka di latar belakang (tab ini masih terlihat) → Return
const AW_TAB_GRACE_MS = 1500;
const ui = reactive(createUiState() as UiState);

const sectionRef = ref<HTMLElement | null>(null);
const canvasHost = ref<HTMLElement | null>(null);
const curtainRef = ref<HTMLElement | null>(null);
const accentRef = ref<HTMLElement | null>(null);
const pointAccentRef = ref<HTMLElement | null>(null);
const catBurstRef = ref<HTMLElement | null>(null);
const meowRef = ref<HTMLElement | null>(null);
const alertRef = ref<HTMLElement | null>(null);
const bubbleCmp = ref<InstanceType<typeof Bubble> | null>(null);
const aboutCmp = ref<InstanceType<typeof AboutCard> | null>(null);
const contactCmp = ref<InstanceType<typeof ContactOverlay> | null>(null);
const awCmp = ref<InstanceType<typeof AnotherWorldOverlay> | null>(null);

const typed = ref(0);
const pressedId = ref<string | null>(null);
const done = ref(false);
const failed = ref(false);

const totalChars = computed(() =>
	(ui.bubble?.lines ?? []).reduce((n, line) => n + line.reduce((m, s) => m + Array.from(s.text).length, 0), 0),
);
const navReady = computed(() => !!ui.bubble && !ui.bubble.closing && typed.value >= totalChars.value);
// layar "THE PORTAL IS OPEN" menunggu klik pengguna: Skip tidak relevan
const showSkip = computed(() => (!done.value || ui.transitioning) && !ui.world.await);
const showBack = computed(() => ui.back && ui.section === 'about' && !ui.transitioning);

// Selama kursor/fokus ada di bubble navigasi, posisinya dibekukan agar tombol tidak bergeser saat diklik
let bubbleHold = false;
function holdBubble(on: boolean) {
	bubbleHold = on;
}

// Handler diisi setelah dunia 3D siap (onMounted)
const h = {
	skip: null as null | (() => void),
	nav: null as null | ((id: string) => void),
	back: null as null | (() => void),
	resume: null as null | (() => void),
	aboutMore: null as null | ((open: boolean) => void),
	projectStep: null as null | ((d: number) => void),
	product: null as null | ((action: string, v?: boolean) => void),
	email: null as null | (() => void),
	worldHover: null as null | ((on: boolean, kind: 'pointer' | 'focus') => void),
	worldOpened: null as null | (() => void),
	worldStay: null as null | (() => void),
};
function onWorldHover(on: boolean, kind: 'pointer' | 'focus') {
	h.worldHover?.(on, kind);
}

let cleanup: (() => void) | null = null;
let unmounted = false;

onMounted(async () => {
	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	let playedThisSession = false;
	try {
		playedThisSession = sessionStorage.getItem(SESSION_KEY) === '1';
	} catch {
		/* storage diblokir: anggap belum diputar */
	}
	const startSection = sectionFromHash(window.location.hash);
	// mode capture video (?capture=1): navigasi eksternal jadi no-op & hook perekam aktif
	const captureMode = new URLSearchParams(window.location.search).get('capture') === '1';

	const [THREE, charMod, stageMod, timelineMod] = await Promise.all([
		import('three'),
		import('~/composables/three/createCharacter.js'),
		import('~/composables/three/createOpeningStage.js'),
		import('~/composables/three/openingTimeline.js'),
	]);
	await nextTick();
	const host = canvasHost.value;
	if (unmounted || !host || !sectionRef.value) return;

	// ---------- Renderer, scene, kamera (dasar dari panggung-3d.html) ----------
	let renderer: THREEType.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
	} catch {
		failed.value = true;
		done.value = true;
		emit('opening-done');
		return;
	}
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.outputEncoding = THREE.sRGBEncoding;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 0.9;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	const canvas = renderer.domElement;
	canvas.className = 'sc-canvas';
	host.appendChild(canvas);

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 100);

	const stage = stageMod.createOpeningStage({ reducedMotion: reduceMotion });
	const character = charMod.createCharacter({ reducedMotion: reduceMotion });
	scene.add(stage.group, character.group);

	// Karakter dibuat untuk latar terang: rim light hangat dari belakang + key lembut dari depan.
	// Rim horizontal dari belakang: permukaan datar tidak ikut terang, yang tertangkap hanya tepi siluet.
	// Key = spot lembut dari arah kamera yang mengikuti karakter.
	const charRim = new THREE.DirectionalLight(0xff8a3a, 2.2);
	charRim.position.set(4, 0, -6);
	const charRim2 = new THREE.DirectionalLight(0xffa060, 1.2);
	charRim2.position.set(-4.5, 0, -5);
	const charKey = new THREE.SpotLight(0xffeedd, 0.9, 0, 0.2, 0.75, 1);
	charKey.position.set(-3, 6.5, 13); // agak tinggi & ke samping: pantulan kacamata tidak lurus ke kamera
	scene.add(charRim, charRim2, charKey, charKey.target);
	const keyAim = new THREE.Vector3();
	function updateCharKey() {
		keyAim.copy(character.group.position);
		keyAim.y += 1.9;
		charKey.target.position.copy(keyAim);
		charKey.angle = Math.atan(2.3 / charKey.position.distanceTo(keyAim)); // kerucut ±2.3 unit di karakter
	}

	// Pop untuk overlay HTML (Web Animations API)
	function popFx(el: Element | null | undefined, durMs: number, rotate = 0) {
		el?.animate(
			[
				{ opacity: 0, transform: `scale(0.35) rotate(${rotate}deg)` },
				{ opacity: 1, transform: `scale(1.16) rotate(${rotate}deg)`, offset: 0.18 },
				{ opacity: 1, transform: `scale(1) rotate(${rotate}deg)`, offset: 0.32 },
				{ opacity: 1, transform: `scale(1) rotate(${rotate}deg)`, offset: 0.8 },
				{ opacity: 0, transform: `scale(0.92) translateY(-12px) rotate(${rotate}deg)` },
			],
			{ duration: durMs, easing: 'ease-out' },
		);
	}

	// ---------- Bubble: id lokal (opening) tidak bentrok dengan id dari director ----------
	let localBubbleId = 1_000_000;
	let greetId = -1;
	let bubbleAt = -1;
	function setBubble(b: BubbleState) {
		ui.bubble = b;
	}
	function showGreet() {
		greetId = ++localBubbleId;
		setBubble({ id: greetId, lines: DATA.OPENING.greet as Seg[][], menu: false });
	}
	function showNav(instant: boolean) {
		if (director) director.showNav(instant);
		else setBubble({ id: ++localBubbleId, lines: [[{ text: DATA.LINES.whereShould }]], menu: true, instant });
	}
	watch(
		() => ui.bubble?.id,
		() => {
			bubbleAt = t;
			typed.value = ui.bubble?.instant ? totalChars.value : 0;
			pressedId.value = null;
			bubbleMode = '';
		},
	);

	// ---------- Timeline opening ----------
	const TL = timelineMod;
	let t = 0;
	let stoodAt = -1; // karakter sudah berdiri → bubble sambutan boleh menutup
	const timeline = TL.createOpeningTimeline({
		character,
		stage,
		hooks: {
			onFade(alpha: number) {
				if (curtainRef.value) curtainRef.value.style.opacity = String(alpha);
			},
			onSwing() {
				accentRef.value?.firstElementChild?.animate(
					[
						{ opacity: 0.2, transform: 'scale(0.6)' },
						{ opacity: 1, transform: 'scale(1.12)', offset: 0.45 },
						{ opacity: 0.9, transform: 'scale(1)' },
					],
					{ duration: 320, easing: 'ease-out', fill: 'forwards' },
				);
			},
			onBubble() {
				showGreet();
			},
			onStood() {
				stoodAt = t;
			},
			onDone() {
				done.value = true;
				try {
					sessionStorage.setItem(SESSION_KEY, '1');
				} catch {
					/* abaikan */
				}
				emit('opening-done');
				schedulePreload();
			},
		},
	});

	// alur sambutan → menutup → "Where should we go?"
	let greetDoneAt = -1;
	let greetCloseAt = -1;
	function updateGreetFlow() {
		if (!ui.bubble || ui.bubble.id !== greetId) {
			greetDoneAt = greetCloseAt = -1;
			return;
		}
		if (greetCloseAt < 0) {
			if (greetDoneAt < 0 && typed.value >= totalChars.value) greetDoneAt = t;
			if (greetDoneAt >= 0 && stoodAt >= 0 && t - greetDoneAt >= GREET.minHold) {
				greetCloseAt = t;
				ui.bubble = { ...ui.bubble, closing: true };
			}
		} else if (t - greetCloseAt >= GREET.closeDur + GREET.gap) {
			showNav(false);
		}
	}

	// ---------- Dunia section (kucing, set, director): dimuat diam-diam setelah opening ----------
	type World = {
		cat: any;
		sets: { about: any; projects: any; products: any; contact: any };
		director: any;
	};
	let world: World | null = null;
	let director: any = null;
	let portal: any = null; // TV portal Another World
	let glitch: any = null; // glitch pass layar penuh
	let worldPromise: Promise<World | null> | null = null;
	const fxState = { meowUntil: -1, burstUntil: -1, alertUntil: -1, alertTarget: 'char', pointUntil: -1 };
	function ensureWorld(): Promise<World | null> {
		if (worldPromise) return worldPromise;
		worldPromise = (async () => {
			const [catMod, aboutMod, projMod, prodMod, contMod, dirMod, portalMod, glitchMod] = await Promise.all([
				import('~/composables/three/createCat.js'),
				import('~/composables/three/createAboutSet.js'),
				import('~/composables/three/createProjectsSet.js'),
				import('~/composables/three/createProductsSet.js'),
				import('~/composables/three/createContactSet.js'),
				import('~/composables/three/director.js'),
				import('~/composables/three/createPortalTV.js'),
				import('~/composables/three/glitchPass.js'),
			]);
			// font Outfit / JetBrains Mono dipakai di tekstur kanvas (angka split-flap, label papan)
			try {
				await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
			} catch {
				/* abaikan */
			}
			if (unmounted) return null;
			const cat = catMod.createCat({ mode: 'sleep' });
			const sets = {
				about: aboutMod.createAboutSet({ photo: DATA.ABOUT.photo, grayscale: true, reducedMotion: reduceMotion }),
				projects: projMod.createProjectsSet({ projects: DATA.PROJECTS, stats: DATA.STATS, reducedMotion: reduceMotion }),
				products: prodMod.createProductsSet({ products: DATA.PRODUCTS, reducedMotion: reduceMotion }),
				contact: contMod.createContactSet({ socials: DATA.CONTACT.socials, reducedMotion: reduceMotion }),
			};
			cat.group.visible = false;
			// Keep lazy scenery out of the opening while textures are still loading.
			// syncSets cannot manage visibility until world is assigned below.
			for (const set of Object.values(sets)) set.group.visible = false;
			sets.projects.curtain.visible = false;
			scene.add(cat.group, sets.about.group, sets.projects.group, sets.projects.curtain, sets.products.group, sets.contact.group);
			// lampu khusus set selalu di scene (intensitas 0 saat tidak aktif) → shader tidak dikompilasi ulang saat pindah section
			scene.add(sets.projects.lights, sets.products.lights, sets.contact.lights);
			// Another World: TV portal (tersembunyi sampai descend) & glitch pass layar penuh
			portal = portalMod.createPortalTV({ reducedMotion: reduceMotion });
			scene.add(portal.group);
			glitch = glitchMod.createGlitchPass(renderer, { reducedMotion: reduceMotion });
			const dir = dirMod.createDirector({
				character,
				stage,
				cat,
				sets,
				data: DATA,
				lights: { renderer, charKey, charRim, charRim2 },
				ui,
				reducedMotion: reduceMotion,
				hooks: { fx: onFx },
			});
			dir.setScene(scene);
			dir.attachAnotherWorld({ portal, glitch, link: OTHER_WORLD_LINK });
			await sets.about.ready;
			if (unmounted) return null;
			// Pre-compile shader semua set (objek tersembunyi tidak ikut dikompilasi renderer.compile)
			const hidden: THREEType.Object3D[] = [];
			scene.traverse((o) => {
				if (!o.visible) hidden.push(o);
			});
			hidden.forEach((o) => (o.visible = true));
			try {
				renderer.compile(scene, camera);
				glitch.compile(scene, camera); // varian shader untuk render target glitch
			} catch {
				/* compile hanya optimasi */
			}
			hidden.forEach((o) => (o.visible = false));
			world = { cat, sets, director: dir };
			director = dir;
			syncSets(0);
			return world;
		})();
		return worldPromise;
	}
	function schedulePreload() {
		const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number })
			.requestIdleCallback;
		if (ric) ric(() => void ensureWorld(), { timeout: 2500 });
		else window.setTimeout(() => void ensureWorld(), 600);
	}
	// hanya set yang aktif / sedang bertransisi yang di-update & dirender
	function syncSets(dt: number) {
		if (!world) return;
		const S = world.sets;
		const live = (n: string) => director.isLive(n);
		S.about.group.visible = live('about');
		S.products.group.visible = live('products');
		S.contact.group.visible = live('contact');
		S.projects.group.visible = live('projects');
		if (live('about')) S.about.update(dt, t);
		if (live('projects') || live('curtain')) S.projects.update(dt, t);
		if (live('products')) S.products.update(dt, t);
		if (live('contact')) S.contact.update(dt, t);
		if (world.cat.group.visible) world.cat.update(dt, t);
	}

	// ---------- Efek sekali jalan dari director ----------
	function onFx(name: string, data: any = {}) {
		if (name === 'meow') {
			fxState.meowUntil = t + 1.5;
			fxState.burstUntil = t + 1.2;
			popFx(meowRef.value?.firstElementChild, 1500, -8);
			popFx(catBurstRef.value?.firstElementChild, 1200);
		} else if (name === 'alert') {
			fxState.alertUntil = t + 0.95;
			fxState.alertTarget = data.target || 'char';
			popFx(alertRef.value?.firstElementChild, 950);
		} else if (name === 'accent') {
			fxState.pointUntil = t + 2.6;
			popFx(pointAccentRef.value?.firstElementChild, 2600);
		} else if (captureMode && (name === 'openLink' || name === 'openWorld' || name === 'mailto' || name === 'download')) {
			// mode capture video: navigasi eksternal / unduhan tidak dijalankan
			console.info('[capture] skipped', name);
		} else if (name === 'openLink' && data.url) {
			const w = window.open(data.url, '_blank');
			if (w) {
				try {
					w.opener = null;
				} catch {
					/* abaikan */
				}
			}
		} else if (name === 'openWorld' && data.url) {
			// Another World: tab baru — tab portofolio tetap; Return diputar saat pengguna kembali ke tab ini.
			// Browser memblokir window.open tanpa klik baru-baru ini (animasi ±14 dtk) → tombol di layar loading.
			const w = window.open(data.url, '_blank');
			if (w) {
				try {
					w.opener = null;
				} catch {
					/* abaikan */
				}
				watchWorldTab();
			} else ui.world.await = true;
		} else if (name === 'mailto' && data.email) {
			window.location.href = `mailto:${data.email}`;
		} else if (name === 'download' && data.url) {
			const a = document.createElement('a');
			a.href = data.url;
			a.download = data.name || '';
			document.body.appendChild(a);
			a.click();
			a.remove();
		}
	}

	// ---------- Navigasi: hash (pushState), tombol Back browser, reduced motion = fade singkat ----------
	function setHash(target: Section) {
		const want = target === 'main' ? '' : HASHES[target];
		if (window.location.hash === want) return;
		const url = target === 'main' ? window.location.pathname + window.location.search : want;
		history.pushState({ section: target }, '', url);
	}
	let fading = false;
	async function fadeJump(target: Section) {
		const el = curtainRef.value;
		if (!el || fading) {
			director.jumpTo(target);
			return;
		}
		fading = true;
		await el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
		director.jumpTo(target);
		renderOnce();
		await el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {});
		fading = false;
	}
	async function goTo(target: string, viaHistory = false) {
		const w = await ensureWorld();
		if (!w || unmounted) return;
		if (target === 'world') {
			director.go('world');
			return;
		}
		const sec = target as Section;
		if (!viaHistory) setHash(sec);
		if (director.section === sec && !director.transitioning) return;
		if (viaHistory || reduceMotion) await fadeJump(sec);
		else director.go(sec);
		renderOnce();
	}
	h.nav = (id) => {
		if (!navReady.value || ui.transitioning || pressedId.value) return;
		if (id !== 'world') pressedId.value = id;
		void goTo(id);
	};
	h.back = () => {
		if (ui.section === 'about' && !ui.transitioning) void goTo('main');
	};
	h.resume = () => director?.contactResume();
	h.aboutMore = (open) => director?.aboutMore(open);
	h.projectStep = (d) => {
		if (!world) return;
		if (d > 0) world.sets.projects.next();
		else world.sets.projects.prev();
	};
	h.product = (action, v) => {
		if (!director) return;
		if (action === 'play') director.productPlay(!!v);
		else if (action === 'hit') director.productHit();
		else if (action === 'demo') director.productDemo();
		else if (action === 'close') director.productUnfocus();
	};
	h.email = () => director?.contactEmail();
	h.worldHover = (on, kind) => director?.worldHover(on, kind);
	const onPopState = () => {
		if (!timeline.done) timeline.skip();
		void goTo(sectionFromHash(window.location.hash) ?? 'main', true);
	};
	window.addEventListener('popstate', onPopState);

	h.skip = () => {
		if (director && (director.transitioning || director.worldActive)) {
			director.skip();
			renderOnce();
			return;
		}
		if (timeline.done) return;
		timeline.skip();
		showNav(true);
		renderOnce();
	};

	// ---------- Another World: kembali dari oddlyrinaldi ----------
	// Penanda di localStorage (< 24 jam) atau ?from=oddlyrinaldi → lewati opening, siapkan section tersimpan, Return.
	function readReturnMarker(): { section: Section } | null {
		let m: { returnFromAnotherWorld?: boolean; section?: Section; at?: number } | null = null;
		try {
			m = JSON.parse(localStorage.getItem(AW_STORAGE_KEY) || 'null');
		} catch {
			m = null;
		}
		if (m && m.returnFromAnotherWorld && Date.now() - (m.at || 0) < AW_RETURN_MAX_AGE) return { section: m.section || 'main' };
		if (new URLSearchParams(window.location.search).get('from') === 'oddlyrinaldi') return { section: sectionFromHash(window.location.hash) ?? 'main' };
		return null;
	}
	function clearReturnMarker() {
		try {
			localStorage.removeItem(AW_STORAGE_KEY);
		} catch {
			/* abaikan */
		}
		const q = new URLSearchParams(window.location.search);
		if (q.has('from')) {
			q.delete('from');
			const qs = q.toString();
			history.replaceState(history.state, '', window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash);
		}
	}
	let returning = false;
	async function playReturn(ret: { section: Section }) {
		if (returning) return;
		returning = true;
		if (!timeline.done) timeline.skip();
		const w = await ensureWorld();
		if (!w) return;
		clearReturnMarker();
		director.jumpTo(ret.section);
		director.worldReturn(ret.section);
		renderOnce();
		if (curtainRef.value) {
			curtainRef.value.getAnimations().forEach((a) => a.cancel());
			curtainRef.value.style.opacity = '0';
		}
		returning = false;
	}
	const onPageShow = (e: PageTransitionEvent) => {
		const ret = readReturnMarker();
		if (e.persisted && ret) void playReturn(ret);
	};
	// tab baru terbuka di belakang (tab ini tetap terlihat) → langsung kembali ke panggung
	function returnNow() {
		if (!director || director.worldMode !== 'gone') return;
		const ret = readReturnMarker();
		if (ret) void playReturn(ret);
	}
	function watchWorldTab() {
		window.setTimeout(() => {
			if (document.visibilityState === 'visible') returnNow();
		}, AW_TAB_GRACE_MS);
	}
	h.worldOpened = () => {
		ui.world.await = false;
		watchWorldTab();
	};
	h.worldStay = () => {
		ui.world.await = false;
		returnNow();
	};
	const onVisibleReturn = () => {
		if (document.visibilityState !== 'visible' || !director || director.worldMode !== 'gone') return;
		const ret = readReturnMarker();
		if (ret) void playReturn(ret);
	};
	window.addEventListener('pageshow', onPageShow);
	document.addEventListener('visibilitychange', onVisibleReturn);
	const returnAtStart = readReturnMarker();

	// Refresh pada hash section: langsung ke kondisi akhir (layar hitam ditahan sampai dunia siap).
	// Sudah pernah diputar di sesi ini / reduced motion: langsung ke kondisi akhir opening dengan navigasi siap.
	if (returnAtStart) {
		if (curtainRef.value) curtainRef.value.style.opacity = '1';
		void playReturn(returnAtStart);
	} else if (startSection) {
		timeline.skip();
		if (curtainRef.value) curtainRef.value.style.opacity = '1';
		void ensureWorld().then((w) => {
			if (!w) return;
			director.jumpTo(startSection);
			renderOnce();
			curtainRef.value
				?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduceMotion ? 0 : 450, easing: 'ease-out', fill: 'forwards' })
				.finished.then(() => {
					if (curtainRef.value) curtainRef.value.style.opacity = '0';
				})
				.catch(() => {});
		});
	} else if (playedThisSession || reduceMotion) {
		timeline.skip();
		showNav(true);
	} else {
		timeline.start();
	}

	// ---------- Kamera ----------
	let W = 1;
	let H = 1;
	let distScale = 1;
	let wideScale = 1; // framing section di layar portrait: mundur lebih jauh agar set terlihat utuh
	const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
	const FR = [TL.FRAMING_STAGE, TL.FRAMING_CLOSEUP].map((f) => ({ pos: v3(f.position), look: v3(f.lookAt) }));
	const camPos = new THREE.Vector3();
	const camLook = new THREE.Vector3();
	const tmpV = new THREE.Vector3();
	function updateCamera() {
		if (director && timeline.done) {
			director.cameraPose(distScale, camPos, camLook, wideScale);
		} else {
			// opening: dua framing + transisi halus; di layar sempit kamera mundur sepanjang arah pandang
			const k = timeline.framing;
			camLook.lerpVectors(FR[0]!.look, FR[1]!.look, k);
			camPos.copy(tmpV.copy(FR[0]!.pos).sub(FR[0]!.look).multiplyScalar(distScale).add(FR[0]!.look));
			camPos.lerp(tmpV.copy(FR[1]!.pos).sub(FR[1]!.look).multiplyScalar(distScale).add(FR[1]!.look), k);
		}
		camera.position.copy(camPos);
		camera.lookAt(camLook);
		camera.updateMatrixWorld();
	}
	function resize() {
		W = host!.clientWidth || window.innerWidth;
		H = host!.clientHeight || window.innerHeight;
		renderer.setSize(W, H, false);
		camera.aspect = W / H;
		distScale = Math.max(1, (16 / 9 / camera.aspect) * 0.62);
		glitch?.resize();
		wideScale = Math.max(1, (16 / 9 / camera.aspect) * 0.8);
		camera.updateProjectionMatrix();
		bubbleMode = '';
		renderOnce();
	}
	const ro = new ResizeObserver(resize);
	ro.observe(host);

	// ---------- Input: kursor, klik, drag, scroll, keyboard ----------
	const mouse = { x: 0, y: 0, active: false, moved: false };
	const raycaster = new THREE.Raycaster();
	const ndc = new THREE.Vector2();
	const interactive = () => done.value && !ui.transitioning && !!director;
	function rayAt(clientX: number, clientY: number) {
		const r = canvas.getBoundingClientRect();
		ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
		raycaster.setFromCamera(ndc, camera);
		return raycaster;
	}
	const onPointerMove = (e: PointerEvent) => {
		const r = canvas.getBoundingClientRect();
		mouse.x = e.clientX - r.left;
		mouse.y = e.clientY - r.top;
		mouse.active = true;
		mouse.moved = true;
		if (world && dragging) world.sets.projects.dragMove(e.clientX);
	};
	const onPointerOut = (e: PointerEvent) => {
		if (!e.relatedTarget) mouse.active = false;
	};
	window.addEventListener('pointermove', onPointerMove, { passive: true });
	window.addEventListener('pointerout', onPointerOut);

	let down: { x: number; y: number } | null = null;
	let dragging = false;
	const onCanvasDown = (e: PointerEvent) => {
		down = { x: e.clientX, y: e.clientY };
		if (interactive() && ui.section === 'projects' && world) {
			dragging = true;
			world.sets.projects.dragStart(e.clientX);
			try {
				canvas.setPointerCapture(e.pointerId);
			} catch {
				/* abaikan */
			}
		}
	};
	const onCanvasUp = (e: PointerEvent) => {
		if (dragging && world) {
			dragging = false;
			const isClick = world.sets.projects.dragEnd();
			if (!isClick) {
				down = null;
				return;
			}
		}
		if (!down || !interactive() || !world) return;
		const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
		down = null;
		if (moved > 6) return;
		const ray = rayAt(e.clientX, e.clientY);
		const S = world.sets;
		if (ray.intersectObject(character.group, true).length) director.clickCharacter();
		else if (world.cat.group.visible && ray.intersectObject(world.cat.group, true).length) {
			world.cat.setViewer(camera.position);
			director.clickCat();
		} else if (ui.section === 'projects') {
			const hit = ray.intersectObjects(S.projects.boards, true)[0];
			if (hit) S.projects.goTo(S.projects.boardIndexOf(hit.object));
		} else if (ui.section === 'products') {
			const hit = ray.intersectObject(S.products.wall, true)[0];
			if (hit) director.productFocus(S.products.tvIndexOf(hit.object));
		} else if (ui.section === 'contact') {
			const hit = ray.intersectObjects(S.contact.signFaces, true)[0];
			if (hit) director.contactSignClick(S.contact.signIndexOf(hit.object));
		} else return;
		if (!running) renderOnce();
	};
	canvas.addEventListener('pointerdown', onCanvasDown);
	canvas.addEventListener('pointerup', onCanvasUp);
	let wheelAt = 0;
	const onWheel = (e: WheelEvent) => {
		if (!interactive() || ui.section !== 'projects' || !world || Math.abs(e.deltaY) < 10 || t - wheelAt < 0.35) return;
		wheelAt = t;
		if (e.deltaY > 0) world.sets.projects.next();
		else world.sets.projects.prev();
	};
	canvas.addEventListener('wheel', onWheel, { passive: true });
	const onKey = (e: KeyboardEvent) => {
		if (!interactive() || !world) return;
		const tag = (e.target as HTMLElement | null)?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA') return;
		if (ui.section === 'projects' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
			if (e.key === 'ArrowRight') world.sets.projects.next();
			else world.sets.projects.prev();
		} else if (e.key === 'Escape') {
			if (ui.section === 'products' && ui.entering) director.welcomeBack();
			else if (ui.section === 'products' && ui.productPanel.index >= 0) director.productUnfocus();
			else if (ui.section === 'about' && ui.aboutCard.more) director.aboutMore(false);
		}
	};
	window.addEventListener('keydown', onKey);
	// hover (sekali per frame): TV di Products, papan sosial di Contact, papan proyek di Projects
	function updateHover() {
		if (!mouse.moved || !world) return;
		mouse.moved = false;
		const S = world.sets;
		let cursor = '';
		if (!interactive() || !mouse.active) {
			if (ui.section === 'products') S.products.setHovered(-1);
			canvas.style.cursor = '';
			return;
		}
		const r = canvas.getBoundingClientRect();
		const ray = rayAt(mouse.x + r.left, mouse.y + r.top);
		if (ui.section === 'products' && !ui.entering) {
			const hit = ray.intersectObject(S.products.wall, true)[0];
			const i = hit ? S.products.tvIndexOf(hit.object) : -1;
			if (S.products.focused < 0) S.products.setHovered(i);
			if (i >= 0) cursor = 'pointer';
		} else if (ui.section === 'contact') {
			const hit = ray.intersectObjects(S.contact.signFaces, true)[0];
			const i = hit ? S.contact.signIndexOf(hit.object) : -1;
			if (i !== S.contact.hovered) director.contactSignHover(i);
			if (i >= 0) cursor = 'pointer';
		} else if (ui.section === 'projects') {
			const hit = ray.intersectObjects(S.projects.boards, true)[0];
			S.projects.setHovering(!!hit);
			cursor = dragging ? 'grabbing' : hit ? 'pointer' : 'grab';
		}
		canvas.style.cursor = cursor;
	}
	// kembali ke tab setelah LIVE DEMO
	const onVisibility = () => {
		syncRunning();
		if (document.visibilityState === 'visible' && ui.entering && ui.entering.phase === 'covered') director?.welcomeBack();
	};

	const headV = new THREE.Vector3();
	function project(v: THREEType.Vector3) {
		v.project(camera);
		return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
	}
	function updateLook() {
		if (!interactive() || !mouse.active || director?.busy) {
			character.setLookTarget(0, 0);
			return;
		}
		const hp = project(character.getHeadWorldPosition(headV));
		const closeUp = ui.section === 'main';
		character.setLookTarget(
			Math.max(-1, Math.min(1, (mouse.x - hp.x) / (W * 0.45))),
			closeUp
				? Math.max(-0.6, Math.min(1, -(mouse.y - hp.y) / (H * 0.9))) // close-up: kepala dekat tepi atas
				: Math.max(-1, Math.min(1, -(mouse.y - hp.y) / (H * 0.5))),
		);
	}

	// ---------- Overlay: aksen dadah, efek About, posisi kartu/judul ----------
	const handV = new THREE.Vector3();
	function updateAccent() {
		const el = accentRef.value;
		if (!el) return;
		const waving = timeline.waving; // melambai sambil ngos-ngosan (opening)
		el.style.opacity = waving ? '1' : '0';
		if (!waving) return;
		character.getHandWorldPosition('R', handV);
		handV.x -= 0.32;
		handV.y += 0.5;
		const p = project(handV);
		el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
	}
	const fxV = new THREE.Vector3();
	function placeAt(el: HTMLElement | null | undefined, on: boolean, x = 0, y = 0) {
		if (!el) return;
		el.style.visibility = on ? 'visible' : 'hidden';
		if (on) el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
	}
	function updateFx() {
		const meowOn = t < fxState.meowUntil;
		const burstOn = t < fxState.burstUntil;
		if (world && (meowOn || burstOn)) {
			const c = project(world.cat.getHeadWorldPosition(fxV));
			const mw = (meowRef.value?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
			placeAt(meowRef.value, meowOn, Math.max(8, c.x + 24 - mw), c.y - (W < 640 ? 28 : 40));
			placeAt(catBurstRef.value, burstOn, c.x, c.y - 20);
		} else {
			placeAt(meowRef.value, false);
			placeAt(catBurstRef.value, false);
		}
		if (t < fxState.alertUntil) {
			if (fxState.alertTarget === 'cat' && world) {
				world.cat.getHeadWorldPosition(fxV);
				fxV.y += 0.45;
			} else {
				character.getHeadWorldPosition(fxV);
				fxV.y += 0.75;
			}
			const p = project(fxV);
			placeAt(alertRef.value, true, p.x, p.y);
		} else placeAt(alertRef.value, false);
		if (t < fxState.pointUntil) {
			character.getHandWorldPosition('R', fxV);
			fxV.x -= 0.12;
			fxV.y += 0.14;
			const p = project(fxV);
			placeAt(pointAccentRef.value, true, p.x, p.y);
		} else placeAt(pointAccentRef.value, false);
	}
	const clampX = (x: number, w: number) => Math.max(w / 2 + 12, Math.min(W - w / 2 - 12, x));
	const awV = new THREE.Vector3();
	function updateWorldOverlay() {
		const cmp = awCmp.value;
		if (!cmp) return;
		const wsp = cmp.whisper as HTMLElement | null;
		if (wsp && ui.world.whisper) {
			character.getHeadWorldPosition(awV);
			awV.x -= 0.55 * character.group.scale.x;
			awV.y += 0.75 * character.group.scale.x;
			const p = project(awV);
			wsp.style.transform = `translate3d(${Math.max(110, p.x).toFixed(1)}px, ${Math.max(50, p.y).toFixed(1)}px, 0)`;
		}
		if (!portal || !portal.shown) return;
		const lab = cmp.label as HTMLElement | null;
		if (lab && ui.world.label) {
			portal.getScreenCenterWorld(awV);
			awV.y += 1.08;
			const p = project(awV);
			lab.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
		}
		const tb = cmp.tvBubble as HTMLElement | null;
		if (tb && ui.world.tvBubble) {
			portal.getScreenCenterWorld(awV);
			awV.x += 0.75;
			awV.y += 0.45;
			const p = project(awV);
			const bw = (tb.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
			tb.style.transform = `translate3d(${Math.min(p.x, W - bw - 12).toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
		}
	}
	function updateSectionOverlays() {
		if (!world) return;
		const S = world.sets;
		const about = aboutCmp.value;
		if (about && (ui.aboutCard.shown || ui.caption)) {
			const a = S.about.anchors(camera, W, H);
			const card = about.root as HTMLElement | null;
			if (card) {
				// pojok kiri-atas di anchor, tapi selalu muat di layar (kartu MORE ABOUT ME lebih tinggi)
				const cx = Math.max(16, Math.min(a.card.x, W - card.offsetWidth - 16));
				const cy = Math.max(16, Math.min(a.card.y, H - card.offsetHeight - 16));
				card.style.transform = W >= 768 ? `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)` : '';
			}
			const cap = about.caption as HTMLElement | null;
			if (cap) cap.style.transform = `translate3d(${a.caption.x.toFixed(1)}px, ${a.caption.y.toFixed(1)}px, 0)`;
		}
		const contact = contactCmp.value;
		if (contact && (ui.contact.title || ui.contact.email)) {
			const a = S.contact.anchors(camera, W, H);
			const title = contact.title as HTMLElement | null;
			if (title) title.style.transform = `translate3d(${a.marquee.x.toFixed(1)}px, ${a.marquee.y.toFixed(1)}px, 0)`;
			const email = contact.email as HTMLElement | null;
			if (email) {
				const ew = email.offsetWidth;
				email.style.transform = `translate3d(${clampX(a.email.x, ew).toFixed(1)}px, ${a.email.y.toFixed(1)}px, 0)`;
			}
		}
	}

	// ---------- Bubble mengikuti kepala (style langsung via ref) ----------
	// Main: tangan kanan (yang melambai) di kiri layar → bubble di kanan kepala; tidak muat: kiri kepala, lalu atas.
	// Section lain: di atas kepala dengan ekor ke bawah.
	const bubbleV = new THREE.Vector3();
	let bubbleMode = '';
	function updateBubble() {
		const cmp = bubbleCmp.value;
		const anchor = cmp?.anchor as HTMLElement | null | undefined;
		const placer = cmp?.placer as HTMLElement | null | undefined;
		const bubble = cmp?.bubble as HTMLElement | null | undefined;
		if (!ui.bubble || !anchor || !placer || !bubble) return;
		if (bubbleHold && bubbleMode) return;
		const bw = bubble.offsetWidth;
		const bh = bubble.offsetHeight;
		const M = 12;
		let mode = 'top';
		let s = { x: 0, y: 0 };
		let l = { x: 0, y: 0 };
		// main: di samping kepala (tangan yang melambai di kiri); contact: di samping agar tidak menutupi LET'S TALK
		if ((ui.section === 'main' || ui.section === 'contact') && !ui.transitioning) {
			character.getHeadWorldPosition(bubbleV);
			bubbleV.x += 0.8;
			bubbleV.y += 0.2;
			s = project(bubbleV);
			character.getHeadWorldPosition(bubbleV);
			bubbleV.x -= 0.8;
			bubbleV.y += 0.2;
			l = project(bubbleV);
			if (W >= 640 && s.x + 16 + bw <= W - M) mode = 'side';
			else if (W >= 640 && done.value && l.x - 16 - bw >= M) mode = 'left';
		}
		if (mode !== bubbleMode) {
			placer.dataset.mode = mode;
			bubbleMode = mode;
		}
		if (mode === 'side' || mode === 'left') {
			const p = mode === 'side' ? s : l;
			const y = Math.max(bh + M - 26, p.y);
			anchor.style.transform = `translate3d(${p.x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
			placer.style.transform =
				mode === 'side' ? 'translate(16px, calc(-100% + 26px))' : 'translate(calc(-100% - 16px), calc(-100% + 26px))';
		} else {
			character.getHeadWorldPosition(bubbleV);
			bubbleV.y += ui.section === 'main' ? 0.85 : 1.15;
			const p = project(bubbleV);
			const cx = Math.max(M + bw / 2, Math.min(W - M - bw / 2, p.x));
			const y = Math.max(bh + 14 + M, p.y);
			anchor.style.transform = `translate3d(${p.x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
			const dx = cx - p.x;
			placer.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-100% - 14px))`;
			placer.style.setProperty('--tail-x', `${(bw / 2 - dx).toFixed(1)}px`);
		}
	}
	function updateTyping() {
		if (!ui.bubble || ui.bubble.closing || typed.value >= totalChars.value || bubbleAt < 0) return;
		let time = t - bubbleAt - TYPE_START_DELAY;
		let n = 0;
		for (const line of ui.bubble.lines) {
			const len = line.reduce((m, s) => m + Array.from(s.text).length, 0);
			if (time <= 0) break;
			const dur = len / TYPE_CPS;
			if (time < dur) {
				n += Math.floor(time * TYPE_CPS);
				break;
			}
			n += len;
			time -= dur + TYPE_LINE_PAUSE;
		}
		n = Math.min(totalChars.value, n);
		if (n !== typed.value) typed.value = n; // hanya berubah per karakter, bukan per frame
	}

	// ---------- Loop tunggal ----------
	const clock = new THREE.Clock(false);
	let raf = 0;
	let running = false;
	let inView = true;
	function step(dt: number) {
		t += dt;
		stage.update(dt, t);
		timeline.update(dt);
		director?.update(dt, t);
		updateHover();
		updateLook();
		character.update(dt, t);
		syncSets(dt);
		updateCharKey();
		updateCamera();
		updateTyping();
		updateGreetFlow();
		updateBubble();
		updateAccent();
		updateFx();
		updateSectionOverlays();
		updateWorldOverlay();
		glitch?.update(dt);
		if (portal && (portal.shown || portal.moving)) portal.update(dt, t);
		// glitch pass: saat level 0 memanggil renderer.render biasa
		if (glitch) glitch.render(renderer, scene, camera);
		else renderer.render(scene, camera);
	}
	function frame() {
		raf = requestAnimationFrame(frame);
		step(Math.min(clock.getDelta(), 0.1));
	}
	function renderOnce() {
		if (!running) step(0);
	}
	function syncRunning() {
		const should = inView && document.visibilityState === 'visible';
		if (should && !running) {
			running = true;
			clock.start();
			clock.getDelta();
			raf = requestAnimationFrame(frame);
		} else if (!should && running) {
			running = false;
			cancelAnimationFrame(raf);
			clock.stop();
			world?.sets.products.pauseAll();
		}
	}
	const io = new IntersectionObserver(
		(entries) => {
			inView = entries.some((e) => e.isIntersecting);
			syncRunning();
		},
		{ threshold: 0 },
	);
	io.observe(sectionRef.value);
	document.addEventListener('visibilitychange', onVisibility);

	resize();
	syncRunning();
	// hook untuk test (dev) & perekam video (?capture=1, lihat video/capture.mjs)
	if (import.meta.dev || captureMode) (window as unknown as { __stage: unknown }).__stage = { character, ui, get world() { return world; }, get t() { return t; }, get portal() { return portal; }, get glitch() { return glitch; }, camera };

	// ---------- Bersih-bersih ----------
	cleanup = () => {
		running = false;
		cancelAnimationFrame(raf);
		ro.disconnect();
		io.disconnect();
		document.removeEventListener('visibilitychange', onVisibility);
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerout', onPointerOut);
		window.removeEventListener('popstate', onPopState);
		window.removeEventListener('pageshow', onPageShow);
		document.removeEventListener('visibilitychange', onVisibleReturn);
		window.removeEventListener('keydown', onKey);
		canvas.removeEventListener('pointerdown', onCanvasDown);
		canvas.removeEventListener('pointerup', onCanvasUp);
		canvas.removeEventListener('wheel', onWheel);
		Object.keys(h).forEach((k) => ((h as Record<string, unknown>)[k] = null));
		if (world) {
			world.sets.about.dispose();
			world.sets.projects.dispose();
			world.sets.products.dispose();
			world.sets.contact.dispose();
			world.cat.dispose();
		}
		portal?.dispose();
		glitch?.dispose();
		character.dispose();
		stage.dispose();
		// sisa objek di scene (lampu karakter, riak)
		const geometries = new Set<THREEType.BufferGeometry>();
		const materials = new Set<THREEType.Material>();
		scene.traverse((o) => {
			const m = o as THREEType.Mesh;
			if (m.geometry) geometries.add(m.geometry as THREEType.BufferGeometry);
			const mat = m.material;
			if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => materials.add(x));
			const light = o as THREEType.Light & { dispose?: () => void };
			if (light.isLight) light.dispose?.();
		});
		materials.forEach((mat) => mat.dispose());
		geometries.forEach((g) => g.dispose());
		scene.clear();
		renderer.dispose();
		renderer.forceContextLoss();
		canvas.remove();
		world = null;
		director = null;
	};
});

onBeforeUnmount(() => {
	unmounted = true;
	cleanup?.();
	cleanup = null;
});
</script>

<template>
	<section
		id="stage"
		ref="sectionRef"
		class="sc"
		:data-section="ui.section"
		data-testid="stage-root"
		aria-label="Teguh Rinaldi — 3D portfolio stage"
	>
		<ClientOnly>
			<div ref="canvasHost" class="sc-stage" />

			<!-- garis aksen di dekat tangan yang melambai (opening) -->
			<div ref="accentRef" class="sc-accent" aria-hidden="true">
				<svg viewBox="0 0 60 60" width="84" height="84">
					<path d="M26 40 L6 33" />
					<path d="M33 31 L20 9" />
					<path d="M44 27 L44 4" />
				</svg>
			</div>
			<!-- garis aksen di dekat tangan yang menunjuk -->
			<div ref="pointAccentRef" class="sc-accent sc-fx" aria-hidden="true">
				<svg viewBox="0 0 60 60" width="64" height="64">
					<path d="M22 30 L6 22" />
					<path d="M26 22 L18 6" />
				</svg>
			</div>
			<!-- kucing terinjak: garis aksen + "MEOOW!" -->
			<div ref="catBurstRef" class="sc-burst sc-fx" aria-hidden="true">
				<svg viewBox="0 0 120 70" width="132" height="77">
					<path d="M18 52 L4 36" />
					<path d="M60 40 L60 8" />
					<path d="M102 52 L116 36" />
				</svg>
			</div>
			<div ref="meowRef" class="sc-meow sc-fx" aria-hidden="true"><span>MEOOW!</span></div>
			<!-- kaget -->
			<div ref="alertRef" class="sc-alert sc-fx" aria-hidden="true"><span>!</span></div>

			<Bubble
				ref="bubbleCmp"
				:bubble="ui.bubble"
				:typed="typed"
				:nav-items="DATA.NAV"
				:nav-ready="navReady"
				:current="ui.section"
				:pressed-id="pressedId"
				@nav="(id) => h.nav?.(id)"
				@resume="h.resume?.()"
				:glitch="ui.world.level"
				@hold="holdBubble"
				@world-hover="(on: boolean, kind: 'pointer' | 'focus') => onWorldHover(on, kind)"
			/>

			<AnotherWorldOverlay
				ref="awCmp"
				:world="ui.world"
				:label-text="AW_TEXT.label"
				:loading-text="AW_TEXT.loading"
				:total-cells="AW_TEXT.cells"
				:link="OTHER_WORLD_LINK"
				@opened="h.worldOpened?.()"
				@stay="h.worldStay?.()"
			/>

			<Transition name="sc-back">
				<button v-if="showBack" type="button" class="sc-back" data-testid="about-back" @click="h.back?.()">
					<span aria-hidden="true">←</span> BACK
				</button>
			</Transition>

			<div ref="curtainRef" class="sc-curtain" />

			<Transition name="sc-fade">
				<button v-if="showSkip" type="button" class="sc-skip" data-testid="skip" @click="h.skip?.()">Skip</button>
			</Transition>

			<p v-if="failed" class="sc-fallback">This browser doesn't support WebGL, so the 3D stage can't be shown.</p>
		</ClientOnly>

		<!-- Overlay section: HTML biasa (ikut SSR, tetap di DOM untuk SEO & screen reader) -->
		<AboutCard
			ref="aboutCmp"
			:about="DATA.ABOUT"
			:shown="ui.aboutCard.shown"
			:more="ui.aboutCard.more"
			:instant="ui.aboutCard.instant"
			:caption="ui.caption"
			@more="(o) => h.aboutMore?.(o)"
		/>
		<ProjectCard
			:projects="DATA.PROJECTS"
			:label="DATA.PROJECTS_LABEL"
			:shown="ui.projectCard.shown"
			:index="ui.projectCard.index"
			:instant="ui.projectCard.instant"
			@prev="h.projectStep?.(-1)"
			@next="h.projectStep?.(1)"
		/>
		<ProductPanel
			:products="DATA.PRODUCTS"
			:label="DATA.PRODUCTS_LABEL"
			:title-shown="ui.productsTitle"
			:panel="ui.productPanel"
			:entering="ui.entering"
			@play="(p) => h.product?.('play', p)"
			@hit="h.product?.('hit')"
			@demo="h.product?.('demo')"
			@close="h.product?.('close')"
		/>
		<ContactOverlay
			ref="contactCmp"
			:contact="DATA.CONTACT"
			:state="ui.contact"
			:resume="ui.resume"
			@email="h.email?.()"
		/>
	</section>
</template>

<style scoped>
.sc {
	--sc-accent: #ff6a1a;
	--sc-ink: #f4e6d8;
	position: relative;
	width: 100%;
	height: 100svh;
	min-height: 520px;
	overflow: hidden;
	background: radial-gradient(ellipse 120% 90% at 50% 30%, #120b08 40%, #2a1508);
	font-family: 'Outfit', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
}

.sc-stage {
	position: absolute;
	inset: 0;
}

.sc-stage :deep(.sc-canvas) {
	display: block;
	width: 100%;
	height: 100%;
	touch-action: none;
}

.sc-curtain {
	position: absolute;
	inset: 0;
	z-index: 9;
	background: #070403;
	pointer-events: none;
}

.sc-accent,
.sc-burst,
.sc-meow,
.sc-alert {
	position: absolute;
	left: 0;
	top: 0;
	z-index: 3;
	pointer-events: none;
	will-change: transform;
}

.sc-fx {
	visibility: hidden;
}

.sc-accent {
	opacity: 0;
	transition: opacity 0.25s ease;
	margin: -42px 0 0 -42px;
}

.sc-accent.sc-fx {
	opacity: 1;
	margin: -60px 0 0 -60px;
}

.sc-accent svg,
.sc-burst svg {
	display: block;
	overflow: visible;
	transform-origin: 50% 50%;
}

.sc-accent.sc-fx svg {
	opacity: 0;
	transform-origin: 100% 100%;
}

.sc-accent path,
.sc-burst path {
	stroke: var(--sc-accent);
	stroke-width: 6;
	stroke-linecap: round;
	fill: none;
}

.sc-burst {
	margin: -77px 0 0 -66px;
}

.sc-burst svg {
	opacity: 0;
	transform-origin: 50% 100%;
}

.sc-meow span {
	display: inline-block;
	translate: 0 -100%;
	opacity: 0;
	font-size: clamp(34px, 5vw, 84px);
	font-weight: 700;
	line-height: 1;
	letter-spacing: 0.01em;
	color: var(--sc-accent);
	text-shadow: 0 4px 0 rgba(0, 0, 0, 0.35);
	transform-origin: 30% 100%;
	white-space: nowrap;
}

.sc-alert span {
	display: inline-block;
	opacity: 0;
	translate: -50% -100%;
	font-size: clamp(56px, 7vw, 110px);
	font-weight: 700;
	line-height: 1;
	color: var(--sc-accent);
	text-shadow: 0 4px 0 rgba(0, 0, 0, 0.35);
	transform-origin: 50% 100%;
}

.sc-back {
	position: absolute;
	left: 18px;
	bottom: calc(18px + env(safe-area-inset-bottom, 0px));
	z-index: 5;
	display: inline-flex;
	align-items: center;
	gap: 8px;
	padding: 12px 22px;
	border: 0;
	border-radius: 999px;
	background: var(--sc-accent);
	color: #1a0d05;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 14px;
	font-weight: 500;
	letter-spacing: 0.16em;
	cursor: pointer;
	box-shadow: 0 10px 26px rgba(0, 0, 0, 0.4);
	transition:
		background-color 0.2s,
		transform 0.15s;
}

.sc-back:hover {
	background: #ff8440;
}

.sc-back:active {
	transform: scale(0.95);
}

.sc-back:focus-visible,
.sc-skip:focus-visible {
	outline: 2px solid #fff4e8;
	outline-offset: 3px;
}

.sc-back-enter-active {
	transition:
		opacity 0.45s ease,
		transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.sc-back-leave-active {
	transition:
		opacity 0.25s ease,
		transform 0.25s ease;
}

.sc-back-enter-from,
.sc-back-leave-to {
	opacity: 0;
	transform: translateY(20px);
}

.sc-skip {
	position: absolute;
	right: 18px;
	bottom: calc(18px + env(safe-area-inset-bottom, 0px));
	z-index: 10;
	font: inherit;
	font-size: 14px;
	font-weight: 500;
	color: var(--sc-ink);
	background: rgba(40, 24, 16, 0.72);
	border: 1px solid #5a3520;
	border-radius: 999px;
	padding: 9px 18px;
	cursor: pointer;
	backdrop-filter: blur(8px);
	-webkit-backdrop-filter: blur(8px);
	transition: border-color 0.15s;
}

.sc-skip:hover {
	border-color: var(--sc-accent);
}

.sc-fade-leave-active {
	transition: opacity 0.4s ease;
}

.sc-fade-leave-to {
	opacity: 0;
}

.sc-fallback {
	position: absolute;
	inset: 0;
	display: grid;
	place-items: center;
	padding: 24px;
	margin: 0;
	text-align: center;
	color: var(--sc-ink);
}

/* di HP kartu section menjadi bottom sheet: tombol BACK & Skip naik di atasnya */
@media (max-width: 767px) {
	.sc[data-section='about'] .sc-back {
		bottom: auto;
		top: calc(14px + env(safe-area-inset-top, 0px));
	}
}
</style>

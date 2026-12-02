// Perekam video promo deterministik: build produksi → server statis → Edge/Chrome headless dengan waktu virtual.
// Setiap frame: waktu halaman maju tepat 1/fps (rAF, performance.now, Date.now, timer, animasi CSS/WAAPI, video),
// lalu screenshot dipipa ke ffmpeg per "shot". Hasil: video/out/shots/*.mp4 + manifest.json (dipakai compose.mjs).
//
//   node video/capture.mjs [--clip=N] [--preview] [--no-build] [--browser=<path>]
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CLIPS, OUTRO, VIEWPORT } from './script.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const DIST = join(ROOT, 'dist');
const OUT = join(HERE, 'out');
const SHOTS = join(OUT, 'shots');

// ---------- Opsi ----------
const args = Object.fromEntries(
	process.argv.slice(2).map((a) => {
		const [k, v] = a.replace(/^--/, '').split('=');
		return [k, v ?? true];
	}),
);
const PREVIEW = !!args.preview;
const ONLY_CLIP = args.clip ? Number(args.clip) : null;
const FPS = PREVIEW ? 30 : 60;
const DSF = PREVIEW ? 1 : 1.5; // supersampling, di-downscale lanczos ke ukuran keluaran
const OUT_W = PREVIEW ? 1280 : 1920;
const OUT_H = PREVIEW ? 720 : 1080;
const PORT = 4179;
const TAG = PREVIEW ? 'preview' : 'final';

function findBrowser() {
	if (args.browser) return args.browser;
	const c = [
		process.env.CAPTURE_BROWSER,
		'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
		'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
		'C:/Program Files/Google/Chrome/Application/chrome.exe',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
		'/usr/bin/google-chrome',
		'/usr/bin/chromium',
	].filter(Boolean);
	const hit = c.find((p) => existsSync(p));
	if (!hit) throw new Error('Browser Chromium tidak ditemukan — pakai --browser=<path> atau CAPTURE_BROWSER');
	return hit;
}

// ---------- 1. Build produksi ----------
if (!args['no-build'] || !existsSync(join(DIST, 'index.html'))) {
	console.log('▸ nuxt generate …');
	const r = spawnSync('npx', ['nuxt', 'generate'], { cwd: ROOT, stdio: 'inherit', shell: true });
	if (r.status !== 0) process.exit(r.status ?? 1);
}

// ---------- 2. Server statis (dengan Range, agar video bisa di-seek) ----------
const MIME = {
	'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
	'.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
	'.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2',
	'.woff': 'font/woff', '.ttf': 'font/ttf', '.pdf': 'application/pdf', '.vtt': 'text/vtt', '.glb': 'model/gltf-binary',
};
const server = createServer((req, res) => {
	const url = decodeURIComponent((req.url || '/').split('?')[0]);
	let file = normalize(join(DIST, url));
	if (!file.startsWith(DIST)) return res.writeHead(403).end();
	if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
	if (!existsSync(file)) file = join(DIST, '200.html');
	const size = statSync(file).size;
	const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream';
	const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
	if (range) {
		const start = range[1] ? Number(range[1]) : 0;
		const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
		res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
		createReadStream(file, { start, end }).pipe(res);
	} else {
		res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
		createReadStream(file).pipe(res);
	}
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

// ---------- 3. Shim waktu virtual (berjalan di halaman sebelum skrip situs) ----------
function timeShim() {
	const realNow = performance.now.bind(performance);
	const realDateNow = Date.now.bind(Date);
	const rSetTimeout = window.setTimeout.bind(window);
	const rClearTimeout = window.clearTimeout.bind(window);
	const rSetInterval = window.setInterval.bind(window);
	const rClearInterval = window.clearInterval.bind(window);
	let virtual = false;
	let vt = 0; // ms sejak start()
	let base = 0;
	let dateBase = 0;
	// rAF selalu ditahan: tidak ada frame yang berjalan sampai perekam memanggil tick()
	let rafId = 0;
	const rafs = new Map();
	window.requestAnimationFrame = (cb) => {
		rafs.set(++rafId, cb);
		return rafId;
	};
	window.cancelAnimationFrame = (id) => void rafs.delete(id);
	performance.now = () => (virtual ? base + vt : realNow());
	Date.now = () => (virtual ? dateBase + vt : realDateNow());
	// timer virtual setelah start()
	let tid = 1e7;
	const timers = new Map();
	window.setTimeout = (fn, ms, ...a) => {
		if (!virtual) return rSetTimeout(fn, ms, ...a);
		timers.set(++tid, { at: vt + Math.max(0, Number(ms) || 0), fn, a, every: 0 });
		return tid;
	};
	window.setInterval = (fn, ms, ...a) => {
		if (!virtual) return rSetInterval(fn, ms, ...a);
		const every = Math.max(1, Number(ms) || 0);
		timers.set(++tid, { at: vt + every, fn, a, every });
		return tid;
	};
	window.clearTimeout = (id) => (timers.has(id) ? void timers.delete(id) : rClearTimeout(id));
	window.clearInterval = (id) => (timers.has(id) ? void timers.delete(id) : rClearInterval(id));
	function runTimers() {
		for (let guard = 0; guard < 1000; guard++) {
			let next = null;
			for (const [id, t] of timers) if (t.at <= vt && (!next || t.at < next[1].at)) next = [id, t];
			if (!next) return;
			const [id, t] = next;
			if (t.every) t.at += t.every;
			else timers.delete(id);
			try {
				typeof t.fn === 'function' ? t.fn(...t.a) : (0, eval)(String(t.fn));
			} catch (e) {
				console.error(e);
			}
		}
	}
	// video: diputar dengan seek per frame (bukan waktu nyata)
	const MP = HTMLMediaElement.prototype;
	const realPlay = MP.play;
	const realPause = MP.pause;
	const pausedDesc = Object.getOwnPropertyDescriptor(MP, 'paused');
	const vids = new Set();
	MP.play = function () {
		if (!virtual) return realPlay.call(this);
		if (!this.__vp) {
			this.__vp = true;
			this.__v0 = vt;
			this.__off = this.currentTime || 0;
			vids.add(this);
		}
		return Promise.resolve();
	};
	MP.pause = function () {
		if (this.__vp !== undefined) {
			if (this.__vp) this.__off = this.currentTime;
			this.__vp = false;
			return;
		}
		return realPause.call(this);
	};
	Object.defineProperty(MP, 'paused', {
		configurable: true,
		get() {
			return this.__vp !== undefined ? !this.__vp : pausedDesc.get.call(this);
		},
	});
	// three.js VideoTexture: tanpa rVFC → tekstur diperbarui tiap render
	try {
		delete HTMLVideoElement.prototype.requestVideoFrameCallback;
	} catch {
		/* abaikan */
	}
	const waitEvt = (el, ev, ms) =>
		new Promise((res) => {
			const done = () => {
				el.removeEventListener(ev, done);
				res();
			};
			el.addEventListener(ev, done);
			rSetTimeout(done, ms);
		});
	async function seekVideos() {
		const list = [...vids].filter((v) => v.__vp && v.isConnected !== undefined);
		for (const v of list) if (v.readyState < 2) await waitEvt(v, 'loadeddata', 4000);
		await Promise.all(
			list.map((v) => {
				if (!(v.duration > 0)) return null;
				const target = (v.__off + (vt - v.__v0) / 1000) % v.duration;
				if (Math.abs(v.currentTime - target) < 1e-4) return null;
				const p = waitEvt(v, 'seeked', 2000);
				v.currentTime = target;
				return p;
			}),
		);
	}
	// animasi CSS / WAAPI: dijeda lalu di-seek ke waktu virtual (dimulai saat pertama terlihat)
	const starts = new WeakMap();
	function seekAnimations() {
		for (const a of document.getAnimations()) {
			let s = starts.get(a);
			if (s === undefined) {
				s = vt - (a.currentTime && a.playState === 'running' ? 0 : 0);
				starts.set(a, s);
			}
			if (a.playState !== 'paused') a.pause();
			const rate = a.playbackRate || 1;
			a.currentTime = (vt - s) * rate;
		}
	}
	window.__cap = {
		start() {
			base = realNow();
			dateBase = realDateNow();
			vt = 0;
			virtual = true;
			seekAnimations();
		},
		async tick(ms) {
			vt += ms;
			runTimers();
			const list = [...rafs.values()];
			rafs.clear();
			const ts = base + vt;
			for (const cb of list) {
				try {
					cb(ts);
				} catch (e) {
					console.error(e);
				}
			}
			await Promise.resolve();
			await new Promise((r) => rSetTimeout(r, 0)); // flush microtask Vue + layout
			seekAnimations();
			await seekVideos();
			seekAnimations();
			return vt;
		},
		get vt() {
			return vt;
		},
	};
}

// ---------- 4. Browser ----------
const browser = await puppeteer.launch({
	executablePath: findBrowser(),
	headless: 'new',
	args: [
		'--enable-webgl',
		'--ignore-gpu-blocklist',
		...(process.platform === 'win32' ? ['--use-angle=d3d11'] : ['--use-gl=angle']),
		'--hide-scrollbars',
		'--mute-audio',
		'--autoplay-policy=no-user-gesture-required',
		'--disable-background-timer-throttling',
		'--disable-renderer-backgrounding',
		'--disable-backgrounding-occluded-windows',
		'--font-render-hinting=none',
	],
});
const page = await browser.newPage();
await page.setViewport({ width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: DSF });
const cdp = await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
	if (m.type() === 'error') errors.push('console: ' + m.text());
});
// navigasi keluar dari situs tidak dijalankan (cadangan selain no-op di mode capture)
await page.setRequestInterception(true);
page.on('request', (r) => {
	const u = r.url();
	if (r.isNavigationRequest() && r.frame() === page.mainFrame() && !u.startsWith(`http://127.0.0.1:${PORT}`)) r.abort('aborted');
	else r.continue();
});
await page.evaluateOnNewDocument(timeShim);
await page.evaluateOnNewDocument(readFileSync(join(HERE, 'cursor-overlay.js'), 'utf8'));
await page.evaluateOnNewDocument(() => {
	try {
		sessionStorage.removeItem('opening-hero:played');
		localStorage.removeItem('anotherWorldReturn');
	} catch {
		/* abaikan */
	}
});

console.log(`▸ membuka situs (${VIEWPORT.width}×${VIEWPORT.height} @${DSF}x → ${OUT_W}×${OUT_H} ${FPS}fps)`);
await page.goto(`http://127.0.0.1:${PORT}/?capture=1`, { waitUntil: 'networkidle0', timeout: 120000 });
// tunggu (waktu nyata) panggung opening & font siap sebelum waktu virtual berjalan
await page.waitForFunction(() => window.__stage && document.fonts.status === 'loaded', { polling: 200, timeout: 120000 });
await new Promise((r) => setTimeout(r, 1500));
await page.evaluate(() => {
	window.__overlay.ensure();
	window.__cap.start();
});

// ---------- 5. Frame, shot, ffmpeg ----------
mkdirSync(SHOTS, { recursive: true });
const manifestPath = join(SHOTS, `manifest-${TAG}.json`);
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { fps: FPS, width: OUT_W, height: OUT_H, shots: [] };
let enc = null; // { proc, file, frames, clip, name }
let frameNo = 0;
let renderMs = 0;
let shotMs = 0;
let shotFrames = 0;
let currentClip = 0;
const recordClip = (clip) => ONLY_CLIP == null || ONLY_CLIP === clip;

function openShot(name) {
	closeShot();
	if (!recordClip(currentClip)) return;
	const file = join(SHOTS, `${TAG}-c${currentClip}-${name}.mp4`);
	const proc = spawn('ffmpeg', [
		'-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
		'-vf', `scale=${OUT_W}:${OUT_H}:flags=lanczos:out_range=tv,format=yuv420p`,
		'-c:v', 'libx264', '-preset', 'medium', '-crf', '10', '-r', String(FPS), file,
	], { stdio: ['pipe', 'inherit', 'inherit'] });
	const done = new Promise((r) => proc.on('close', r));
	enc = { proc, file, frames: 0, clip: currentClip, name, done };
}
const pending = [];
function closeShot() {
	if (!enc) return;
	const e = enc;
	enc = null;
	e.proc.stdin.end();
	pending.push(e.done);
	manifest.shots = manifest.shots.filter((s) => !(s.clip === e.clip && s.name === e.name));
	manifest.shots.push({ clip: e.clip, name: e.name, file: e.file.replace(OUT + '\\', '').replace(OUT + '/', ''), frames: e.frames, seconds: +(e.frames / FPS).toFixed(3) });
}

const DT = 1000 / FPS;
async function frame() {
	const t0 = performance.now();
	await page.evaluate((dt) => window.__cap.tick(dt), DT);
	renderMs += performance.now() - t0;
	frameNo++;
	if (enc) {
		const t1 = performance.now();
		const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true });
		shotMs += performance.now() - t1;
		shotFrames++;
		const buf = Buffer.from(data, 'base64');
		if (!enc.proc.stdin.write(buf)) await new Promise((r) => enc.proc.stdin.once('drain', r));
		enc.frames++;
	}
}

// ---------- 6. Kursor palsu (bezier) & aksi ----------
const cur = { x: VIEWPORT.width * 0.62, y: VIEWPORT.height * 0.72, shown: false };
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
async function placeCursor() {
	await page.evaluate((x, y, s) => window.__overlay.cursorAt(x, y, s), cur.x, cur.y, cur.shown);
}
async function resolveTarget(target) {
	if (typeof target === 'function') return target(api);
	if (target.sel) {
		const box = await page.evaluate((sel) => {
			const el = document.querySelector(sel);
			if (!el) return null;
			const r = el.getBoundingClientRect();
			return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
		}, target.sel);
		if (!box) throw new Error('elemen tidak ditemukan: ' + target.sel);
		return { x: box.x + (target.dx || 0), y: box.y + (target.dy || 0) };
	}
	if (target.world) {
		const p = await page.evaluate(target.world);
		return { x: p[0] + (target.dx || 0), y: p[1] + (target.dy || 0) };
	}
	return { x: target.x, y: target.y };
}
const api = {
	page,
	get vt() {
		return frameNo * DT;
	},
	clip(n) {
		closeShot();
		currentClip = n;
		// clip yang direkam ulang: shot lamanya dibuang dari manifest
		if (recordClip(n)) manifest.shots = manifest.shots.filter((s) => s.clip !== n);
	},
	shot: (name) => openShot(name),
	cut: () => closeShot(),
	async wait(sec) {
		const n = Math.round(sec * FPS);
		for (let i = 0; i < n; i++) await frame();
	},
	async until(pred, { max = 30, arg } = {}) {
		for (let i = 0; i < max * FPS; i++) {
			if (await page.evaluate(pred, arg)) return true;
			await frame();
		}
		throw new Error('until timeout: ' + String(pred).slice(0, 120));
	},
	// menunggu dalam waktu nyata TANPA memajukan waktu virtual (mis. dunia 3D dimuat setelah opening)
	async settle(pred, max = 90) {
		await page.waitForFunction(pred, { polling: 100, timeout: max * 1000 });
	},
	showCursor(on = true) {
		cur.shown = on;
		return placeCursor();
	},
	async moveTo(target, dur = 0.8, { arc = 0.18 } = {}) {
		const to = await resolveTarget(target);
		const from = { x: cur.x, y: cur.y };
		const dx = to.x - from.x;
		const dy = to.y - from.y;
		// kontrol bezier: lengkung halus tegak lurus arah gerak (seperti tangan manusia)
		const c1 = { x: from.x + dx * 0.25 - dy * arc, y: from.y + dy * 0.25 + dx * arc };
		const c2 = { x: from.x + dx * 0.8 - dy * arc * 0.4, y: from.y + dy * 0.8 + dx * arc * 0.4 };
		const n = Math.max(1, Math.round(dur * FPS));
		const live = typeof target !== 'function' && !target.x;
		for (let i = 1; i <= n; i++) {
			const u = ease(i / n);
			// target bergerak (bubble/objek 3D): koreksi titik akhir mengikuti posisi terkini
			if (live && (i % 3 === 0 || i === n)) {
				const now = await resolveTarget(target);
				const k = i / n;
				to.x += (now.x - to.x) * Math.min(1, 0.35 + k);
				to.y += (now.y - to.y) * Math.min(1, 0.35 + k);
			}
			const a = (1 - u) ** 3;
			const b = 3 * (1 - u) ** 2 * u;
			const c = 3 * (1 - u) * u * u;
			const d = u ** 3;
			cur.x = a * from.x + b * c1.x + c * c2.x + d * to.x;
			cur.y = a * from.y + b * c1.y + c * c2.y + d * to.y;
			await page.mouse.move(cur.x, cur.y);
			await placeCursor();
			await frame();
		}
	},
	async click({ hold = 0.08 } = {}) {
		await page.evaluate(() => window.__overlay.cursorDown(true));
		await page.mouse.down();
		await api.wait(hold);
		await page.mouse.up();
		await page.evaluate((x, y) => {
			window.__overlay.cursorDown(false);
			window.__overlay.ripple(x, y);
		}, cur.x, cur.y);
		await frame();
	},
	async drag(dx, dur = 0.9) {
		await page.evaluate(() => window.__overlay.cursorDown(true));
		await page.mouse.down();
		await frame();
		const from = { x: cur.x, y: cur.y };
		const n = Math.max(1, Math.round(dur * FPS));
		for (let i = 1; i <= n; i++) {
			const u = ease(i / n);
			cur.x = from.x + dx * u;
			cur.y = from.y + Math.sin(u * Math.PI) * -10;
			await page.mouse.move(cur.x, cur.y);
			await placeCursor();
			await frame();
		}
		await page.mouse.up();
		await page.evaluate(() => window.__overlay.cursorDown(false));
		await frame();
	},
	async key(k) {
		await page.keyboard.press(k);
		await frame();
	},
	async lower(index, html, hold) {
		await page.evaluate((i, h, ms) => window.__overlay.lowerThird(i, h, ms), index, html, hold ? hold * 1000 : undefined);
	},
	async outro() {
		await page.evaluate((o) => window.__overlay.outro(o), OUTRO);
	},
};

// ---------- 7. Jalankan naskah ----------
const t0 = Date.now();
try {
	for (const clip of CLIPS) {
		api.clip(clip.n);
		console.log(`▸ clip ${clip.n} — ${clip.title}${recordClip(clip.n) ? '' : ' (dilewati, tanpa rekam)'}`);
		await clip.run(api);
		closeShot();
		if (ONLY_CLIP != null && clip.n >= ONLY_CLIP) break;
	}
	if (OUTRO.enabled !== false && (ONLY_CLIP == null || ONLY_CLIP === OUTRO.clip)) {
		api.clip(OUTRO.clip);
		openShot('outro');
		await api.outro();
		await api.wait(OUTRO.seconds);
		closeShot();
	}
} catch (e) {
	console.error('✖', e);
	await page.screenshot({ path: join(OUT, 'capture-error.png') }).catch(() => {});
	process.exitCode = 1;
} finally {
	closeShot();
	await Promise.all(pending);
	manifest.shots.sort((a, b) => a.clip - b.clip || 0);
	writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
	const realS = (Date.now() - t0) / 1000;
	const stats = {
		frames: frameNo,
		recordedFrames: shotFrames,
		avgTickMs: +(renderMs / Math.max(1, frameNo)).toFixed(1),
		avgScreenshotMs: +(shotMs / Math.max(1, shotFrames)).toFixed(1),
		realSeconds: +realS.toFixed(1),
	};
	console.log('▸ statistik', JSON.stringify(stats));
	writeFileSync(join(OUT, `capture-stats-${TAG}.json`), JSON.stringify({ ...stats, errors }, null, 2));
	if (errors.length) console.log('▸ error halaman:\n  ' + errors.join('\n  '));
	await browser.close();
	server.close();
}

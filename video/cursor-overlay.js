// Overlay perekaman yang disuntikkan ke halaman (hanya saat capture, lewat video/capture.mjs):
// kursor palsu + riak klik oranye, lower-third, dan kartu outro. Semua animasi memakai CSS / Web Animations,
// sehingga ikut dikendalikan waktu virtual perekam (document.getAnimations() di-seek per frame).
(() => {
	const ORANGE = '#ff6a1a';
	const CREAM = '#f2f2f2';
	const COPPER = '#c9864a';

	const css = `
	html, body { scrollbar-width: none !important; }
	html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
	.sc-skip, nuxt-devtools-frame, #nuxt-devtools-container { display: none !important; }
	* { cursor: none !important; }
	#cap-layer { position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; font-family: 'Outfit', system-ui, sans-serif; }
	#cap-cursor { position: absolute; left: 0; top: 0; width: 30px; height: 30px; will-change: transform; filter: drop-shadow(0 3px 6px rgba(0,0,0,.45)); }
	#cap-cursor svg { display: block; transition: transform .12s ease-out; transform-origin: 6px 4px; }
	#cap-cursor.is-down svg { transform: scale(.86); }
	.cap-ripple { position: absolute; width: 18px; height: 18px; margin: -9px 0 0 -9px; border-radius: 50%; border: 2.5px solid ${ORANGE}; box-shadow: 0 0 14px rgba(255,106,26,.6); }
	.cap-dot { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: ${ORANGE}; }

	#cap-lt { position: absolute; left: 56px; bottom: 58px; display: flex; align-items: stretch; gap: 0; }
	.cap-lt-bar { width: 5px; border-radius: 3px; background: ${ORANGE}; box-shadow: 0 0 18px rgba(255,106,26,.55); transform-origin: 50% 100%; }
	.cap-lt-body { margin-left: 14px; padding: 12px 22px 13px 18px; border-radius: 14px; background: rgba(16, 10, 7, .78); border: 1px solid rgba(201,134,74,.28); backdrop-filter: blur(6px); overflow: hidden; }
	.cap-lt-index { display: block; font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 12.5px; letter-spacing: .24em; color: ${COPPER}; margin-bottom: 4px; }
	.cap-lt-text { display: block; font-size: 30px; font-weight: 600; letter-spacing: -.01em; color: ${CREAM}; white-space: nowrap; }
	.cap-lt-text em { font-style: normal; color: ${ORANGE}; }

	#cap-outro { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; text-align: center;
		background: radial-gradient(ellipse 70% 60% at 50% 45%, #2a160c 0%, #120a06 55%, #060302 100%); color: ${CREAM}; }
	#cap-outro .o-ring { position: absolute; left: 50%; top: 45%; width: 560px; height: 560px; margin: -280px 0 0 -280px; border-radius: 50%;
		border: 1.5px dashed rgba(255,106,26,.28); }
	#cap-outro .o-ring.r2 { width: 760px; height: 760px; margin: -380px 0 0 -380px; border: 1px solid rgba(201,134,74,.14); }
	#cap-outro .o-kicker { font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 15px; letter-spacing: .34em; color: ${COPPER}; margin: 0 0 18px; }
	#cap-outro .o-name { font-size: 112px; font-weight: 700; letter-spacing: -.035em; line-height: .95; margin: 0; }
	#cap-outro .o-role { font-size: 40px; font-weight: 600; color: ${ORANGE}; margin: 18px 0 0; letter-spacing: -.01em; }
	#cap-outro .o-url { margin: 44px 0 0; padding: 14px 30px; border-radius: 999px; border: 1.5px solid ${ORANGE}; font-family: 'JetBrains Mono', ui-monospace, monospace;
		font-size: 24px; letter-spacing: .04em; color: ${CREAM}; background: rgba(255,106,26,.08); box-shadow: 0 0 30px rgba(255,106,26,.25); }
	#cap-outro .o-built { margin: 30px 0 0; font-size: 18px; color: rgba(242,242,242,.6); letter-spacing: .02em; }
	#cap-outro .o-built b { color: ${CREAM}; font-weight: 600; }
	`;

	const ARROW = `<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
		<path d="M5 3 L5 24 L10.6 18.9 L14.4 27.2 L18.2 25.5 L14.5 17.4 L22 17.2 Z" fill="${CREAM}" stroke="#140c08" stroke-width="1.8" stroke-linejoin="round"/>
		<circle cx="5.4" cy="3.6" r="1.3" fill="${ORANGE}"/></svg>`;

	let layer = null;
	let cursor = null;
	function ensure() {
		if (layer) return layer;
		const style = document.createElement('style');
		style.id = 'cap-style';
		style.textContent = css;
		document.head.appendChild(style);
		layer = document.createElement('div');
		layer.id = 'cap-layer';
		cursor = document.createElement('div');
		cursor.id = 'cap-cursor';
		cursor.innerHTML = ARROW;
		cursor.style.opacity = '0';
		layer.appendChild(cursor);
		document.body.appendChild(layer);
		return layer;
	}

	const api = {
		ensure,
		cursorAt(x, y, visible = true) {
			ensure();
			// ujung panah (5,3) tepat di titik kursor
			cursor.style.transform = `translate3d(${(x - 5).toFixed(2)}px, ${(y - 3).toFixed(2)}px, 0)`;
			cursor.style.opacity = visible ? '1' : '0';
		},
		cursorDown(on) {
			ensure();
			cursor.classList.toggle('is-down', !!on);
		},
		ripple(x, y) {
			ensure();
			const r = document.createElement('div');
			r.className = 'cap-ripple';
			r.style.left = `${x}px`;
			r.style.top = `${y}px`;
			const d = document.createElement('div');
			d.className = 'cap-dot';
			d.style.left = `${x}px`;
			d.style.top = `${y}px`;
			layer.insertBefore(r, cursor);
			layer.insertBefore(d, cursor);
			r.animate(
				[
					{ transform: 'scale(.4)', opacity: 1 },
					{ transform: 'scale(3.6)', opacity: 0 },
				],
				{ duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
			).onfinish = () => r.remove();
			d.animate(
				[
					{ transform: 'scale(1)', opacity: 0.95 },
					{ transform: 'scale(.2)', opacity: 0 },
				],
				{ duration: 380, easing: 'ease-out', fill: 'forwards' },
			).onfinish = () => d.remove();
		},
		// lower-third: index "01 / 07" + kalimat (bagian dalam <em> berwarna oranye)
		lowerThird(index, html, holdMs = 3200) {
			ensure();
			api.clearLowerThird();
			const el = document.createElement('div');
			el.id = 'cap-lt';
			el.innerHTML = `<span class="cap-lt-bar"></span><span class="cap-lt-body"><span class="cap-lt-index">${index}</span><span class="cap-lt-text">${html}</span></span>`;
			layer.insertBefore(el, cursor);
			const bar = el.querySelector('.cap-lt-bar');
			const body = el.querySelector('.cap-lt-body');
			const ease = 'cubic-bezier(.22,1,.36,1)';
			bar.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 380, easing: ease, fill: 'both' });
			body.animate(
				[
					{ opacity: 0, transform: 'translateX(-26px)', clipPath: 'inset(0 100% 0 0 round 14px)' },
					{ opacity: 1, transform: 'none', clipPath: 'inset(0 0% 0 0 round 14px)' },
				],
				{ duration: 620, delay: 120, easing: ease, fill: 'both' },
			);
			const out = holdMs + 740;
			el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px)' }], {
				duration: 420,
				delay: out,
				easing: 'ease-in',
				fill: 'forwards',
			}).onfinish = () => el.remove();
		},
		clearLowerThird() {
			document.getElementById('cap-lt')?.remove();
		},
		outro({ name, role, url, built }) {
			ensure();
			api.clearLowerThird();
			cursor.style.opacity = '0';
			const el = document.createElement('div');
			el.id = 'cap-outro';
			el.innerHTML = `<span class="o-ring r2"></span><span class="o-ring"></span>
				<p class="o-kicker">PORTFOLIO</p>
				<h1 class="o-name">${name}</h1>
				<p class="o-role">${role}</p>
				<p class="o-url">${url}</p>
				<p class="o-built">${built}</p>`;
			layer.appendChild(el);
			const ease = 'cubic-bezier(.22,1,.36,1)';
			el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out', fill: 'both' });
			const rise = (sel, delay, dy = 22) =>
				el.querySelector(sel).animate(
					[
						{ opacity: 0, transform: `translateY(${dy}px)` },
						{ opacity: 1, transform: 'none' },
					],
					{ duration: 760, delay, easing: ease, fill: 'both' },
				);
			rise('.o-kicker', 200, 12);
			rise('.o-name', 300);
			rise('.o-role', 480);
			rise('.o-url', 700);
			rise('.o-built', 900, 12);
			el.querySelectorAll('.o-ring').forEach((r, i) =>
				r.animate(
					[
						{ opacity: 0, transform: 'scale(.82) rotate(0deg)' },
						{ opacity: 1, transform: `scale(1) rotate(${i ? -24 : 36}deg)` },
					],
					{ duration: 5200, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' },
				),
			);
		},
	};
	window.__overlay = api;
})();

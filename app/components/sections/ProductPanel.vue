<script setup lang="ts">
// Overlay Products: judul section (kiri atas), panel produk yang difokus, dan layar penutup saat LIVE DEMO.
type Product = { name: string; title: string; link: string | null; demoLabel?: string };

const props = defineProps<{
	products: Product[];
	label: string;
	titleShown: boolean;
	panel: { index: number; playing: boolean };
	entering: { index: number; color: string; link: string | null; phase: string } | null;
}>();
const emit = defineEmits<{
	(e: 'play', play: boolean): void;
	(e: 'hit'): void;
	(e: 'demo'): void;
	(e: 'close'): void;
}>();

const product = () => props.products[props.panel.index];
</script>

<template>
	<div class="pp-title" :class="{ 'is-shown': titleShown && panel.index < 0 }" data-testid="products-title">
		<p class="pp-label">{{ label }}</p>
		<h2 class="pp-heading">PRODUCTS</h2>
		<!-- daftar produk tetap di DOM (SEO & screen reader) -->
		<ul class="pp-sr">
			<li v-for="p in products" :key="p.name"><a v-if="p.link" :href="p.link" target="_blank" rel="noopener" tabindex="-1">{{ p.title }}</a></li>
		</ul>
	</div>

	<Transition name="pp-panel">
		<section v-if="panel.index >= 0 && product()" :key="panel.index" class="pp-panel" aria-labelledby="product-name" data-testid="product-panel">
			<button type="button" class="pp-close" aria-label="Back to the TV wall" @click="emit('close')">✕</button>
			<p class="pp-num">CHANNEL {{ String(panel.index + 1).padStart(2, '0') }}</p>
			<h3 id="product-name" class="pp-name">{{ product()!.name }}</h3>
			<p class="pp-desc">{{ product()!.title }}</p>
			<div class="pp-actions">
				<button type="button" class="pp-btn" data-testid="product-play" @click="emit('play', !panel.playing)">
					{{ panel.playing ? 'PAUSE ❚❚' : 'PLAY ME ▶' }}
				</button>
				<button type="button" class="pp-btn" data-testid="product-hit" @click="emit('hit')">HIT ME</button>
				<button type="button" class="pp-btn pp-btn--accent" :disabled="!product()!.link" data-testid="product-demo" @click="emit('demo')">
					{{ product()!.demoLabel ?? 'LIVE DEMO' }} ↗
				</button>
			</div>
		</section>
	</Transition>

	<!-- LIVE DEMO: layar tertutup warna layar TV -->
	<Transition name="pp-cover">
		<div
			v-if="entering && entering.phase === 'covered'"
			class="pp-cover"
			:style="{ background: entering.color }"
			data-testid="product-cover"
		>
			<a
				v-if="entering.link"
				class="pp-cover-chip"
				:href="entering.link"
				target="_blank"
				rel="noopener"
			>OPEN {{ products[entering.index]?.demoLabel ?? 'LIVE DEMO' }} ↗</a>
		</div>
	</Transition>
</template>

<style scoped>
.pp-title {
	position: absolute;
	left: clamp(16px, 4vw, 64px);
	top: clamp(16px, 6vh, 64px);
	z-index: 3;
	color: #f2f2f2;
	pointer-events: none;
	opacity: 0;
	transform: translateY(-14px);
	transition:
		opacity 0.4s ease,
		transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}

.pp-title.is-shown {
	opacity: 1;
	transform: none;
}

.pp-label {
	margin: 0 0 6px;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11px;
	letter-spacing: 0.22em;
	color: #ff6a1a;
}

.pp-heading {
	margin: 0;
	font-family: 'Outfit', system-ui, sans-serif;
	font-size: clamp(30px, 3.6vw, 56px);
	font-weight: 700;
	line-height: 0.9;
	letter-spacing: -0.02em;
}

.pp-sr {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip: rect(0 0 0 0);
	white-space: nowrap;
	margin: 0;
	padding: 0;
}

.pp-panel {
	position: absolute;
	left: clamp(16px, 4vw, 64px);
	bottom: clamp(16px, 7vh, 72px);
	z-index: 4;
	width: min(360px, calc(100vw - 32px));
	padding: 18px 20px;
	border-radius: 22px;
	background: rgba(24, 15, 11, 0.9);
	border: 1.5px solid rgba(201, 134, 74, 0.42);
	box-shadow: 0 18px 44px rgba(0, 0, 0, 0.45);
	color: #f2f2f2;
	font-family: 'Outfit', system-ui, sans-serif;
}

.pp-close {
	position: absolute;
	right: 12px;
	top: 12px;
	width: 30px;
	height: 30px;
	border-radius: 50%;
	border: 1px solid rgba(242, 242, 242, 0.25);
	background: transparent;
	color: #f2f2f2;
	cursor: pointer;
}

.pp-close:focus-visible,
.pp-btn:focus-visible {
	outline: 2px solid #ff6a1a;
	outline-offset: 2px;
}

.pp-num {
	margin: 0 0 6px;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11px;
	letter-spacing: 0.2em;
	color: #b9a796;
}

.pp-name {
	margin: 0;
	font-size: clamp(26px, 2.6vw, 38px);
	font-weight: 700;
	line-height: 1;
	color: #ff6a1a;
}

.pp-desc {
	margin: 8px 0 0;
	font-family: 'Manrope', system-ui, sans-serif;
	font-size: 13.5px;
	line-height: 1.5;
	color: #c9c0b8;
}

.pp-actions {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin-top: 14px;
}

.pp-btn {
	padding: 9px 14px;
	border-radius: 999px;
	border: 1px solid rgba(255, 106, 26, 0.5);
	background: transparent;
	color: #f2f2f2;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11.5px;
	letter-spacing: 0.14em;
	cursor: pointer;
	transition:
		background-color 0.2s,
		color 0.2s;
}

.pp-btn:hover {
	background: rgba(255, 106, 26, 0.16);
}

.pp-btn--accent {
	background: #ff6a1a;
	border-color: #ff6a1a;
	color: #1a100a;
}

.pp-btn--accent:hover {
	background: #ff8440;
}

.pp-btn:disabled {
	opacity: 0.45;
	cursor: not-allowed;
}

.pp-panel-enter-active,
.pp-panel-leave-active {
	transition:
		opacity 0.3s ease,
		transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.pp-panel-enter-from,
.pp-panel-leave-to {
	opacity: 0;
	transform: translateY(18px);
}

.pp-cover {
	position: absolute;
	inset: 0;
	z-index: 8;
	display: grid;
	place-items: center;
}

.pp-cover-chip {
	padding: 12px 20px;
	border-radius: 999px;
	background: #f2f2f2;
	color: #1a100a;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 13px;
	letter-spacing: 0.16em;
	text-decoration: none;
	box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
}

.pp-cover-chip:focus-visible {
	outline: 2px solid #ff6a1a;
	outline-offset: 3px;
}

.pp-cover-enter-active,
.pp-cover-leave-active {
	transition: opacity 0.35s ease;
}

.pp-cover-enter-from,
.pp-cover-leave-to {
	opacity: 0;
}

@media (max-width: 767px) {
	.pp-panel {
		left: 0;
		right: 0;
		bottom: 0;
		width: auto;
		padding: 16px 18px calc(16px + env(safe-area-inset-bottom, 0px));
		border-radius: 22px 22px 0 0;
		border-width: 1.5px 0 0;
	}

	.pp-title {
		top: 14px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.pp-title,
	.pp-panel-enter-active,
	.pp-panel-leave-active,
	.pp-cover-enter-active,
	.pp-cover-leave-active {
		transition: none;
	}
}
</style>

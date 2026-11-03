<script setup lang="ts">
// Overlay HTML scene "Move to Another World": bisikan kecil di dekat kepala ("Huh?", "Phew…"), label "oddlyrinaldi"
// di atas TV portal, bubble yang keluar dari TV, dan layar loading (pita film 10 sel). Posisi elemen yang mengikuti
// objek 3D diatur StageCanvas setiap frame lewat ref yang di-expose.
import { ref } from 'vue';

type WorldUi = {
	level: number;
	whisper: { id: number; text: string } | null;
	label: boolean;
	tvBubble: { id: number; text: string } | null;
	cover: boolean;
	cells: number;
	showLink: boolean;
	dim: number;
	await: boolean;
};
defineProps<{ world: WorldUi; labelText: string; loadingText: string; totalCells: number; link: string }>();
const emit = defineEmits<{ (e: 'opened'): void; (e: 'stay'): void }>();

const whisperRef = ref<HTMLElement | null>(null);
const labelRef = ref<HTMLElement | null>(null);
const tvBubbleRef = ref<HTMLElement | null>(null);
defineExpose({ whisper: whisperRef, label: labelRef, tvBubble: tvBubbleRef });
</script>

<template>
	<div class="aw" aria-hidden="false">
		<!-- reduced motion: tanpa shader glitch, cukup peredupan halus -->
		<div class="aw-dim" :style="{ opacity: world.dim }" aria-hidden="true" />

		<div ref="whisperRef" class="aw-whisper" :class="{ 'is-shown': !!world.whisper }" aria-live="polite">
			<span v-if="world.whisper" :key="world.whisper.id" class="aw-whisper-bubble">{{ world.whisper.text }}</span>
		</div>

		<div ref="labelRef" class="aw-label" :class="{ 'is-shown': world.label }" aria-hidden="true">
			<span>{{ labelText }}</span>
		</div>

		<div ref="tvBubbleRef" class="aw-tvbubble" :class="{ 'is-shown': !!world.tvBubble }" aria-live="polite">
			<p v-if="world.tvBubble" :key="world.tvBubble.id" class="aw-tvbubble-inner">{{ world.tvBubble.text }}</p>
		</div>

		<Transition name="aw-cover">
			<div v-if="world.cover" class="aw-cover" role="status" aria-live="polite" data-testid="aw-cover">
				<p class="aw-loading">{{ world.await ? 'THE PORTAL IS OPEN' : loadingText }}</p>
				<div class="aw-film" aria-hidden="true">
					<span v-for="i in totalCells" :key="i" class="aw-cell" :class="{ 'is-on': i <= world.cells }" />
				</div>
				<!-- browser memblokir tab baru otomatis → pengguna membuka lewat tautan (tab baru), atau tetap di panggung -->
				<a
					v-if="world.await"
					class="aw-dest is-shown is-link"
					:href="link"
					target="_blank"
					rel="noopener"
					data-testid="aw-open"
					@click="emit('opened')"
				>{{ labelText }} <span aria-hidden="true">↗</span></a>
				<p v-else class="aw-dest" :class="{ 'is-shown': world.showLink }">{{ labelText }} <span aria-hidden="true">↗</span></p>
				<p v-if="world.await" class="aw-hint">Opens in a new tab</p>
				<button v-if="world.await" type="button" class="aw-stay" data-testid="aw-stay" @click="emit('stay')">← Stay on the stage</button>
			</div>
		</Transition>
	</div>
</template>

<style scoped>
.aw {
	position: absolute;
	inset: 0;
	z-index: 8;
	pointer-events: none;
}

.aw-dim {
	position: absolute;
	inset: 0;
	background: #050302;
	transition: opacity 0.4s ease;
}

.aw-whisper,
.aw-label,
.aw-tvbubble {
	position: absolute;
	left: 0;
	top: 0;
	will-change: transform;
	visibility: hidden;
}

.aw-whisper.is-shown,
.aw-label.is-shown,
.aw-tvbubble.is-shown {
	visibility: visible;
}

.aw-whisper-bubble {
	display: inline-block;
	translate: -100% -100%;
	padding: 7px 13px;
	border-radius: 14px 14px 4px 14px;
	background: #f2ede4;
	color: #1a100a;
	font-family: 'Outfit', system-ui, sans-serif;
	font-size: 14px;
	font-weight: 600;
	white-space: nowrap;
	box-shadow: 0 8px 22px rgba(0, 0, 0, 0.4);
	animation: aw-pop 0.32s cubic-bezier(0.34, 1.56, 0.64, 1) both;
	transform-origin: 100% 100%;
}

.aw-label span {
	display: inline-block;
	translate: -50% -100%;
	padding: 6px 14px;
	border-radius: 999px;
	background: rgba(24, 15, 11, 0.9);
	border: 1.5px solid #ff6a1a;
	color: #ff6a1a;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 13px;
	letter-spacing: 0.18em;
	box-shadow: 0 0 18px rgba(255, 106, 26, 0.25);
	opacity: 0;
	transform: translateY(8px);
	transition:
		opacity 0.4s ease,
		transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

.aw-label.is-shown span {
	opacity: 1;
	transform: none;
}

/* bubble yang keluar dari TV: ekor di kiri-bawah mengarah ke layar */
.aw-tvbubble-inner {
	position: relative;
	margin: 0;
	translate: 0 -100%;
	width: max-content;
	max-width: min(300px, calc(100vw - 32px));
	padding: 12px 18px;
	border-radius: 20px;
	background: #f2ede4;
	color: #1a100a;
	font-family: 'Outfit', system-ui, sans-serif;
	font-size: 16.5px;
	font-weight: 600;
	box-shadow: 0 14px 34px rgba(0, 0, 0, 0.42);
	transform-origin: 0% 100%;
	animation: aw-pop 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.aw-tvbubble-inner::after {
	content: '';
	position: absolute;
	left: 14px;
	bottom: -11px;
	border-style: solid;
	border-width: 12px 14px 0 0;
	border-color: #f2ede4 transparent transparent transparent;
}

@keyframes aw-pop {
	from {
		opacity: 0;
		transform: scale(0.4);
	}
	to {
		opacity: 1;
		transform: scale(1);
	}
}

/* layar loading */
.aw-cover {
	position: absolute;
	inset: 0;
	display: grid;
	place-content: center;
	justify-items: center;
	gap: 22px;
	background: radial-gradient(ellipse 80% 70% at 50% 50%, #1a0e08, #050302 75%);
	color: #f2f2f2;
	pointer-events: auto;
}

.aw-loading {
	margin: 0;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: clamp(12px, 1.2vw, 15px);
	letter-spacing: 0.32em;
	color: #c9864a;
}

/* pita film: 10 sel berlubang di atas & bawah */
.aw-film {
	display: flex;
	gap: 6px;
	padding: 10px 12px;
	border-radius: 6px;
	background:
		radial-gradient(circle, #050302 2.2px, transparent 2.6px) 0 3px / 14px 8px repeat-x,
		radial-gradient(circle, #050302 2.2px, transparent 2.6px) 0 calc(100% - 3px) / 14px 8px repeat-x,
		#2a1e18;
}

.aw-cell {
	width: clamp(18px, 2.6vw, 34px);
	height: clamp(14px, 2vw, 26px);
	border-radius: 3px;
	background: #120b08;
	box-shadow: inset 0 0 0 1px rgba(201, 134, 74, 0.25);
	transition:
		background-color 0.25s ease,
		box-shadow 0.25s ease;
}

.aw-cell.is-on {
	background: #ff6a1a;
	box-shadow: inset 0 0 0 1px rgba(255, 220, 190, 0.35);
}

.aw-dest {
	margin: 6px 0 0;
	font-family: 'Outfit', system-ui, sans-serif;
	font-size: clamp(34px, 6vw, 84px);
	font-weight: 700;
	letter-spacing: -0.02em;
	color: #f2f2f2;
	opacity: 0;
	transform: translateY(10px);
	transition:
		opacity 0.4s ease,
		transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

.aw-dest span {
	color: #ff6a1a;
}

.aw-dest.is-shown {
	opacity: 1;
	transform: none;
}

.aw-dest.is-link {
	text-decoration: none;
	padding: 6px 30px 10px;
	border-radius: 999px;
	border: 2px solid rgba(255, 106, 26, 0.55);
	box-shadow: 0 0 40px rgba(255, 106, 26, 0.22);
	transition:
		border-color 0.2s,
		box-shadow 0.2s,
		background-color 0.2s;
	animation: aw-portal 1.8s ease-in-out infinite;
}

.aw-dest.is-link:hover,
.aw-dest.is-link:focus-visible {
	border-color: #ff6a1a;
	background: rgba(255, 106, 26, 0.12);
	box-shadow: 0 0 60px rgba(255, 106, 26, 0.45);
	outline: none;
}

@keyframes aw-portal {
	50% {
		box-shadow: 0 0 64px rgba(255, 106, 26, 0.4);
	}
}

.aw-hint {
	margin: -8px 0 0;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 12px;
	letter-spacing: 0.2em;
	text-transform: uppercase;
	color: rgba(242, 242, 242, 0.5);
}

.aw-stay {
	margin-top: 6px;
	padding: 9px 18px;
	border-radius: 999px;
	border: 1.5px solid rgba(201, 134, 74, 0.45);
	background: transparent;
	color: #c9864a;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 12.5px;
	letter-spacing: 0.14em;
	cursor: pointer;
}

.aw-stay:hover,
.aw-stay:focus-visible {
	border-color: #ff6a1a;
	color: #ff6a1a;
	outline: none;
}

.aw-cover-enter-active,
.aw-cover-leave-active {
	transition: opacity 0.45s ease;
}

.aw-cover-enter-from,
.aw-cover-leave-to {
	opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
	.aw-whisper-bubble,
	.aw-tvbubble-inner,
	.aw-dest.is-link {
		animation: none;
	}
}
</style>

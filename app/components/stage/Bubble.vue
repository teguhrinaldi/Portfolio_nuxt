<script setup lang="ts">
// Bubble ucapan karakter (krem membulat, ekor ke kepala). Teks diketik bertahap: `typed` = jumlah karakter tampil.
// Posisi diatur StageCanvas setiap frame lewat elemen yang di-expose (anchor/placer/bubble), bukan lewat props.
import { ref, computed, watch, nextTick } from 'vue';
import WhereToNext from './WhereToNext.vue';

type Seg = { text: string; bold?: boolean };
export type BubbleState = {
	id: number;
	lines: Seg[][];
	menu?: boolean;
	resume?: boolean;
	instant?: boolean;
	closing?: boolean;
} | null;

const props = defineProps<{
	bubble: BubbleState;
	typed: number;
	navItems: { id: string; label: string }[];
	navReady: boolean;
	current: string;
	pressedId: string | null;
	glitch?: number;
}>();
const emit = defineEmits<{
	(e: 'nav', id: string): void;
	(e: 'resume'): void;
	(e: 'hold', on: boolean): void;
	(e: 'worldHover', on: boolean, kind: 'pointer' | 'focus'): void;
}>();

const anchorRef = ref<HTMLElement | null>(null);
const placerRef = ref<HTMLElement | null>(null);
const bubbleRef = ref<HTMLElement | null>(null);
defineExpose({ anchor: anchorRef, placer: placerRef, bubble: bubbleRef });

const lines = computed(() => props.bubble?.lines ?? []);
const totalChars = computed(() =>
	lines.value.reduce((n, line) => n + line.reduce((m, s) => m + Array.from(s.text).length, 0), 0),
);
const fullText = computed(() => lines.value.map((line) => line.map((s) => s.text).join('')).join(' '));
// Bagian yang sudah diketik & sisanya (transparan): ukuran bubble final sejak awal, tidak "melompat".
const typedLines = computed(() => {
	let left = props.typed;
	return lines.value.map((line) =>
		line.map((seg) => {
			const chars = Array.from(seg.text);
			const n = Math.max(0, Math.min(chars.length, left));
			left -= chars.length;
			return { bold: !!seg.bold, shown: chars.slice(0, n).join(''), rest: chars.slice(n).join('') };
		}),
	);
});
const typing = computed(() => !!props.bubble && !props.bubble.closing && props.typed < totalChars.value);

// animasi menutup (mengecil) saat bubble.closing
watch(
	() => props.bubble?.closing,
	async (closing) => {
		if (!closing) return;
		await nextTick();
		bubbleRef.value?.animate(
			[
				{ opacity: 1, transform: 'scale(1)' },
				{ opacity: 0, transform: 'scale(0.4)' },
			],
			{ duration: 260, easing: 'ease-in', fill: 'forwards' },
		);
	},
);
</script>

<template>
	<div ref="anchorRef" class="bb-anchor" :class="{ 'is-visible': !!bubble }">
		<div ref="placerRef" class="bb-placer" data-mode="top">
			<!-- :key per pesan → elemen dibuat ulang sehingga animasi pop diputar lagi -->
			<div
				v-if="bubble"
				:key="bubble.id"
				ref="bubbleRef"
				class="bb"
				:class="{ 'is-menu': bubble.menu || bubble.resume, 'is-instant': bubble.instant }"
				role="status"
				aria-live="polite"
				@pointerenter="emit('hold', true)"
				@pointerleave="emit('hold', false)"
				@focusin="emit('hold', true)"
				@focusout="emit('hold', false)"
			>
				<span class="bb-sr">{{ fullText }}</span>
				<p v-for="(line, i) in typedLines" :key="i" class="bb-line" aria-hidden="true">
					<template v-for="(seg, j) in line" :key="j">
						<component :is="seg.bold ? 'strong' : 'span'">
							<span>{{ seg.shown }}</span><span class="bb-rest">{{ seg.rest }}</span>
						</component>
					</template>
				</p>
				<WhereToNext
					v-if="bubble.menu"
					:items="navItems"
					:ready="navReady"
					:current="current"
					:pressed-id="pressedId"
					:resume="bubble.resume"
					:glitch="glitch"
					@choose="(id) => emit('nav', id)"
					@world-hover="(on, kind) => emit('worldHover', on, kind)"
					@resume="emit('resume')"
				/>
				<div v-else-if="bubble.resume" class="bb-actions" :class="{ 'is-ready': navReady }">
					<button type="button" class="bb-resume" :tabindex="navReady ? 0 : -1" data-testid="resume-download" @click="emit('resume')">
						DOWNLOAD RESUME ↓
					</button>
				</div>
				<span v-if="typing" class="bb-caret" aria-hidden="true" />
			</div>
		</div>
	</div>
</template>

<style scoped>
.bb-anchor {
	--bb-bg: #f2ede4;
	--bb-ink: #1a100a;
	--bb-border: rgba(26, 16, 10, 0.12);
	position: absolute;
	left: 0;
	top: 0;
	z-index: 4;
	pointer-events: none;
	will-change: transform;
	visibility: hidden;
}

.bb-anchor.is-visible {
	visibility: visible;
}

.bb-placer {
	position: absolute;
	left: 0;
	top: 0;
	--tail-x: 50%;
}

.bb {
	position: relative;
	width: max-content;
	max-width: min(360px, calc(100vw - 32px));
	padding: 14px 20px 15px;
	border-radius: 22px;
	background: var(--bb-bg);
	border: 1px solid var(--bb-border);
	box-shadow: 0 14px 34px rgba(0, 0, 0, 0.42);
	color: var(--bb-ink);
	font-family: 'Outfit', system-ui, sans-serif;
	font-size: 16.5px;
	font-weight: 500;
	line-height: 1.4;
	transform-origin: 0% 100%;
	animation: bb-pop 0.42s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

.bb.is-instant {
	animation: none;
}

.bb.is-menu {
	pointer-events: auto;
}

.bb.is-menu .bb-line {
	font-size: 18px;
	font-weight: 600;
}

.bb-placer[data-mode='top'] .bb {
	transform-origin: var(--tail-x) 100%;
	text-align: center;
}

.bb-placer[data-mode='top'] :deep(.wtn),
.bb-placer[data-mode='top'] .bb-actions {
	justify-content: center;
}

@keyframes bb-pop {
	from {
		transform: scale(0.4);
		opacity: 0;
	}
	to {
		transform: scale(1);
		opacity: 1;
	}
}

/* ekor bubble mengarah ke kepala */
.bb::after {
	content: '';
	position: absolute;
	width: 0;
	height: 0;
	border-style: solid;
}

.bb-placer[data-mode='side'] .bb::after {
	left: -12px;
	bottom: 16px;
	border-width: 9px 13px 9px 0;
	border-color: transparent var(--bb-bg) transparent transparent;
}

.bb-placer[data-mode='left'] .bb {
	transform-origin: 100% 100%;
}

.bb-placer[data-mode='left'] .bb::after {
	right: -12px;
	bottom: 16px;
	border-width: 9px 0 9px 13px;
	border-color: transparent transparent transparent var(--bb-bg);
}

.bb-placer[data-mode='top'] .bb::after {
	left: calc(var(--tail-x) - 10px);
	bottom: -12px;
	border-width: 13px 10px 0 10px;
	border-color: var(--bb-bg) transparent transparent transparent;
}

.bb-line {
	margin: 0;
}

.bb-line + .bb-line {
	margin-top: 4px;
}

.bb-line strong {
	color: #d4520c;
	font-weight: 700;
}

.bb-rest {
	color: transparent;
}

.bb-actions {
	display: flex;
	margin-top: 12px;
	opacity: 0;
	transition: opacity 0.3s;
}

.bb-actions.is-ready {
	opacity: 1;
}

.bb-resume {
	padding: 9px 16px;
	border: 0;
	border-radius: 999px;
	background: #1a100a;
	color: #f2f2f2;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 12.5px;
	letter-spacing: 0.14em;
	cursor: pointer;
}

.bb-resume:hover,
.bb-resume:focus-visible {
	background: #ff6a1a;
	color: #1a100a;
}

.bb-resume:focus-visible {
	outline: 2px solid #ff6a1a;
	outline-offset: 2px;
}

.bb-caret {
	position: absolute;
	right: 12px;
	bottom: 12px;
	width: 7px;
	height: 7px;
	border-radius: 50%;
	background: #ff6a1a;
	animation: bb-blink 0.8s steps(2, start) infinite;
}

@keyframes bb-blink {
	to {
		visibility: hidden;
	}
}

.bb-sr {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip: rect(0 0 0 0);
	white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
	.bb {
		animation: none;
	}

	.bb-caret {
		animation: none;
	}
}
</style>

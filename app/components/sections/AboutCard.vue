<script setup lang="ts">
// Kartu About (HTML). Posisi pojok kiri-atas mengikuti anchor `card` set About (diatur StageCanvas via ref);
// di HP menjadi bottom sheet. Teks selalu ada di DOM (SEO & screen reader), animasinya lewat class.
import { ref, computed } from 'vue';

type Pillar = { num: string; title: string; body: string };
const props = defineProps<{
	about: { label: string; headline: string; muted: string; paragraph: string; pillars: Pillar[]; skills?: string[]; caption: string };
	shown: boolean;
	more: boolean;
	instant: boolean;
	caption: boolean;
}>();
const emit = defineEmits<{ (e: 'more', open: boolean): void }>();

const rootRef = ref<HTMLElement | null>(null);
const captionRef = ref<HTMLElement | null>(null);
defineExpose({ root: rootRef, caption: captionRef });

const headWords = computed(() => props.about.headline.split(' '));
const mutedWords = computed(() => props.about.muted.split(' '));
const delay = (i: number) => (props.shown && !props.instant ? `${0.35 + i * 0.045}s` : '0s');
</script>

<template>
	<article
		ref="rootRef"
		class="ac"
		:class="{ 'is-shown': shown, 'is-more': more, 'is-instant': instant }"
		aria-labelledby="about-headline"
		data-testid="about-card"
	>
		<p class="ac-label">{{ about.label }}</p>
		<h2 id="about-headline" class="ac-headline">
			<template v-for="(w, i) in headWords" :key="`h${i}`">
				<span class="ac-word" :style="{ transitionDelay: delay(i) }">{{ w }}</span>{{ ' ' }}
			</template>
			<span class="ac-muted">
				<template v-for="(w, i) in mutedWords" :key="`m${i}`">
					<span class="ac-word" :style="{ transitionDelay: delay(headWords.length + i) }">{{ w }}</span>{{ ' ' }}
				</template>
			</span>
		</h2>
		<ul class="ac-pillars" aria-label="Pillars">
			<li
				v-for="(p, i) in about.pillars"
				:key="p.num"
				class="ac-pill"
				:style="{ transitionDelay: shown && !instant ? `${1.5 + i * 0.16}s` : '0s' }"
			>
				<span class="ac-pill-num">{{ p.num }}</span> {{ p.title }}
			</li>
		</ul>

		<!-- MORE ABOUT ME: kartu meluas -->
		<div class="ac-more" :aria-hidden="!more">
			<p class="ac-paragraph">{{ about.paragraph }}</p>
			<dl class="ac-pillar-list">
				<template v-for="p in about.pillars" :key="`d${p.num}`">
					<dt><span class="ac-pill-num">{{ p.num }}</span> {{ p.title }}</dt>
					<dd>{{ p.body }}</dd>
				</template>
			</dl>
			<ul v-if="about.skills" class="ac-skills" aria-label="Skills">
				<li v-for="s in about.skills" :key="s">{{ s }}</li>
			</ul>
		</div>

		<div class="ac-actions">
			<button
				v-if="!more"
				type="button"
				class="ac-btn"
				:tabindex="shown ? 0 : -1"
				data-testid="about-more"
				@click="emit('more', true)"
			>
				MORE ABOUT ME ↓
			</button>
			<button v-else type="button" class="ac-btn ac-btn--ghost" data-testid="about-close" @click="emit('more', false)">
				CLOSE ✕
			</button>
		</div>
	</article>

	<p ref="captionRef" class="ac-caption" :class="{ 'is-shown': caption }" aria-hidden="true">{{ about.caption }}</p>
</template>

<style scoped>
.ac {
	--ac-accent: #ff6a1a;
	position: absolute;
	left: 0;
	top: 0;
	z-index: 3;
	width: min(350px, 25vw);
	padding: 20px 22px 18px;
	border-radius: 22px;
	background: rgba(24, 15, 11, 0.86);
	border: 1.5px solid rgba(201, 134, 74, 0.42);
	box-shadow: 0 18px 44px rgba(0, 0, 0, 0.45);
	color: #f2f2f2;
	font-family: 'Outfit', system-ui, sans-serif;
	will-change: transform;
	opacity: 0;
	visibility: hidden;
	translate: -12px 0;
	transition:
		opacity 0.35s ease,
		translate 0.5s cubic-bezier(0.22, 1, 0.36, 1),
		visibility 0s linear 0.35s,
		width 0.5s cubic-bezier(0.22, 1, 0.36, 1);
	pointer-events: none;
}

.ac.is-shown {
	opacity: 1;
	visibility: visible;
	translate: 0 0;
	pointer-events: auto;
	transition:
		opacity 0.4s ease,
		translate 0.6s cubic-bezier(0.22, 1, 0.36, 1),
		visibility 0s,
		width 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

.ac.is-more {
	width: min(560px, 44vw);
	max-height: calc(100svh - 120px);
	overflow-y: auto;
}

.ac-label {
	margin: 0 0 12px;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11px;
	letter-spacing: 0.22em;
	color: var(--ac-accent);
}

.ac-headline {
	margin: 0;
	font-size: clamp(17px, 1.45vw, 22px);
	font-weight: 500;
	line-height: 1.3;
	letter-spacing: -0.005em;
}

.ac-muted {
	color: #8f8781;
}

.ac-word {
	display: inline-block;
	opacity: 0;
	transform: translateY(0.4em);
	transition: none;
}

.ac.is-shown .ac-word {
	opacity: 1;
	transform: none;
	transition:
		opacity 0.35s ease,
		transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.ac-pillars {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin: 16px 0 0;
	padding: 0;
	list-style: none;
}

.ac-pill {
	padding: 6px 11px;
	border-radius: 999px;
	border: 1px solid rgba(201, 134, 74, 0.45);
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11.5px;
	letter-spacing: 0.08em;
	color: #e9dfd6;
	opacity: 0;
	transform: scale(0.6);
	transition: none;
}

.ac.is-shown .ac-pill {
	opacity: 1;
	transform: none;
	transition:
		opacity 0.25s ease,
		transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.ac-pill-num {
	color: var(--ac-accent);
}

.ac-more {
	display: none;
}

.ac.is-more .ac-more {
	display: block;
	margin-top: 16px;
	animation: ac-more-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes ac-more-in {
	from {
		opacity: 0;
		transform: translateY(8px);
	}
}

.ac-paragraph {
	margin: 0 0 14px;
	font-family: 'Manrope', system-ui, sans-serif;
	font-size: 14px;
	line-height: 1.65;
	color: #c9c0b8;
}

.ac-pillar-list {
	margin: 0;
}

.ac-pillar-list dt {
	margin-top: 10px;
	font-weight: 600;
	font-size: 15px;
}

.ac-pillar-list dd {
	margin: 4px 0 0;
	font-family: 'Manrope', system-ui, sans-serif;
	font-size: 13.5px;
	line-height: 1.6;
	color: #a9a19a;
}

.ac-skills {
	display: flex;
	flex-wrap: wrap;
	gap: 5px;
	margin: 14px 0 0;
	padding: 0;
	list-style: none;
}

.ac-skills li {
	padding: 4px 9px;
	border-radius: 999px;
	background: rgba(255, 255, 255, 0.06);
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10.5px;
	color: #bdb4ac;
}

.ac-actions {
	margin-top: 16px;
}

.ac-btn {
	padding: 10px 16px;
	border: 0;
	border-radius: 999px;
	background: var(--ac-accent);
	color: #1a100a;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 12px;
	font-weight: 500;
	letter-spacing: 0.14em;
	cursor: pointer;
	transition:
		background-color 0.2s,
		transform 0.15s;
}

.ac-btn:hover {
	background: #ff8440;
}

.ac-btn:active {
	transform: scale(0.96);
}

.ac-btn:focus-visible {
	outline: 2px solid #f2f2f2;
	outline-offset: 3px;
}

.ac-btn--ghost {
	background: transparent;
	color: #f2f2f2;
	border: 1px solid rgba(242, 242, 242, 0.35);
}

.ac-btn--ghost:hover {
	background: rgba(255, 255, 255, 0.08);
}

.ac-caption {
	position: absolute;
	left: 0;
	top: 0;
	z-index: 2;
	margin: 0;
	padding: 3px 7px;
	border-radius: 4px;
	background: rgba(10, 6, 4, 0.6);
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10px;
	letter-spacing: 0.2em;
	color: #d6cdc5;
	translate: 0 -100%;
	opacity: 0;
	transition: opacity 0.4s ease 0.3s;
	pointer-events: none;
	will-change: transform;
}

.ac-caption.is-shown {
	opacity: 1;
}

.ac.is-instant,
.ac.is-instant * {
	transition: none !important;
}

/* HP: bottom sheet */
@media (max-width: 767px) {
	.ac {
		left: 0;
		right: 0;
		top: auto;
		bottom: 0;
		width: auto !important;
		max-height: 58svh;
		overflow-y: auto;
		padding: 18px 18px calc(18px + env(safe-area-inset-bottom, 0px));
		border-radius: 22px 22px 0 0;
		border-width: 1.5px 0 0;
		transform: none !important;
		translate: 0 24px;
	}

	.ac.is-shown {
		translate: 0 0;
	}

	.ac-headline {
		font-size: 16px;
	}
}

@media (prefers-reduced-motion: reduce) {
	.ac,
	.ac * {
		transition: none !important;
	}
}
</style>

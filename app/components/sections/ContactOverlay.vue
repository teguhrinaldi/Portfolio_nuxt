<script setup lang="ts">
// Overlay Contact: judul LET'S (solid) / TALK (outline) di atas marquee, email, chip unduhan resume, footer.
// Posisi judul & email mengikuti anchor set Contact (diatur StageCanvas via ref).
import { ref } from 'vue';

defineProps<{
	contact: { label: string; email: string; socials: { label: string; url: string }[]; footer: string };
	state: { title: boolean; email: boolean; footer: boolean; instant: boolean };
	resume: { name: string; done: boolean } | null;
}>();
const emit = defineEmits<{ (e: 'email'): void }>();

const titleRef = ref<HTMLElement | null>(null);
const emailRef = ref<HTMLElement | null>(null);
defineExpose({ title: titleRef, email: emailRef });
</script>

<template>
	<div ref="titleRef" class="co-title" :class="{ 'is-shown': state.title, 'is-instant': state.instant }" data-testid="contact-title">
		<p class="co-label">{{ contact.label }}</p>
		<h2 class="co-heading" aria-label="Let's talk">
			<span class="co-mask"><span class="co-solid">LET'S</span></span>
			<span class="co-outline">TALK</span>
		</h2>
	</div>

	<div ref="emailRef" class="co-email-wrap" :class="{ 'is-shown': state.email, 'is-instant': state.instant }">
		<a
			class="co-email"
			:href="`mailto:${contact.email}`"
			:tabindex="state.email ? 0 : -1"
			data-testid="contact-email"
			@click.prevent="emit('email')"
		>{{ contact.email }} <span aria-hidden="true">↗</span></a>
	</div>

	<!-- link sosial tetap di DOM (SEO & keyboard); di dunia 3D tampil sebagai papan bertongkat -->
	<ul class="co-sr" aria-label="Social links">
		<li v-for="s in contact.socials" :key="s.label"><a :href="s.url" target="_blank" rel="noopener">{{ s.label }}</a></li>
	</ul>

	<Transition name="co-chip">
		<div v-if="resume" class="co-download" :class="{ 'is-done': resume.done }" role="status" data-testid="resume-chip">
			<span class="co-file">{{ resume.name }}</span>
			<span class="co-bar"><span class="co-bar-fill" /></span>
			<span class="co-state">{{ resume.done ? 'DONE ✓' : 'DOWNLOADING…' }}</span>
		</div>
	</Transition>

	<footer class="co-footer" :class="{ 'is-shown': state.footer }">{{ contact.footer }}</footer>
</template>

<style scoped>
.co-title {
	position: absolute;
	left: 0;
	top: 0;
	z-index: 2;
	translate: -50% -50%;
	text-align: center;
	color: #f2f2f2;
	pointer-events: none;
	will-change: transform;
	opacity: 0;
	transition: opacity 0.35s ease;
}

.co-title.is-shown {
	opacity: 1;
}

.co-label {
	margin: 0 0 8px;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11px;
	letter-spacing: 0.22em;
	color: #ff6a1a;
}

.co-heading {
	margin: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	font-family: 'Outfit', system-ui, sans-serif;
	font-size: clamp(36px, 4.8vw, 84px);
	font-weight: 600;
	line-height: 0.86;
	letter-spacing: -0.02em;
}

.co-mask {
	display: block;
	overflow: hidden;
	padding: 0 0.04em 0.04em;
}

.co-solid {
	display: block;
	transform: translateY(108%);
	transition: transform 0s linear 0.35s;
}

.co-outline {
	display: block;
	color: transparent;
	-webkit-text-stroke: 1.5px rgba(242, 242, 242, 0.75);
	clip-path: inset(0 100% 0 0);
	transition: clip-path 0s linear 0.35s;
}

.co-title.is-shown .co-solid {
	transform: none;
	transition: transform 0.85s cubic-bezier(0.22, 1.2, 0.36, 1);
}

.co-title.is-shown .co-outline {
	clip-path: inset(0 0 0 0);
	transition: clip-path 1s cubic-bezier(0.65, 0, 0.35, 1) 0.35s;
}

.co-email-wrap {
	position: absolute;
	left: 0;
	top: 0;
	z-index: 3;
	translate: -50% -50%;
	will-change: transform;
	opacity: 0;
	visibility: hidden;
	transition:
		opacity 0.4s ease,
		visibility 0s linear 0.4s;
}

.co-email-wrap.is-shown {
	opacity: 1;
	visibility: visible;
	transition:
		opacity 0.4s ease,
		visibility 0s;
}

.co-email {
	display: inline-block;
	padding: 10px 16px;
	border-radius: 999px;
	background: rgba(24, 15, 11, 0.86);
	border: 1.5px solid rgba(255, 106, 26, 0.55);
	color: #f2f2f2;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: clamp(11.5px, 1vw, 14px);
	letter-spacing: 0.04em;
	text-decoration: none;
	white-space: nowrap;
	transition:
		background-color 0.2s,
		color 0.2s;
}

.co-email:hover,
.co-email:focus-visible {
	background: #ff6a1a;
	color: #1a100a;
}

.co-email:focus-visible {
	outline: 2px solid #f2f2f2;
	outline-offset: 3px;
}

.co-sr {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip: rect(0 0 0 0);
	white-space: nowrap;
	margin: 0;
	padding: 0;
}

.co-download {
	position: absolute;
	left: 50%;
	bottom: calc(54px + env(safe-area-inset-bottom, 0px));
	z-index: 5;
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 10px 16px;
	border-radius: 999px;
	background: #f2ede4;
	color: #1a100a;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 12px;
	letter-spacing: 0.1em;
	transform: translateX(-50%);
	box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
}

.co-bar {
	position: relative;
	width: 110px;
	height: 5px;
	border-radius: 99px;
	background: rgba(26, 16, 10, 0.15);
	overflow: hidden;
}

.co-bar-fill {
	position: absolute;
	inset: 0;
	background: #ff6a1a;
	transform-origin: 0 50%;
	animation: co-progress 1s cubic-bezier(0.4, 0, 0.2, 1) both;
}

@keyframes co-progress {
	from {
		transform: scaleX(0);
	}
	70% {
		transform: scaleX(0.82);
	}
	to {
		transform: scaleX(0.94);
	}
}

.co-download.is-done .co-bar-fill {
	animation: none;
	transform: none;
}

.co-download.is-done .co-state {
	color: #1f8a3d;
}

.co-chip-enter-active,
.co-chip-leave-active {
	transition:
		opacity 0.3s ease,
		transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.co-chip-enter-from,
.co-chip-leave-to {
	opacity: 0;
	transform: translate(-50%, 16px);
}

.co-footer {
	position: absolute;
	left: 50%;
	bottom: calc(14px + env(safe-area-inset-bottom, 0px));
	z-index: 2;
	transform: translateX(-50%);
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11px;
	letter-spacing: 0.2em;
	color: rgba(242, 242, 242, 0.55);
	white-space: nowrap;
	opacity: 0;
	transition: opacity 0.5s ease;
	pointer-events: none;
}

.co-footer.is-shown {
	opacity: 1;
}

.is-instant,
.is-instant * {
	transition: none !important;
}

@media (prefers-reduced-motion: reduce) {
	.co-title *,
	.co-email-wrap {
		transition: none !important;
	}
}
</style>

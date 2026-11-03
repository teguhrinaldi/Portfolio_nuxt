<script setup lang="ts">
// Kartu proyek (HTML) — meluncur masuk dari kiri; konten berganti dengan cross-fade saat proyek di depan berubah.
// Di HP menjadi bottom sheet.
type Project = { name: string; team: string; year: string; type: string; status: string; link?: string | null };

const props = defineProps<{
	projects: Project[];
	label: string;
	shown: boolean;
	index: number;
	instant: boolean;
}>();
const emit = defineEmits<{ (e: 'prev'): void; (e: 'next'): void }>();

const pad = (n: number) => String(n).padStart(2, '0');
const current = () => props.projects[props.index] ?? props.projects[0];
</script>

<template>
	<article
		class="pc"
		:class="{ 'is-shown': shown, 'is-instant': instant }"
		aria-labelledby="project-name"
		aria-live="polite"
		data-testid="project-card"
	>
		<p class="pc-label">{{ label }}</p>
		<Transition name="pc-swap" mode="out-in">
			<div :key="index" class="pc-body">
				<h2 id="project-name" class="pc-name">{{ current()?.name }}</h2>
				<p class="pc-meta">{{ current()?.team }} · {{ current()?.year }}</p>
				<div class="pc-chips">
					<span class="pc-chip" :class="current()?.status === 'IN PROGRESS' ? 'is-progress' : 'is-shipped'">
						<span class="pc-dot" aria-hidden="true" />{{ current()?.status }}
					</span>
					<span class="pc-chip">{{ current()?.type }}</span>
				</div>
			</div>
		</Transition>
		<div class="pc-nav">
			<button type="button" class="pc-arrow" aria-label="Previous project" :tabindex="shown ? 0 : -1" data-testid="project-prev" @click="emit('prev')">‹</button>
			<span class="pc-count" aria-label="Project position">{{ pad(index + 1) }} / {{ pad(projects.length) }}</span>
			<button type="button" class="pc-arrow" aria-label="Next project" :tabindex="shown ? 0 : -1" data-testid="project-next" @click="emit('next')">›</button>
		</div>
		<!-- semua proyek tetap ada di DOM untuk SEO & screen reader -->
		<ul class="pc-sr">
			<li v-for="p in projects" :key="p.name">{{ p.name }} — {{ p.team }}, {{ p.year }} ({{ p.type }}, {{ p.status }})</li>
		</ul>
	</article>
</template>

<style scoped>
.pc {
	position: absolute;
	left: clamp(16px, 4vw, 64px);
	top: 50%;
	z-index: 3;
	width: min(360px, 28vw);
	padding: 20px 22px;
	border-radius: 22px;
	background: rgba(24, 15, 11, 0.86);
	border: 1.5px solid rgba(201, 134, 74, 0.42);
	box-shadow: 0 18px 44px rgba(0, 0, 0, 0.45);
	color: #f2f2f2;
	font-family: 'Outfit', system-ui, sans-serif;
	transform: translate(-130%, -50%);
	opacity: 0;
	visibility: hidden;
	transition:
		transform 0.55s cubic-bezier(0.55, 0, 0.75, 0.2),
		opacity 0.3s ease 0.2s,
		visibility 0s linear 0.55s;
}

.pc.is-shown {
	transform: translate(0, -50%);
	opacity: 1;
	visibility: visible;
	transition:
		transform 0.7s cubic-bezier(0.22, 1.2, 0.36, 1),
		opacity 0.3s ease,
		visibility 0s;
}

.pc-label {
	margin: 0 0 12px;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 11px;
	letter-spacing: 0.22em;
	color: #ff6a1a;
}

.pc-body {
	min-height: 112px;
}

.pc-name {
	margin: 0;
	font-size: clamp(20px, 1.8vw, 28px);
	font-weight: 600;
	line-height: 1.12;
	letter-spacing: -0.01em;
}

.pc-meta {
	margin: 6px 0 0;
	font-family: 'Manrope', system-ui, sans-serif;
	font-size: 14px;
	color: #a9a19a;
}

.pc-chips {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin-top: 14px;
}

.pc-chip {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	padding: 5px 10px;
	border-radius: 999px;
	border: 1px solid rgba(242, 242, 242, 0.22);
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 10.5px;
	letter-spacing: 0.14em;
	color: #e9dfd6;
}

.pc-dot {
	width: 6px;
	height: 6px;
	border-radius: 50%;
	background: currentColor;
}

.pc-chip.is-progress {
	border-color: rgba(255, 106, 26, 0.6);
	color: #ff8a4a;
}

.pc-chip.is-shipped {
	border-color: rgba(130, 220, 150, 0.45);
	color: #9fe0ad;
}

.pc-nav {
	display: flex;
	align-items: center;
	gap: 12px;
	margin-top: 16px;
}

.pc-arrow {
	width: 38px;
	height: 38px;
	border-radius: 50%;
	border: 1px solid rgba(255, 106, 26, 0.5);
	background: transparent;
	color: #f2f2f2;
	font-size: 22px;
	line-height: 1;
	cursor: pointer;
	transition:
		background-color 0.2s,
		border-color 0.2s;
}

.pc-arrow:hover,
.pc-arrow:focus-visible {
	background: #ff6a1a;
	border-color: #ff6a1a;
	color: #1a100a;
}

.pc-arrow:focus-visible {
	outline: 2px solid #f2f2f2;
	outline-offset: 2px;
}

.pc-count {
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 13px;
	letter-spacing: 0.12em;
	color: #b9a796;
}

.pc-swap-enter-active,
.pc-swap-leave-active {
	transition:
		opacity 0.22s ease,
		transform 0.22s ease;
}

.pc-swap-enter-from {
	opacity: 0;
	transform: translateY(6px);
}

.pc-swap-leave-to {
	opacity: 0;
	transform: translateY(-6px);
}

.pc-sr {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip: rect(0 0 0 0);
	white-space: nowrap;
	margin: 0;
	padding: 0;
}

.pc.is-instant,
.pc.is-instant * {
	transition: none !important;
}

@media (max-width: 767px) {
	.pc {
		left: 0;
		right: 0;
		top: auto;
		bottom: 0;
		width: auto;
		padding: 16px 18px calc(16px + env(safe-area-inset-bottom, 0px));
		border-radius: 22px 22px 0 0;
		border-width: 1.5px 0 0;
		transform: translateY(110%);
	}

	.pc.is-shown {
		transform: none;
	}

	.pc-body {
		min-height: 0;
	}
}

@media (prefers-reduced-motion: reduce) {
	.pc,
	.pc * {
		transition: none !important;
	}
}
</style>

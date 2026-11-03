<script setup lang="ts">
// Tombol navigasi di bubble "Where to next?" (satu-satunya navigasi di halaman).
type NavItem = { id: string; label: string };

const props = defineProps<{
	items: NavItem[];
	ready: boolean; // tombol sudah muncul (teks bubble selesai diketik)
	current: string; // section aktif (tidak ditampilkan)
	pressedId: string | null;
	resume?: boolean; // Contact: tambah tombol DOWNLOAD RESUME
	glitch?: number; // Another World: level glitch (0..1) → teks tombol terbelah warna
}>();
const emit = defineEmits<{
	(e: 'choose', id: string): void;
	(e: 'resume'): void;
	(e: 'worldHover', on: boolean, kind: 'pointer' | 'focus'): void;
}>();

const visibleItems = () => props.items.filter((it) => it.id !== props.current);
</script>

<template>
	<nav class="wtn" :class="{ 'is-ready': ready }" aria-label="Main navigation">
		<button
			v-for="(item, i) in visibleItems()"
			:key="item.id"
			type="button"
			class="wtn-chip"
			:class="{ 'is-pressed': pressedId === item.id, 'is-world': item.id === 'world' }"
			:tabindex="ready ? 0 : -1"
			:aria-disabled="!ready || pressedId !== null"
			:data-testid="`nav-${item.id}`"
			:aria-label="item.id === 'world' ? 'Move to another world (opens oddlyrinaldi in a new tab)' : undefined"
			:style="item.id === 'world' ? { transitionDelay: ready ? `${i * 55}ms` : '0ms', '--g': String(glitch || 0) } : { transitionDelay: ready ? `${i * 55}ms` : '0ms' }"
			@click="emit('choose', item.id)"
			@pointerenter="item.id === 'world' && emit('worldHover', true, 'pointer')"
			@pointerleave="item.id === 'world' && emit('worldHover', false, 'pointer')"
			@focus="item.id === 'world' && emit('worldHover', true, 'focus')"
			@blur="item.id === 'world' && emit('worldHover', false, 'focus')"
		>
			{{ item.label }}
		</button>
		<button
			v-if="resume"
			type="button"
			class="wtn-chip wtn-chip--accent"
			:style="{ transitionDelay: ready ? `${visibleItems().length * 55}ms` : '0ms' }"
			:tabindex="ready ? 0 : -1"
			data-testid="nav-resume"
			@click="emit('resume')"
		>
			DOWNLOAD RESUME ↓
		</button>
	</nav>
</template>

<style scoped>
.wtn {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin-top: 12px;
}

.wtn button {
	opacity: 0;
	transform: translateY(6px) scale(0.96);
	visibility: hidden;
	transition:
		opacity 0.3s ease,
		transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1),
		visibility 0s linear 0.35s,
		border-color 0.2s,
		background-color 0.2s,
		color 0.2s,
		box-shadow 0.2s;
}

.wtn.is-ready button {
	opacity: 1;
	transform: none;
	visibility: visible;
	transition:
		opacity 0.3s ease,
		transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1),
		visibility 0s,
		border-color 0.2s,
		background-color 0.2s,
		color 0.2s,
		box-shadow 0.2s;
}

.wtn-chip {
	display: inline-flex;
	align-items: center;
	padding: 8px 14px;
	border-radius: 999px;
	border: 1.5px solid rgba(26, 16, 10, 0.28);
	background: transparent;
	color: #1a100a;
	font-family: 'JetBrains Mono', ui-monospace, monospace;
	font-size: 12.5px;
	font-weight: 500;
	letter-spacing: 0.14em;
	line-height: 1.2;
	cursor: pointer;
}

.wtn-chip:hover,
.wtn-chip:focus-visible {
	border-color: #ff6a1a;
	background: rgba(255, 106, 26, 0.12);
}

.wtn-chip:focus-visible {
	outline: 2px solid #ff6a1a;
	outline-offset: 2px;
}

.wtn-chip.is-world {
	border-style: dashed;
	/* Another World: teks terbelah warna sebesar 3 × L px saat glitch */
	text-shadow:
		calc(var(--g, 0) * 3px) 0 rgba(255, 106, 26, 0.85),
		calc(var(--g, 0) * -3px) 0 rgba(201, 134, 74, 0.85);
}

.wtn-chip--accent {
	background: #1a100a;
	border-color: #1a100a;
	color: #f2f2f2;
}

.wtn-chip--accent:hover,
.wtn-chip--accent:focus-visible {
	background: #ff6a1a;
	border-color: #ff6a1a;
	color: #1a100a;
}

/* tombol dipilih: menyala oranye + efek tekan kecil */
.wtn.is-ready .wtn-chip.is-pressed {
	background: #ff6a1a;
	border-color: #ff6a1a;
	color: #1a100a;
	box-shadow:
		0 0 0 4px rgba(255, 106, 26, 0.25),
		0 0 22px rgba(255, 106, 26, 0.6);
	animation: wtn-press 0.32s ease-out;
}

@keyframes wtn-press {
	40% {
		transform: scale(0.9);
	}
	to {
		transform: scale(1);
	}
}

@media (prefers-reduced-motion: reduce) {
	.wtn button,
	.wtn.is-ready button {
		transition: none;
		transform: none;
	}
}
</style>

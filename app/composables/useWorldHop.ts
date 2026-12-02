import { useState } from 'nuxt/app';
import { useWorldGlitch } from './useWorldGlitch';

/**
 * "Move to another world?": hover glitch + glitch penuh + layar transit, lalu pindah ke dunia lain.
 * State dibagi lewat useState supaya tombol di mana pun (bubble opening, dsb.) memakai satu
 * layar transit yang sama (dirender WorldHopLayer.vue).
 */
export const OTHER_WORLD_URL = 'https://oddlyrinaldi.pages.dev/';

let glitch: ReturnType<typeof useWorldGlitch> | undefined;
const getGlitch = () => (glitch ??= useWorldGlitch());

const prefersReducedMotion = () =>
	window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useWorldHop() {
	const pending = useState('world-hop-pending', () => false);
	const duration = useState('world-hop-duration', () => 2800);

	const startHover = (event: PointerEvent) => {
		if (pending.value || event.pointerType === 'touch' || prefersReducedMotion()) return;
		getGlitch().start();
	};

	const stopHover = () => {
		if (!pending.value) getGlitch().stop();
	};

	const go = () => {
		if (pending.value) return;
		pending.value = true;
		if (prefersReducedMotion()) duration.value = 900;
		else getGlitch().start(true);
	};

	const arrive = () => {
		window.location.href = OTHER_WORLD_URL;
	};

	// Kembali lewat back/forward cache: reset status keberangkatan.
	const reset = () => {
		pending.value = false;
		getGlitch().stop();
	};

	return { pending, duration, startHover, stopHover, go, arrive, reset };
}

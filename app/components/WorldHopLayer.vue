<script setup lang="ts">
import { onMounted, onBeforeUnmount } from 'vue';
import { WORLD_GLITCH_TARGETS } from '../composables/useWorldGlitch';
import { useWorldHop } from '../composables/useWorldHop';

// Filter glitch + layar transit untuk "Move to another world?" (dulu berada di dalam Nav.vue).
const { pending, duration, arrive, reset } = useWorldHop();

const onPageShow = (event: PageTransitionEvent) => {
	if (event.persisted) reset();
};

onMounted(() => {
	window.addEventListener('pageshow', onPageShow);
});

onBeforeUnmount(() => {
	window.removeEventListener('pageshow', onPageShow);
	reset();
});
</script>

<template>
	<div class="world-hop-layer">
		<!--
			Glitch filters (one per page region), re-randomized every frame by useWorldGlitch:
			horizontal slice displacement + orange/gray chromatic aberration.
		-->
		<svg
			aria-hidden="true"
			focusable="false"
			width="0"
			height="0"
			class="pointer-events-none absolute"
		>
			<defs>
				<filter
					v-for="target in WORLD_GLITCH_TARGETS"
					:id="`world-glitch-${target}`"
					:key="target"
					x="-0.03"
					y="0"
					width="1.06"
					height="1"
					color-interpolation-filters="sRGB"
				>
					<feTurbulence
						type="fractalNoise"
						baseFrequency="0 0.02"
						numOctaves="1"
						seed="1"
					/>
					<feColorMatrix
						type="matrix"
						values="1 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1"
					/>
					<feComponentTransfer result="map">
						<feFuncR type="discrete" tableValues="0.5" />
						<feFuncG type="discrete" tableValues="0.5" />
					</feComponentTransfer>
					<feDisplacementMap
						in="SourceGraphic"
						in2="map"
						scale="0"
						xChannelSelector="R"
						yChannelSelector="G"
						result="sliced"
					/>
					<feColorMatrix
						in="sliced"
						type="matrix"
						values="0.287 0.566 0.106 0 0  0.129 0.254 0.047 0 0  0.018 0.035 0.007 0 0  0 0 0 0.85 0"
					/>
					<feOffset dx="0" result="orangeFringe" />
					<feColorMatrix
						in="sliced"
						type="matrix"
						values="0.224 0.44 0.083 0 0  0.224 0.44 0.083 0 0  0.224 0.44 0.083 0 0  0 0 0 0.5 0"
					/>
					<feOffset dx="0" result="grayFringe" />
					<feBlend
						in="sliced"
						in2="orangeFringe"
						mode="screen"
						result="split"
					/>
					<feBlend in="split" in2="grayFringe" mode="screen" />
				</filter>
			</defs>
		</svg>

		<WorldTransitScreen :active="pending" :duration="duration" @done="arrive" />
	</div>
</template>

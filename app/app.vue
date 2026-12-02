<template>
	<div class="App" data-testid="portfolio-root">
		<div class="grain" />

		<!--
			Satu dunia panggung 3D: opening → About → Projects → Products → Contact semuanya berada di StageCanvas.
			Navigasi hanya lewat bubble "Where to next?" (dan hash URL).
		-->
		<main>
			<StageCanvas />
		</main>
	</div>
</template>

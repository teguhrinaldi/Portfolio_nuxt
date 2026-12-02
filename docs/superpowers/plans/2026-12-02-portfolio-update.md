# Portfolio Update Implementation Plan

**Goal:** Fix the opening TV flash and display four new projects/products.
**Architecture:** Existing lazy-loaded Three.js sets and centralized portfolio data.
**Tech Stack:** Nuxt 4, Vue, Three.js, Puppeteer, FFmpeg.
**Spec:** ../specs/2026-12-02-portfolio-update-design.md

## Constraints and review focus
Preserve all existing entries, stage framing, reduced motion, hash navigation and Another World. Do not reveal inactive scenery while the About photo is pending or fails. Every new video must fit Cloudflare's 25 MiB asset limit. No co-authors.

- [x] Reproduce the preload race with a browser test that holds the About photo response. Assert the Products set stays hidden while opening continues; then verify Projects/Products remain navigable after loading completes.
- [x] Hide section sets and curtain before adding them to the scene. Run the regression test.
- [x] Test dense layout bounds and board separation, then adapt 13-board and 16-TV layouts within the existing framing.
- [x] Add four entries in both arrays, source real thumbnails, reuse existing videos, author Taskora/Kivra previews at 60 fps, document media sources.
- [x] Run unit/browser checks, generate static output, inspect desktop/mobile captures and playback, review diff, commit using Teguh Rinaldi's existing identity and push. Deploy to teguhrinaldi Pages if authenticated access is available; otherwise report the exact deployment blocker with verified build and commit details. Cloudflare CLI currently reports not authenticated; deployment remains pending credentials.

# Promo video (LinkedIn)

Automatic, deterministic capture of the portfolio → `video/out/portfolio-linkedin.mp4` (1080p60, ±75 s, no audio).

```bash
npm run video                 # build + capture + compose (1080p60)
npm run video:capture -- --preview      # quick 720p30 → out/portfolio-linkedin-preview.mp4 (after compose --preview)
npm run video:compose -- --preview
npm run video:capture -- --clip=5 --no-build   # re-record only clip 5, then run video:compose again
```

- **capture.mjs** — `nuxt generate` → static server (`dist`, with Range support) → Edge/Chrome headless at
  1600×900 @1.5x. A virtual-time shim (rAF, `performance.now`, `Date.now`, timers, CSS/WAAPI animations, `<video>`)
  advances the page exactly 1/fps per frame; each frame is screenshotted, downscaled with lanczos to 1920×1080, and saved per shot to
  `out/shots/`. The site runs with `?capture=1`: external navigation (`window.open`, `location.assign`,
  mailto, downloads) is a no-op, and the Skip button and scrollbar are hidden.
- **script.js** — script for clips 1–7 (outro card turned off: `OUTRO.enabled`); the fake cursor moves along bezier curves and sends real pointer events.
  Slow parts are cut by stopping the recording (no speed-up).
- **cursor-overlay.js** — fake cursor, orange click ripples, lower-thirds, outro card (injected into the page; not used at the moment).
- **compose.mjs** — 0.35 s crossfade between shots, H.264 High yuv420p 60 fps CFR, `-crf 16 -preset slow -movflags +faststart`.
  Music is added only if `video/music.mp3` exists (use licensed music).

Override the browser with `--browser=<path>` or `CAPTURE_BROWSER`. Requires `ffmpeg` / `ffprobe` on PATH.

// Menyusun video akhir dari shot hasil capture.mjs: crossfade antar-shot (0,35 dtk), H.264 High yuv420p CFR,
// musik opsional dari video/music.mp3 (hanya jika ada — pakai musik berlisensi). Keluaran:
//   video/out/portfolio-linkedin.mp4 (atau portfolio-linkedin-preview.mp4 dengan --preview)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const PREVIEW = process.argv.includes('--preview');
const TAG = PREVIEW ? 'preview' : 'final';
const XFADE = 0.35; // detik, crossfade antar-shot
const MAX_SECONDS = 90;

const manifestPath = join(OUT, 'shots', `manifest-${TAG}.json`);
if (!existsSync(manifestPath)) {
	console.error(`manifest tidak ada: ${manifestPath} — jalankan video:capture dulu`);
	process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const shots = manifest.shots.filter((s) => s.frames > 0 && existsSync(join(OUT, s.file)));
if (!shots.length) {
	console.error('tidak ada shot');
	process.exit(1);
}
const fps = manifest.fps;
const dest = join(OUT, PREVIEW ? 'portfolio-linkedin-preview.mp4' : 'portfolio-linkedin.mp4');
const music = join(HERE, 'music.mp3');

// rantai xfade: offset_i = Σ durasi sebelumnya − i × XFADE
const inputs = shots.flatMap((s) => ['-i', join(OUT, s.file)]);
const parts = [];
shots.forEach((s, i) => parts.push(`[${i}:v]settb=AVTB,fps=${fps},scale=out_range=tv,format=yuv420p,setpts=PTS-STARTPTS[v${i}]`));
let last = 'v0';
let acc = shots[0].seconds;
for (let i = 1; i < shots.length; i++) {
	const offset = (acc - XFADE).toFixed(3);
	const out = i === shots.length - 1 ? 'vx' : `x${i}`;
	parts.push(`[${last}][v${i}]xfade=transition=fade:duration=${XFADE}:offset=${offset}[${out}]`);
	last = out;
	acc = acc - XFADE + shots[i].seconds;
}
if (shots.length === 1) parts.push('[v0]null[vx]');
const total = acc;
// fade in dari hitam & fade out di akhir
parts.push(`[vx]fade=t=in:st=0:d=0.4,fade=t=out:st=${(total - 0.6).toFixed(3)}:d=0.6[vout]`);

const hasMusic = existsSync(music);
const audio = hasMusic ? ['-i', music] : [];
const filter = hasMusic
	? `${parts.join(';')};[${shots.length}:a]atrim=0:${total.toFixed(3)},afade=t=in:d=0.8,afade=t=out:st=${(total - 1.6).toFixed(3)}:d=1.6,loudnorm=I=-16:TP=-1.5[aout]`
	: parts.join(';');

const ffArgs = [
	'-y', '-loglevel', 'error', '-stats',
	...inputs,
	...audio,
	'-filter_complex', filter,
	'-map', '[vout]',
	...(hasMusic ? ['-map', '[aout]', '-c:a', 'aac', '-b:a', '192k'] : ['-an']),
	'-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
	'-r', String(fps), '-fps_mode', 'cfr',
	'-crf', '16', '-preset', 'slow',
	'-movflags', '+faststart',
	dest,
];
console.log(`▸ compose ${shots.length} shot → ${total.toFixed(2)} dtk${hasMusic ? ' + musik' : ' (tanpa audio)'}`);
if (total > MAX_SECONDS) console.warn(`! durasi ${total.toFixed(1)} dtk melebihi batas ${MAX_SECONDS} dtk`);
const r = spawnSync('ffmpeg', ffArgs, { stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status ?? 1);

// laporan ffprobe
const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,bit_rate:stream=codec_name,profile,pix_fmt,width,height,r_frame_rate,avg_frame_rate,nb_frames', '-of', 'json', dest], { encoding: 'utf8' });
const info = JSON.parse(probe.stdout || '{}');
const mb = (statSync(dest).size / 1024 / 1024).toFixed(1);
console.log(`▸ ${dest}\n  ${Number(info.format?.duration || 0).toFixed(2)} dtk · ${mb} MB`);
console.log(JSON.stringify(info, null, 2));

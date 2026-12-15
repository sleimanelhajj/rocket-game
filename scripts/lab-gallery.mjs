/** Assemble local captures only. The deployed game doesn't contain the review films. */
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
const root = resolve(process.argv[2]);
const out = join(root, 'gallery');
const bin = process.env.FFMPEG || 'ffmpeg';
const stills = ['pad', 'woodland', 'village', 'aerial', 'menu', 'workshop'];
const dir = (phase, mode, tier = 'high') => join(root, phase, mode + '-webgpu', tier + '-0');
function copy(source, target) {
  if (!existsSync(source)) return console.warn('Pending capture', source);
  copyFileSync(source, target);
}
const readings = {};
for (const phase of ['p2', 'p25', 'p3']) {
  const capture = join(dir(phase, 'tour'), 'data.json');
  if (existsSync(capture)) {
    const { rows, pad } = JSON.parse(readFileSync(capture, 'utf8'));
    if (pad?.backend === 'webgpu') {
      readings[phase] = {};
      for (const key of stills) {
        const frames = rows[key]?.frames?.filter((f) => f.dt > 0);
        if (!frames?.length) continue;
        const sizes = [...new Set(frames.map((f) => Number(f.w) + '×' + Number(f.h)))];
        const mean = frames.reduce((n, f) => n + f.dt, 0) / frames.length;
        readings[phase][key] = { fps: (1000 / mean).toFixed(1), size: sizes.join(' / '), n: frames.length };
      }
    }
  }
  mkdirSync(join(out, phase), { recursive: true });
  for (const s of stills) copy(join(dir(phase, 'tour'), s + '.jpg'), join(out, phase, s + '.jpg'));
}
mkdirSync(join(out, 'weather'), { recursive: true });
for (const s of [
  'clear',
  'golden',
  'overcast',
  'downpour',
  'concrete',
  'puddles',
  'after',
  'mountains',
  'partly',
  'mist',
  'forestrain',
  'wetroad',
  'seashore',
  'drizzle',
]) {
  copy(join(dir('p3', 'weather'), s + '.jpg'), join(out, 'weather', s + '.jpg'));
}
copy(join(dir('p3', 'film'), 'impact-026.jpg'), join(out, 'weather', 'impact.jpg'));
const html = readFileSync('scripts/performance-gallery.html', 'utf8');
writeFileSync(join(out, 'index.html'), html.replace('/*READINGS*/{}', JSON.stringify(readings)));
if (process.argv.includes('--stills')) process.exit(0);
function encode(args, name) {
  execFileSync(
    bin,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-filter_complex_threads',
      '2',
      ...args,
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-threads',
      '3',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      join(out, name + '.mp4'),
    ],
    { stdio: 'inherit' },
  );
}
for (const [mode, tier, name] of [
  ['movie', 'medium', 'gameplay'],
  ['weatherfilm', 'high', 'weather'],
]) {
  const file = join(dir('p3', mode, tier), 'take.txt');
  if (existsSync(file))
    encode(['-f', 'concat', '-safe', '0', '-i', file, '-vf', 'fps=30,scale=1600:-2'], name);
}
const frames = (phase) => join(dir(phase, 'film'), 'impact-%03d.jpg');
if (existsSync(frames('p3').replace('%03d', '071'))) {
  const clips = ['p2', 'p3'].flatMap((phase) => ['-framerate', '12', '-i', frames(phase)]);
  const captions = ['Phase 2', 'Phase 3'].map(
    (label, i) =>
      '[' +
      i +
      ":v]scale=960:540,drawtext=text='" +
      label +
      "     /     1/3 speed':fontcolor=white:fontsize=23:box=1:boxcolor=black@0.7:boxborderw=9:x=28:y=24[v" +
      i +
      ']',
  );
  encode([...clips, '-filter_complex', captions.join(';') + ';[v0][v1]hstack=inputs=2,fps=24'], 'impact');
}

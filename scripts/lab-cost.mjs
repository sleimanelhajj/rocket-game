/** Read saved WebGPU captures only. Run again as the remaining windows arrive. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

if (!process.argv[2]) throw Error('Usage: node scripts/lab-cost.mjs <labRoot>');
const root = resolve(process.argv[2]);
const dash = '—';
const notes = new Set();
const lines = [
  '# Feature timings',
  '',
  'WebGPU frame intervals in milliseconds. FPS uses 1000 divided by the mean interval. CPU measures the mean synchronous update and render time. Calls and triangles use medians. Percentiles use nearest rank. Buffer dimensions come from individual frames.',
  '',
  'Positive differences mean the first configuration took longer. A dash indicates missing data or unmatched buffer dimensions. These wall-clock measurements include scheduling and frame pacing. They cannot establish individual GPU pass times.',
  '',
];

const fmt = (n) => (Number.isFinite(n) ? n.toFixed(2) : dash);
const signed = (n) => (n >= 0.005 ? '+' : '') + fmt(n);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const values = (a, key) => a.map((f) => f[key]).filter(Number.isFinite);
const average = (a, key = 'dt') => mean(values(a, key));
const percentile = (a, key, p = 0.5) => {
  const sorted = values(a, key).sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * p) - 1] ?? dash;
};
const size = (a) => {
  const unique = new Set(a.map((f) => (f.w && f.h ? f.w + '×' + f.h : dash)));
  return [...unique].join(' / ') || dash;
};
function matched(a, b) {
  return a.length && b.length && size(a) === size(b) && size(a) !== dash && !size(a).includes('/');
}
function table(title, caption, headers, rows) {
  if (!rows.length) return;
  if (rows.some((r) => r.length !== headers.length)) throw Error('Wrong column count in ' + title);
  const row = (cells) => '| ' + cells.join(' | ') + ' |';
  lines.push(
    '## ' + title,
    '',
    caption,
    '',
    row(headers),
    row(headers.map(() => '---')),
    ...rows.map(row),
    '',
  );
}

function read(build, mode) {
  const base = join(root, build, mode);
  const data = new Map();
  if (!existsSync(base)) return data;
  for (const id of readdirSync(base)
    .filter((s) => /^(low|medium|high|ultra)-\d+$/.test(s))
    .sort()) {
    const path = join(base, id, 'data.json');
    if (!existsSync(path)) continue;
    const label = [build, mode, id].join('/');
    let d;
    try {
      d = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      notes.add('Unreadable capture · ' + label);
      continue;
    }
    if (!d.rows) continue;
    const backend = d.pad?.backend ?? d.menu?.backend ?? d.backend;
    if (backend !== 'webgpu') {
      notes.add('Skipped capture without a confirmed WebGPU backend · ' + label);
      continue;
    }
    if (!d.end) notes.add('Partial capture · ' + label);
    if (d.errors?.length) notes.add(label + ' logged ' + d.errors.length + ' warnings or errors.');
    const rows = {};
    for (const [k, v] of Object.entries(d.rows)) {
      rows[k] = (v.frames ?? []).filter((f) => Number.isFinite(f.dt) && f.dt > 0);
      if (rows[k].some((f) => f.dt >= 750) && /^(impact|smoke|.+\d)$/.test(k))
        notes.add('Interval of at least 750 ms in ' + label + ' · ' + k);
    }
    data.set(id, rows);
  }
  return data;
}
const union = (...maps) => new Set(maps.flatMap((m) => [...m.keys()]));
const single = read('art3', 'isolate-webgpu');
const wet = ['surface', 'reflect', 'wet'].map((s) => read('art3', 'isolate-webgpu-' + s));
const pairHeader = [
  'Run',
  'Contrast',
  'Buffer',
  'Pairs',
  'Frames per side',
  'Full ms',
  'Cut ms',
  'Δ ms',
  'Δ by window (ms)',
  'CPU Δ ms',
  'Calls full / cut',
];
const weather = [],
  pavement = [];
function contrast(rows, id, name, a, b, key, other = 'on') {
  const pairs = [];
  for (let i = 0; i < 3; i++) {
    const full = a?.[key + '-on' + i] ?? [];
    const cut = b?.[key + '-' + other + i] ?? [];
    if (!full.length || !cut.length) continue;
    if (!matched(full, cut) || full.length !== 34 || cut.length !== 34) {
      notes.add('Excluded incomplete or mismatched pair · ' + id + ' ' + name + ' ' + i);
      continue;
    }
    pairs.push({ full, cut, delta: average(full) - average(cut) });
  }
  if (!pairs.length) return;
  const full = pairs.flatMap((p) => p.full),
    cut = pairs.flatMap((p) => p.cut);
  rows.push([
    id,
    name,
    size(full),
    pairs.length,
    full.length,
    fmt(average(full)),
    fmt(average(cut)),
    signed(average(full) - average(cut)),
    pairs.map((p) => signed(p.delta)).join(' / '),
    signed(average(full, 'cpu') - average(cut, 'cpu')),
    percentile(full, 'calls') + ' / ' + percentile(cut, 'calls'),
  ]);
}

for (const [id, run] of single) {
  for (const [key, name] of [
    ['light', 'Daylight vs simplified lighting · partly cloudy'],
    ['cloud', 'Cloud coverage · partly cloudy'],
    ['banks', 'Mist banks · mist'],
    ['streaks', 'Rain streaks · rain'],
  ])
    contrast(weather, id, name, run, run, key, 'off');
}
table(
  'Art3 · village feature switches',
  'Each pair compares two 34-frame windows in the same daytime scene. The middle pair reverses the order. The sky continues moving. The mist switch leaves base haze in place. The rain switch suppresses visible streaks while other weather effects remain active.',
  pairHeader,
  weather,
);

const [surface, reflect, bypass] = wet;
const graphWindows = [];
for (const id of union(...wet)) {
  for (const [key, name] of [
    ['apron', 'Rain'],
    ['gloss', 'After rain'],
    ['dry', 'Clear'],
  ]) {
    contrast(pavement, id, name + ' · reflection term', surface.get(id), reflect.get(id), key);
    contrast(pavement, id, name + ' · wet surfaces', surface.get(id), bypass.get(id), key);
    const sets = wet.map((m) => [0, 1, 2].flatMap((i) => m.get(id)?.[key + '-on' + i] ?? []));
    if (sets.some((a) => a.length))
      graphWindows.push([
        id,
        name,
        ...sets.map((a) => (a.length ? size(a) + ' · ' + a.length + ' · ' + fmt(average(a)) : dash)),
      ]);
  }
}
table(
  'Art3 · pavement comparison',
  'The full surface, reflection cut and wet bypass use separate browser contexts. The reflection cut removes the reflected sky contribution. The wet bypass also resets shared wetness. Both contrasts use the same full surface reference and overlap. The bypass leaves terrain material calculations in place, so it cannot measure the whole terrain wetness cost. The clear view serves as a control for differences across runs. Window numbers match capture order, with no synchronization of animated weather.',
  pairHeader,
  pavement,
);
table(
  'Art3 · pavement measurements',
  'Cells show buffer, positive frame count and mean interval in milliseconds. Folder suffixes identify the three configurations. The capture stores the same on-window labels for each.',
  ['Run', 'Weather', 'Full surface', 'Reflection cut', 'Wet bypass'],
  graphWindows,
);

const layers = ['p25', 'p3'].map((b) => {
  const samples = read(b, 'layers-webgpu');
  for (const [key, data] of read(b, 'layers-webgpu-paired')) samples.set(key + ' paired', data);
  return samples;
});
const scenes = {
  clear: 'Village · clear',
  cloudy: 'Village · partly cloudy',
  mist: 'Village · morning mist',
  storm: 'Village · rain',
  dry: 'Pavement · clear',
  reflective: 'Pavement · after rain',
  combined: 'Pavement · rain',
};
const windows = (map, id, key) => [0, 1, 2].flatMap((i) => map.get(id)?.[key + i] ?? []);
const delta = (a, b) => (matched(a, b) ? signed(average(a) - average(b)) : dash);
function metrics(a) {
  if (!a.length) return [dash, dash, dash, dash, dash];
  return [size(a), a.length, fmt(1000 / average(a)), fmt(average(a)), fmt(percentile(a, 'dt', 0.95))];
}
const labels = (prefix) => ['buffer', 'frames', 'FPS', 'mean ms', 'p95 ms'].map((s) => prefix + ' ' + s);
const sceneRows = [],
  changeRows = [];
for (const id of union(...layers)) {
  for (const [key, name] of Object.entries(scenes)) {
    const [old, current] = layers.map((m) => windows(m, id, key));
    if (!old.length && !current.length) continue;
    if (matched(current, old)) {
      const before = percentile(old, 'tris');
      const after = percentile(current, 'tris');
      if (Math.abs(after - before) > before * 0.01)
        notes.add(
          id +
            ' · ' +
            name +
            ' submitted ' +
            before +
            ' vs ' +
            after +
            ' triangles at the same pose. Treat this as a scene comparison only.',
        );
    }
    sceneRows.push([
      id,
      name,
      ...metrics(old),
      ...metrics(current),
      delta(current, old),
      matched(current, old) ? signed(100 * (average(current) / average(old) - 1)) : dash,
    ]);
  }
  for (const [rain, clear, view] of [
    ['storm', 'clear', 'Village'],
    ['combined', 'dry', 'Pavement'],
  ]) {
    const pairs = layers.map((m) => [windows(m, id, rain), windows(m, id, clear)]);
    if (!pairs.some(([r, c]) => matched(r, c))) continue;
    const [a, b] = pairs;
    const shifts = pairs.map(([r, c]) => delta(r, c));
    const change =
      matched(a[0], b[0]) && !shifts.includes(dash)
        ? signed(average(b[0]) - average(b[1]) - (average(a[0]) - average(a[1])))
        : dash;
    changeRows.push([id, view, ...shifts, change]);
  }
}
table(
  'Weather by build',
  'Each scene requests three 36-frame windows at one camera pose. Comparisons use matching scene labels, tiers and buffer sizes. Differences are Phase 3 minus Phase 2.5. A build comparison includes all changes between builds. A complete scene contains 108 frames. Paired rows use a second pass with the scheduled Phase 2.5 build and the same four views in immediate succession on both builds. The initial pass predates the scheduling change and includes extra Phase 3 weather views.',
  ['Run', 'Scene', ...labels('2.5'), ...labels('3'), 'Δ ms', 'Δ %'],
  sceneRows,
);
table(
  'Rain compared with clear weather',
  'Each column subtracts the clear mean from the rainy mean for the same view. The final column shows how this difference changed between builds.',
  ['Run', 'View', '2.5 rain Δ ms', '3 rain Δ ms', 'Change in Δ ms'],
  changeRows,
);

const effects = [],
  comparisons = [];
const tours = ['p25', 'p3'].map((b) => read(b, 'tour-webgpu'));
const hidden = ['p25', 'p3'].map((b) => read(b, 'nofx-webgpu'));
for (const id of union(...tours, ...hidden)) {
  for (const phase of ['impact', 'smoke']) {
    const visible = tours.map((m) => m.get(id)?.[phase] ?? []);
    const off = hidden.map((m) => m.get(id)?.[phase] ?? []);
    for (const [i, build] of ['2.5', '3'].entries()) {
      for (const [capture, data] of [
        ['Tour', visible[i]],
        ['Hidden', off[i]],
      ]) {
        if (!data.length) continue;
        effects.push([
          id,
          build,
          phase,
          capture,
          ...metrics(data),
          fmt(average(data, 'cpu')),
          percentile(data, 'calls'),
          percentile(data, 'tris'),
        ]);
      }
    }
    const dimensions = new Set([...visible, ...off].flat().map((f) => size([f])));
    for (const buffer of dimensions) {
      const [v25, v3, h25, h3] = [...visible, ...off].map((frames) =>
        frames.filter((f) => size([f]) === buffer),
      );
      comparisons.push([
        id,
        phase,
        buffer,
        [v25, h25, v3, h3].map((a) => a.length || dash).join(' / '),
        delta(v25, h25),
        delta(v3, h3),
        delta(v3, v25),
        delta(h3, h25),
      ]);
    }
  }
}
table(
  'Explosion and smoke',
  'Impact covers the first 380 ms from the first observed crash frame. Smoke covers subsequent frames through the results screen. The hidden runs suppress the effects group while the simulation continues. The tour visits other viewpoints before the run. Adaptive resolution, first-use work and timing can differ.',
  [
    'Run',
    'Phase',
    'Window',
    'Capture',
    'Buffer',
    'Frames',
    'FPS',
    'Mean ms',
    'p95 ms',
    'CPU ms',
    'Calls',
    'Triangles',
  ],
  effects,
);
table(
  'Explosion and smoke differences',
  'Frames are grouped by recorded buffer size. Counts follow the order 2.5 tour / 2.5 hidden / 3 tour / 3 hidden. The first two differences compare tour minus hidden. The last two compare Phase 3 minus Phase 2.5. Each interval starts at the preceding frame, so transitions affect the first sample in a group. Small groups are particularly sensitive to individual slow frames.',
  [
    'Run',
    'Window',
    'Buffer',
    'Frame counts',
    '2.5 visible Δ ms',
    '3 visible Δ ms',
    'Tour build Δ ms',
    'Hidden build Δ ms',
  ],
  comparisons,
);
if (!weather.length && !graphWindows.length && !sceneRows.length && !effects.length)
  lines.push('No measured windows were available.', '');
if (notes.size) lines.push('## Capture notes', '', ...[...notes].map((n) => '- ' + n), '');
const file = join(root, 'features.md');
writeFileSync(file, lines.join('\n'));
console.log('Wrote ' + file);

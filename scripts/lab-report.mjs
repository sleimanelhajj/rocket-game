/** Generate a local report from lab-run captures. No browser or game imports. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

if (!process.argv[2]) throw Error('Usage: node scripts/lab-report.mjs <labRoot>');
const root = resolve(process.argv[2]);
if (!existsSync(root)) throw Error('Lab root does not exist');
const dash = '—';
const lines = ['# Performance lab', ''];
const notes = new Set();
const devices = new Set();
const runs = [];
const tiers = ['low', 'medium', 'high', 'ultra'];
const phases = ['p2', 'p25', 'p3'];

function folders(path) {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

function read(path) {
  if (!existsSync(path)) return;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    notes.add('Skipped unreadable file ' + path.slice(root.length + 1).replaceAll('\\', '/'));
  }
}

for (const phase of phases) {
  for (const folder of folders(join(root, phase))) {
    const match = /^(.+?)-(webgpu|webgl2?)(.*)$/.exec(folder);
    if (!match) continue;
    const [, mode, requested, suffix] = match;
    if (
      ![
        'matrix',
        'load',
        'early',
        'slow',
        'failed',
        'tour',
        'round',
        'stability',
        'trace',
        'series',
        'experiment',
        'nofx',
      ].includes(mode)
    )
      continue;
    const base = join(root, phase, folder);
    const machine = read(join(base, 'device.json'));
    const gpu = machine?.gpu?.devices?.[0];
    for (const id of folders(base)) {
      const data = read(join(base, id, 'data.json'));
      if (!data?.rows) continue;
      const tier = id.replace(/-\d+$/, '');
      const actual = data.pad?.backend ?? data.menu?.backend;
      const expected = requested.replace(/^webgl$/, 'webgl2');
      const backend = actual && actual !== expected ? expected + '→' + actual : expected;
      const key = [phase, backend, tier, suffix, data.width, data.height].join('/');
      const label = [phase, backend, tier, suffix].filter(Boolean).join(' ');
      const path = [phase, folder, id].join('/');
      if (actual && actual !== expected) notes.add(path + ' recorded ' + actual);
      const delivery = ['load', 'failed', 'slow'].includes(mode);
      if (!delivery && data.errors?.length)
        notes.add(path + ' logged ' + data.errors.length + ' warnings or errors');
      if (!(delivery ? data.warmPad : mode === 'early' ? data.pad : data.end))
        notes.add('Partial capture in ' + path);
      if (machine?.version)
        devices.add(
          ['Chrome ' + machine.version, gpu?.deviceString, gpu?.driverVersion].filter(Boolean).join(' · '),
        );
      runs.push({ phase, mode, tier, key, label, data, id });
    }
  }
}
runs.sort(
  (a, b) =>
    phases.indexOf(a.phase) - phases.indexOf(b.phase) ||
    tiers.indexOf(a.tier) - tiers.indexOf(b.tier) ||
    b.key.localeCompare(a.key),
);

const finite = Number.isFinite;
const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => (a.length ? sum(a) / a.length : undefined);
const max = (a) => (a.length ? a.reduce((x, y) => Math.max(x, y)) : undefined);
const fmt = (x, n = 2) => (finite(x) ? x.toFixed(n) : dash);
const mib = (x) => (finite(x) ? fmt(x / 1048576, 1) : dash);
const sorted = (a) => a.filter(finite).sort((a, b) => a - b);
const rank = (ordered, p = 0.5) => ordered[Math.ceil(ordered.length * p) - 1];
const median = (a) => rank(sorted(a));
const samples = (data, name) => (data.rows[name]?.frames ?? []).filter((f) => finite(f.dt) && f.dt > 0);
const mark = (snap, name) => snap?.marks?.find((m) => m[0] === name)?.[1];
const bytes = (snap) => {
  const sizes = snap?.res?.map((r) => r[3]);
  return sizes?.every(finite) ? sum(sizes) : undefined;
};
const seconds = (time) => fmt(time / 1000);
const escape = (x) =>
  String(x ?? dash)
    .replaceAll('|', '\\|')
    .replace(/[\n\r]+/g, ' ');

function table(title, headers, rows, caption = '') {
  if (!rows.length) return;
  if (rows.some((row) => row.length !== headers.length)) throw Error('Column mismatch in ' + title);
  const row = (cells) => '| ' + cells.map(escape).join(' | ') + ' |';
  lines.push('## ' + title, '');
  if (caption) lines.push(caption, '');
  lines.push(row(headers), row(headers.map(() => '---')), ...rows.map(row), '');
}

function groups(mode) {
  const all = new Map();
  for (const r of runs.filter((r) => r.mode === mode)) {
    if (!all.has(r.key)) all.set(r.key, []);
    all.get(r.key).push(r);
  }
  return [...all.values()];
}

function dimensions(frames) {
  const sizes = new Map();
  for (const { w, h } of frames) if (w && h) sizes.set(w + '×' + h, w * h);
  const keys = [...sizes.keys()].sort((a, b) => sizes.get(a) - sizes.get(b));
  return !keys.length ? dash : keys.length === 1 ? keys[0] : keys[0] + '–' + keys.at(-1);
}

function timing(frames) {
  const dt = sorted(frames.map((f) => f.dt));
  const n = dt.length;
  const means = (k) => fmt(mean(frames.map((f) => f[k]).filter(finite)));
  const at = (k) => median(frames.map((f) => f[k]));
  const fps = (ms) => fmt(1000 / ms);
  return [
    n,
    dimensions(frames),
    fps(mean(dt)),
    fps(rank(dt)),
    fps(mean(dt.slice(-Math.ceil(n * 0.01)))),
    fmt(mean(dt)),
    fmt(rank(dt, 0.95)),
    fmt(rank(dt, 0.99)),
    means('cpu'),
    means('env'),
    at('calls'),
    at('tris'),
  ];
}
const timingHeader = [
  'Frames',
  'Buffer',
  'FPS',
  'Median',
  '1% low',
  'Mean ms',
  'p95',
  'p99',
  'CPU',
  'Env',
  'Calls',
  'Triangles',
];

if (devices.size) lines.push([...devices].join(' · '), '');
const viewports = [
  ...new Set(
    runs.map(({ data: d }) => (d.width && d.height ? d.width + '×' + d.height : '')).filter(Boolean),
  ),
];
if (viewports.length) lines.push('Viewport in CSS pixels · ' + viewports.join(', '), '');
lines.push(
  'The report pools positive frame intervals within each row. FPS uses the reciprocal of the mean interval in seconds. Median FPS uses the reciprocal of the median interval. The 1% low uses the reciprocal of the mean of the slowest 1% of intervals, rounding the sample count up. With 100 frames or fewer, that is a single frame. Percentiles and medians use nearest rank.',
  '',
  'Buffer dimensions show the smallest and largest rendered sizes. CPU and environment update times are means in milliseconds. CPU includes the environment update. Calls and triangles are medians across submitted passes. A dash indicates unavailable data.',
  '',
);

const pad = [],
  memory = [],
  startup = [];
for (const group of groups('matrix')) {
  const label = group[0].label;
  const sets = group.map((r) => samples(r.data, 'pad')).filter((a) => a.length);
  const frames = sets.flat();
  if (!frames.length) continue;
  pad.push([label, sets.length, ...timing(frames)]);
  const values = (k) => frames.map((f) => f[k]).filter(finite);
  memory.push([
    label,
    ...['total', 'tex', 'heap'].map((k) => mib(median(values(k)))),
    mib(max(values('heap'))),
    ...['geos', 'textures', 'programs'].map((k) => median(values(k))),
    sets.map((a) => fmt(1000 / mean(a.map((f) => f.dt)))).join(' / '),
  ]);
}
table(
  'Pad comparison',
  ['Build and tier', 'Runs', ...timingHeader],
  pad,
  'Each matrix run requests 50 frames after a 15-frame warmup. Background placement may still be active. Standard matrix rows use the original capped buffer size with adaptive reductions disabled. The -native rows disable the preset pixel cap too. The -scheduled rows use the updated Phase 2.5 delivery queue. The -fallback row ran on a different backend and is excluded from the WebGPU average.',
);
table(
  'Pad memory and repeatability',
  [
    'Build and tier',
    'Renderer MiB',
    'Texture MiB',
    'JS MiB',
    'Peak JS MiB',
    'Geometries',
    'Textures',
    'Programs',
    'FPS by run',
  ],
  memory,
  'Medians use Three.js resource estimates and browser JS heap samples. Renderer totals include textures. Peak JS covers the sampled pad frames.',
);

const deliveryRows = [],
  transferRows = [];
const deliveryModes = ['load', 'early', 'slow', 'failed'];
for (const mode of deliveryModes)
  for (const group of groups(mode))
    for (const { label, id, data: d } of group) {
      const tag = [label, mode, id.split('-').at(-1)].join(' ');
      const { menu, pad, full, warmMenu, warmPad } = d;
      deliveryRows.push([
        tag,
        ...[
          mark(pad ?? menu, 'highland-menu'),
          menu?.t,
          d.workshop?.t,
          pad?.first ?? menu?.first,
          pad?.t,
          full?.t,
          warmMenu?.first,
          warmMenu?.t,
          warmPad?.t,
        ].map(seconds),
        d.errors?.length,
      ]);
      transferRows.push([
        tag,
        ...[menu, pad, full, warmMenu, warmPad].map((s) => bytes(s)),
        full?.res?.length,
      ]);
    }
table(
  'Delivery times',
  [
    'Run',
    'UI mark',
    'Menu',
    'Workshop',
    'First frame',
    'Pad',
    'Ready',
    'Warm first',
    'Warm menu',
    'Warm pad',
    'Notices',
  ],
  deliveryRows,
  'Seconds from navigation. Load and early use 50 Mbps with 40 ms latency. Slow uses 8 Mbps with 120 ms latency. Failed blocks selected optional assets. Notices count recorded warnings and errors. Warm times come from a second navigation in the same page. Request interception in the failed test disables HTTP caching.',
);
if (deliveryRows.length)
  lines.push(
    'The UI mark precedes paint. Early waits for visible menu and workshop buttons. Other delivery runs wait for a rendered frame and removal of the loading panel before entering the workshop. First frame records the start of the first rendered update. Pad is the observed interactive checkpoint. Ready follows the environment wait, network idle and a 300 ms delay.',
    '',
  );
table(
  'Resource transfer',
  ['Run', 'Menu B', 'Pad B', 'Ready B', 'Warm menu B', 'Warm pad B', 'Ready entries'],
  transferRows,
  'Cumulative Resource Timing transferSize in bytes at each checkpoint, including reported headers and excluding the navigation document. Warm counts start at the second navigation.',
);

for (const mode of ['matrix', ...deliveryModes])
  for (const group of groups(mode)) {
    const captures = group.map((r) => r.data.pad).filter(Boolean);
    if (!captures.length) continue;
    const mid = (fn) => median(captures.map(fn));
    const warmup = (s) => mark(s, 'shader-finish') - mark(s, 'shader-start');
    const task = (s, fn) => (s.long ? fn(s.long.map((e) => e[1])) : undefined);
    startup.push([
      group[0].label + ' ' + mode,
      captures.length,
      seconds(mid((s) => s.first)),
      seconds(mid((s) => s.t)),
      fmt(mid(warmup), 0),
      mid((s) =>
        s.backend === 'webgl2'
          ? undefined
          : s.shader?.filter((e) => /^createRenderPipeline/.test(e[0])).length,
      ),
      mid((s) => s.decode?.length),
      fmt(
        mid((s) => max(s.decode?.map((e) => e[3]) ?? [])),
        0,
      ),
      mid((s) => s.long?.length),
      fmt(
        mid((s) => task(s, sum)),
        0,
      ),
      fmt(
        mid((s) => task(s, max)),
        0,
      ),
    ]);
  }
table(
  'Startup through the pad',
  [
    'Build and test',
    'Runs',
    'First s',
    'Pad s',
    'Warmup ms',
    'Pipelines',
    'Bitmaps',
    'Max bitmap ms',
    'Long tasks',
    'Total ms',
    'Longest ms',
  ],
  startup,
  'Each column is the median of the available cold runs. Warmup measures elapsed time between shader markers. Pipeline and bitmap counts cover instrumented WebGPU pipeline creation and createImageBitmap. Long task durations cover the entire navigation through the pad.',
);

function scenarioRows(mode, names) {
  const result = [];
  for (const group of groups(mode)) {
    const scenes = names ?? [...new Set(group.flatMap((r) => Object.keys(r.data.rows)))];
    for (const name of scenes) {
      let frames = group.flatMap((r) => samples(r.data, name));
      let source = group[0].label;
      if (mode === 'tour' && name === 'retry' && !frames.length) {
        frames = runs
          .filter((r) => r.mode === 'round' && r.key === group[0].key)
          .flatMap((r) => samples(r.data, name));
        source += ' (round)';
      }
      if (frames.length) result.push([source, name, ...timing(frames)]);
      else if (names && group.some((r) => r.data.rows[name])) result.push([source, name, ...timing([])]);
    }
  }
  return result;
}

const sceneHeader = ['Build and tier', 'Scene', ...timingHeader];
const tour = [
  'menu',
  'workshop',
  'pad',
  'woodland',
  'village',
  'aerial',
  'return',
  'ignition',
  'flight',
  'impact',
  'smoke',
  'replay',
  'retry',
];
table(
  'Scene tour',
  sceneHeader,
  scenarioRows('tour', tour),
  'The menu has a frame cap. Named viewpoints use fixed poses. A retry marked “round” comes from a separate capture at the same tier, viewport and backend.',
);
table('Repeated pad windows', sceneHeader, scenarioRows('series'));
table('Recorded round', sceneHeader, scenarioRows('round'));
table('Particle visibility test', sceneHeader, scenarioRows('nofx'));
table(
  'Streaming trace',
  sceneHeader,
  scenarioRows('trace'),
  'The streaming window also contains menu and workshop transitions and the initial pad sample.',
);

const rounds = [],
  retained = [],
  transitions = [],
  phasesPlayed = [],
  trace = [];
for (const { label, id, mode, data: d } of runs) {
  const tag = label + ' ' + mode + ' ' + id.split('-').at(-1);
  if (mode === 'stability' && d.rounds?.length) {
    const all = [];
    for (const [i, r] of d.rounds.entries()) {
      const frames = (r.frames ?? []).filter((f) => finite(f.dt) && f.dt > 0);
      all.push(...frames);
      const dt = sorted(frames.map((f) => f.dt));
      const end = r.end;
      const counts = r.counts;
      if (r.retained) {
        retained.push([
          tag,
          i + 1,
          mib(r.retained.JSHeapUsedSize),
          r.retained.Nodes,
          r.retained.JSEventListeners,
          end?.particles?.smoke,
          end?.particles?.fire,
        ]);
      }
      rounds.push([
        tag,
        i + 1,
        frames.length,
        dimensions(frames),
        fmt(1000 / mean(dt)),
        fmt(rank(dt, 0.95)),
        mib(end?.total),
        mib(end?.tex),
        mib(end?.heap),
        mib(counts?.JSHeapUsedSize),
        end?.geos,
        end?.textures,
        end?.programs,
        counts?.Nodes,
        counts?.JSEventListeners,
      ]);
    }
    for (const flat of [false, true]) {
      const attempts = d.rounds.filter((r) => finite(r.resultsAt) && r.cutBlur === flat);
      if (!attempts.length) continue;
      const peak = (list) => max(list.map((f) => f.dt));
      const before = [],
        after = [];
      for (const r of attempts) {
        before.push(peak(r.frames.filter((f) => f.t < r.resultsAt)));
        after.push(peak(r.frames.filter((f) => f.t >= r.resultsAt)));
      }
      transitions.push([
        tag,
        flat ? 'Off' : '6px',
        attempts.length,
        fmt(median(before)),
        fmt(max(before)),
        after.filter(finite).length,
        fmt(median(after)),
        fmt(max(after)),
      ]);
    }
    for (const phase of ['ignition', 'flight', 'impact', 'smoke']) {
      const frames = all.filter((f) => f.phase === phase);
      if (frames.length) phasesPlayed.push([tag, phase, ...timing(frames)]);
    }
  }
  if (!Array.isArray(d.traces)) continue;
  function events(re) {
    const ms = d.traces.filter((t) => re.test(t[0]) && finite(t[2])).map((t) => t[2] / 1000);
    return [ms.length, fmt(sum(ms), 1), fmt(max(ms), 1)];
  }
  trace.push([
    tag,
    ...events(/^MinorGC$/i),
    ...events(/^MajorGC$/i),
    ...events(/^V8\.GCIncrementalMarking$/i),
    ...events(/^(Decode Image|ImageDecodeTask)$/i),
    d.end?.long?.length,
    fmt(max(d.end?.long?.map((e) => e[1]) ?? []), 0),
  ]);
}
table(
  'Repeated rounds',
  [
    'Run',
    'Round',
    'Frames',
    'Buffer',
    'FPS',
    'p95 ms',
    'Renderer MiB',
    'Texture MiB',
    'JS MiB',
    'CDP JS MiB',
    'Geometries',
    'Textures',
    'Programs',
    'DOM nodes',
    'Listeners',
  ],
  rounds,
  'Timing covers the recorded run through results. Resource counts and browser heap samples come from the end of the retry window. CDP reports a separate heap measurement after retry.',
);
table(
  'Results transition',
  [
    'Run',
    'Panel blur',
    'Rounds',
    'Median peak before',
    'Worst before',
    'Observed after',
    'Median peak after',
    'Worst after',
  ],
  transitions,
  'For each round the longest frame interval in ms is grouped by whether the frame started before or after the results panel entered the DOM. The panel is observed only until the automated click target is available. The extended session alternates two blurred and two unblurred panels, starting in the middle of a blurred pair. The final CSS uses the unblurred results panel. Other benchmark captures predate this change.',
);
table(
  'Retry retention',
  ['Run', 'Round', 'CDP JS MiB', 'DOM nodes', 'Listeners', 'Smoke', 'Fire'],
  retained,
  'Chrome heap and DOM counters after explicit collection outside the timed run. Particle counts come from the preceding retry frame. Traces for these sessions include the requested collections. The lab itself retains frame, pipeline and timing data.',
);
table(
  'Repeated rounds by phase',
  sceneHeader,
  phasesPlayed,
  'Includes every saved round, with phases taken from individual frame records.',
);
table(
  'Trace events',
  [
    'Run',
    'Minor GC',
    'ms',
    'Max',
    'Major GC',
    'ms',
    'Max',
    'Incremental',
    'ms',
    'Max',
    'Image decode',
    'ms',
    'Max',
    'Long tasks',
    'Longest ms',
  ],
  trace,
  'Each event group shows count, summed duration and longest duration in milliseconds across the whole trace. Events can overlap. GC counts use top-level MinorGC and MajorGC entries. Incremental marking appears separately.',
);

const cuts = [];
for (const { mode, label, id, data: d } of runs)
  if (mode === 'experiment') {
    for (const name of Object.keys(d.rows)) {
      const frames = samples(d, name);
      if (!frames.length) continue;
      const gpu = frames.map((f) => f.gpu).filter((x) => x > 0 && finite(x));
      const [n, size, fps, , , ms, p95, , cpu, , calls, tris] = timing(frames);
      cuts.push([
        label + ' ' + id.split('-').at(-1),
        name,
        n,
        size,
        fps,
        ms,
        p95,
        cpu,
        fmt(median(gpu)),
        new Set(gpu).size,
        calls,
        tris,
        frames.filter((f) => f.dt >= 750).length,
      ]);
    }
  }
table(
  'Isolated rendering experiments',
  [
    'Run',
    'Window',
    'Frames',
    'Buffer',
    'FPS',
    'Mean ms',
    'p95',
    'CPU',
    'GPU',
    'Unique GPU',
    'Calls',
    'Triangles',
    '≥750 ms',
  ],
  cuts,
  'The initial pad updates normally. Subsequent windows hold the scene and vary the named feature. GPU shows the median positive timestamp reading in milliseconds. Asynchronous readings can repeat across frames. The last column counts unusually long frame intervals. The initial Phase 2 capture entered a 1 Hz cadence. Keep the affected rows for diagnosis and exclude them from cost comparisons.',
);
if (notes.size) lines.push('## Capture notes', '', ...[...notes].map((s) => '- ' + escape(s)), '');
if (!runs.length) lines.push('No matching captures were available.', '');
const file = join(root, 'summary.md');
writeFileSync(file, lines.join('\n'));
console.log('Read ' + runs.length + ' captures and wrote ' + file);

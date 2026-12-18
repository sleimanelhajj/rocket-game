/** Headed Chrome, production artifact only, localhost. See docs/performance.md */
import { createRequire } from 'node:module';
import { resolve, extname, sep, join } from 'node:path';
import { existsSync, readFileSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createServer } from 'node:http';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const [base, mode = 'experiment', tiers = 'high', backend = 'webgpu', times = '1', suffix = ''] =
  process.argv.slice(2);
const root = resolve(base, 'bundle'),
  out = resolve(base, mode + '-' + backend + suffix);
mkdirSync(out, { recursive: true });
const cache = new Map();
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost').pathname;
  const path = resolve(root, '.' + (url === '/' ? '/index.html' : url));
  if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }
  const ext = extname(path),
    zip = /^\.(js|css|html|json)$/.test(ext);
  if (!cache.has(path)) {
    const data = readFileSync(path);
    cache.set(path, zip ? gzipSync(data) : data);
  }
  const data = cache.get(path);
  const mime =
    {
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.html': 'text/html',
      '.json': 'application/json',
      '.webp': 'image/webp',
      '.png': 'image/png',
      '.glb': 'model/gltf-binary',
    }[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': data.length,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public,max-age=31536000,immutable',
    ...(zip ? { 'Content-Encoding': 'gzip' } : {}),
  });
  res.end(data);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port + '/' + (backend === 'webgl' ? '?webgl=1' : '');
const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    '--enable-gpu',
    '--disable-features=CalculateNativeWinOcclusion,UseEcoQoSForBackgroundProcess,IntensiveWakeUpThrottling',
    '--start-maximized',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--enable-precise-memory-info',
    '--no-first-run',
  ],
});
const rootSession = await browser.newBrowserCDPSession();
const { gpu } = await rootSession.send('SystemInfo.getInfo');
console.log(browser.version(), gpu.devices[0].deviceString, gpu.auxAttributes.glRenderer);
writeFileSync(join(out, 'device.json'), JSON.stringify({ version: browser.version(), gpu }, null, 2));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n) => Math.round(n * 100) / 100;
function summary(sample) {
  const a = sample.filter((x) => x.dt > 0),
    n = a.length;
  if (!n) return {};
  const sorted = (k) => a.map((f) => f[k]).sort((x, y) => x - y),
    mean = (b) => b.reduce((x, y) => x + y, 0) / b.length;
  const at = (k, p = 0.5) => sorted(k)[Math.ceil(n * p) - 1];
  return {
    n,
    fps: round(1000 / mean(sorted('dt'))),
    med: round(1000 / at('dt')),
    low: round(1000 / mean(sorted('dt').slice(-Math.ceil(0.01 * n)))),
    ms: round(mean(sorted('dt'))),
    p95: round(at('dt', 0.95)),
    p99: round(at('dt', 0.99)),
    cpu: round(mean(sorted('cpu'))),
    env: round(mean(sorted('env'))),
    gpu: round(at('gpu')),
    calls: at('calls'),
    tris: at('tris'),
    tex: at('tex'),
    mem: at('total'),
    size: at('w') + 'x' + at('h'),
    minW: at('w', 0.01),
    programs: at('programs'),
  };
}
async function run(tier, repeat) {
  const id = tier + '-' + repeat,
    dir = join(out, id);
  mkdirSync(dir, { recursive: true });
  const width = 1920,
    height = 1080;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.bringToFront();
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  const network = (mb, latency) =>
    cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency,
      downloadThroughput: (mb * 1e6) / 8,
      uploadThroughput: 5e6 / 8,
    });
  if (mode === 'load' || mode === 'experiment' || mode === 'early') await network(50, 40);
  if (mode === 'failed')
    await page.route(/(cirques\.|vegetation-02\.|stratum-\d\.|plumes\.)/, (route) => route.abort());
  if (mode === 'slow') await network(8, 120);
  const traces = [];
  if (mode === 'stability' || mode === 'trace') {
    cdp.on('Tracing.dataCollected', ({ value }) => {
      for (const e of value)
        if (
          e.dur &&
          /^(MinorGC|MajorGC|V8.GCScavenger|V8.GCCompactor|Decode Image|ImageDecodeTask|V8.GCIncrementalMarking)$/i.test(
            e.name,
          )
        )
          traces.push([e.name, e.ts, e.dur]);
    });
    await cdp.send('Tracing.start', {
      categories: 'v8,devtools.timeline,disabled-by-default-v8.gc',
      transferMode: 'ReportEvents',
    });
  }
  const errors = [],
    rows = {},
    data = { id, width, height, mode, backend, rows, errors };
  const save = () => writeFileSync(join(dir, 'data.json'), JSON.stringify(data));
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('error', e.message.slice(0, 140));
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') {
      const s = m.text().slice(0, 210);
      if (errors.length < 7) console.log('notice', s);
      errors.push(s);
    }
  });
  await page.addInitScript(
    ({ tier, useGpu, opts, weather, time, fixed, film }) => {
      window.auditFixed = fixed;
      window.auditCut = opts.auditCut || '';
      delete opts.auditCut;
      if (film) {
        const raf = window.requestAnimationFrame.bind(window);
        let clock = 0,
          queue = [];
        window.requestAnimationFrame = (fn) =>
          window.stepping
            ? queue.push(fn)
            : raf((t) => {
                clock = t;
                fn(t);
              });
        window.nextFilmFrame = (dt) => {
          clock += dt;
          const q = queue;
          queue = [];
          for (const cb of q) cb(clock);
        };
      }
      window.auditTier = tier;
      window.auditGpu = useGpu;
      window.auditOverrides = opts;
      localStorage.setItem('flight.presentation.v1', JSON.stringify({ time, weather, ambient: true }));
      let seed = 241215;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      window.longTasks = [];
      window.decoding = [];
      window.shaders = [];
      new PerformanceObserver((list) =>
        window.longTasks.push(...list.getEntries().map((e) => [e.startTime, e.duration])),
      ).observe({ type: 'longtask', buffered: true });
      const decode = window.createImageBitmap;
      window.createImageBitmap = async (...args) => {
        const t = performance.now();
        const img = await decode(...args);
        window.decoding.push([img.width, img.height, t, performance.now() - t]);
        return img;
      };
      for (const name of ['createRenderPipeline', 'createRenderPipelineAsync', 'createShaderModule']) {
        const proto = window.GPUDevice?.prototype;
        if (!proto) continue;
        const src = proto[name];
        proto[name] = function (...args) {
          const t = performance.now();
          const a = src.apply(this, args);
          const done = () => window.shaders.push([name, t, performance.now() - t]);
          if (a.then) a.then(done, done);
          else done();
          return a;
        };
      }
    },
    {
      tier,
      fixed: ['matrix', 'experiment', 'series', 'weather', 'layers', 'film', 'isolate'].includes(mode),
      film: mode === 'film',
      useGpu: mode === 'experiment',
      opts: JSON.parse(process.env.OVERRIDES || '{}'),
      weather: process.env.WEATHER || 'clear',
      time: process.env.TIME_OF_DAY || 'day',
    },
  );
  const click = async (name) => page.getByRole('button', { name, exact: true }).first().click();
  const shot = async (name) => {
    if (!repeat && mode !== 'matrix') await page.screenshot({ path: join(dir, name + '.jpg'), quality: 90 });
  };
  const metrics = async () =>
    Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const dump = async () =>
    page.evaluate(() => ({
      t: performance.now(),
      first: lab.frames[0]?.t,
      device: lab.deviceInfo,
      track: lab.track,
      backend: lab.backend,
      dt: lab.frames.length,
      long: window.longTasks,
      decode: window.decoding,
      shader: window.shaders,
      marks: performance.getEntriesByType('mark').map((e) => [e.name, e.startTime]),
      res: performance
        .getEntriesByType('resource')
        .map((r) => [
          r.name.split('/').pop(),
          Math.round(r.startTime),
          Math.round(r.responseEnd),
          r.transferSize,
          r.encodedBodySize,
        ]),
      heap: performance.memory.usedJSHeapSize,
    }));
  const measure = async (name, n = 26, warm = 7) => {
    const frames = await page.evaluate(
      async ({ n, warm }) => {
        const start = lab.frames.length;
        while (lab.frames.length < start + warm + n) await new Promise(requestAnimationFrame);
        return lab.frames.slice(start + warm, start + warm + n);
      },
      { n, warm },
    );
    const stats = summary(frames);
    rows[name] = { stats, frames };
    save();
    console.log(id, name, stats.fps, stats.ms, stats.cpu, stats.gpu, stats.calls, stats.tris, stats.size);
  };
  const menu = async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.lab?.frames?.length > 0 && !document.querySelector('#loading'));
    return dump();
  };
  const startPad = async () => {
    await click('Distance Run');
    await click('Play');
    await page.locator('.hud--pad').waitFor();
    await page.waitForFunction(() => lab.frames.at(-1).phase === 'pad');
    return dump();
  };
  const full = async () => {
    await page.evaluate(() => lab.ready());
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    return dump();
  };
  if (mode === 'early') {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Distance Run', exact: true }).waitFor();
    data.menu = await page.evaluate(() => ({ t: performance.now() }));
    save();
    await click('Distance Run');
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
    data.workshop = await page.evaluate(() => ({ t: performance.now() }));
    save();
    await click('Play');
    await page.waitForFunction(() => window.lab?.frames.at(-1)?.phase === 'pad');
    data.pad = await dump();
    save();
    await page.close();
    return;
  }
  data.menu = await menu();
  console.log(
    id,
    'menu',
    Math.round(data.menu.first),
    Math.round(data.menu.t),
    data.menu.device,
    data.menu.backend,
    data.menu.track,
  );
  save();
  if (mode === 'load' || mode === 'slow' || mode === 'failed') {
    data.pad = await startPad();
    save();
    data.full = await full();
    save();
    data.warmMenu = await menu();
    data.warmPad = await startPad();
    save();
    await page.close();
    return;
  }
  if (mode === 'tour') {
    await full();
    await measure('menu', 21);
    await shot('menu');
    await click('Distance Run');
    await full();
    await measure('workshop', 24);
    await shot('workshop');
    await click('Play');
    await page.locator('.hud--pad').waitFor();
    data.pad = await dump();
  } else data.pad = await startPad();
  console.log('interactive', Math.round(data.pad.t));
  save();
  data.full = await full();
  data.before = await metrics();
  save();
  console.log(
    'full',
    Math.round(data.full.t),
    data.full.res.reduce((n, r) => n + r[3], 0),
  );
  await measure('pad', mode === 'matrix' ? 50 : 30, 15);
  await shot('pad');
  if (mode === 'weather' || mode === 'layers' || mode === 'isolate') {
    const village = [-347, 17, 25305, -406, 4, 25246, 55];
    const mountain = [43, 180, 25139, -820, 100, 21639, 40];
    const concrete = [2, 1.4, 26006, 7, 0, 26000, 62];
    const lowSun = [-4.4, 0.88, 26009, -6, 1.7, 25992, 61];
    const forest = [-155, 2.2, 25717, -208, 3, 25623, 68];
    const edge = [-48, 5, 25787, -172, 6, 25707, 60];
    const shots = {
      clear: ['day', 'clear', village],
      partly: ['day', 'partly', village],
      golden: ['sunset', 'partly', [-335, 28, 25348, -392, 27, 25094, 57]],
      overcast: ['day', 'cloudy', village],
      drizzle: ['day', 'drizzle', forest],
      mist: ['morning', 'mist', edge],
      downpour: ['day', 'rain', village],
      concrete: ['day', 'rain', concrete],
      puddles: ['sunset', 'after', lowSun],
      after: ['day', 'after', [2, 1.02, 26006, 7, 0.52, 26000, 60]],
      mountains: ['morning', 'partly', mountain],
      seashore: ['sunset', 'after', [-22369.5, 1.9, 24001, -22396.5, 0.6, 23971, 64]],
      wetpad: ['day', 'after', null],
      forestrain: ['day', 'rain', edge],
      wetroad: ['day', 'after', [-363, 1.7, 25293, -389, 1.4, 25251, 62]],
    };
    const isolation = {
      clear: ['day', 'clear', village],
      cloudy: ['day', 'partly', village],
      mist: ['morning', 'mist', village],
      storm: ['day', 'rain', village],
      dry: ['day', 'clear', concrete],
      reflective: ['day', 'after', concrete],
      combined: ['day', 'rain', concrete],
    };
    if (mode === 'isolate') {
      const cut = await page.evaluate(() => window.auditCut);
      const graph = cut === 'reflect' || cut === 'wet' || cut === 'surface';
      const pairs = graph
        ? [
            ['apron', 'rain', concrete],
            ['gloss', 'after', concrete],
            ['dry', 'clear', concrete],
          ]
        : [
            ['light', 'partly', village],
            ['cloud', 'partly', village],
            ['banks', 'mist', village],
            ['streaks', 'rain', village],
          ];
      for (const [key, weather, pose] of pairs) {
        await page.evaluate(
          ([w, p]) => {
            lab.animate = true;
            lab.pose = p;
            lab.sky('day', w, true);
          },
          [weather, pose],
        );
        for (let i = 0; i < 3; i++) {
          for (const off of graph ? [false] : i === 1 ? [true, false] : [false, true]) {
            if (!graph) await page.evaluate((value) => (window.auditCut = value), off ? key : '');
            await measure(key + (off ? '-off' : '-on') + i, 34, i === 0 && !off ? 36 : 7);
          }
        }
      }
      data.end = await dump();
      save();
      await page.close();
      return;
    }
    const poses = process.env.POSES ? JSON.parse(process.env.POSES) : mode === 'layers' ? isolation : shots;
    await page.addStyleTag({ content: '.game-root__ui{visibility:hidden}' });
    for (const [key, [time, weather, pose]] of Object.entries(poses)) {
      await page.evaluate(
        ([t, w, p]) => {
          lab.animate = true;
          lab.pose = p;
          lab.sky(t, w, true);
        },
        [time, weather, pose],
      );
      if (mode === 'layers') {
        for (let i = 0; i < 3; i++) await measure(key + i, 36, i === 0 ? 40 : 6);
      } else {
        await measure(key, 16, 30);
        await shot(key);
      }
    }
  }
  if (mode === 'film') {
    await page.addStyleTag({ content: '.game-root__ui {visibility:hidden}' });
    await page.evaluate(() => (window.stepping = true));
    await pause(500);
    const step = async (ms) =>
      page.evaluate((ms) => {
        nextFilmFrame(ms);
        return lab.frames.at(-1).phase;
      }, ms);
    await step(33);
    await page.keyboard.press('Space');
    let p = '',
      i = 0;
    while (p !== 'impact' && i++ < 720) p = await step(1000 / 30);
    if (p !== 'impact') throw Error('Did not reach impact (' + p + ')');
    for (let k = 0; k < 72; k++) {
      if (k) await step(1000 / 36);
      const snap = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 89,
        fromSurface: true,
      });
      writeFileSync(
        join(dir, 'impact-' + String(k).padStart(3, '0') + '.jpg'),
        Buffer.from(snap.data, 'base64'),
      );
    }
    console.log(id, 'captured impact');
    save();
    await page.close();
    return;
  }
  if (mode === 'movie' || mode === 'weatherfilm') {
    const captures = [];
    let count = 0;
    const estate = [-347, 17, 25305, -406, 4, 25246, 55];
    const slab = [2, 1.09, 26006, 7, 0.15, 26000, 62];
    const sunset = [-4.4, 0.88, 26009, -6, 1.7, 25992, 61];
    const fronts = [
      ['day', 'clear', estate, 'Clear daylight'],
      ['day', 'partly', estate, 'Passing clouds'],
      ['day', 'cloudy', estate, 'Overcast'],
      ['day', 'rain', estate, 'Heavy rain'],
      ['day', 'rain', slab, 'Rain on the apron'],
      ['day', 'after', slab, 'After rain'],
      ['sunset', 'after', sunset, 'Golden hour'],
    ];
    if (mode === 'weatherfilm') {
      await page.addStyleTag({ content: '.game-root__ui{visibility:hidden} #fps-clock{display:none}' });
      await page.evaluate((p) => {
        lab.animate = true;
        lab.pose = p;
        lab.sky('day', 'clear', true);
        const title = document.createElement('div');
        title.id = 'conditions';
        title.textContent = 'Clear daylight';
        title.style.cssText =
          'position:fixed;left:3%;bottom:6%;color:#fff;background:rgba(8,20,26,.74);border-left:4px solid #ffbd50;letter-spacing:.07em;padding:.55em .95em;font:500 26px system-ui';
        document.body.appendChild(title);
      }, estate);
      await measure('camera', 14, 36);
    }
    await page.evaluate(() => {
      const badge = document.createElement('div');
      badge.id = 'fps-clock';
      badge.style.cssText =
        'position:fixed;z-index:100;top:66px;right:24px;background:#0b141beb;color:#e5fff2;font:600 22px monospace;padding:6px 12px;border-radius:4px';
      document.body.appendChild(badge);
      lab.record = true;
    });
    cdp.on('Page.screencastFrame', (event) => {
      cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {});
      const f = 'shot-' + String(count++).padStart(5, '0') + '.jpg';
      writeFileSync(join(dir, f), Buffer.from(event.data, 'base64'));
      captures.push([f, event.metadata.timestamp]);
    });
    await cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 84,
      maxWidth: 1920,
      maxHeight: 1080,
      everyNthFrame: 1,
    });
    if (mode === 'movie') {
      await pause(1400);
      await page.keyboard.press('Space');
      await page.getByRole('button', { name: 'Retry', exact: true }).first().waitFor();
      await pause(1250);
    } else {
      for (const [t, w, pose, title] of fronts) {
        await page.evaluate(
          ([t, w, p, title]) => {
            document.querySelector('#conditions').textContent = title;
            lab.animate = true;
            lab.sky(t, w);
            lab.pose = p;
          },
          [t, w, pose, title],
        );
        await pause(3500);
      }
    }
    await cdp.send('Page.stopScreencast');
    await pause(300);
    writeFileSync(
      join(dir, 'take.txt'),
      captures
        .map(
          ([f, t], i) =>
            "file '" +
            f +
            "'\noption framerate 1000\nduration " +
            (captures[i + 1] ? Math.max(0.001, captures[i + 1][1] - t) : 0.05),
        )
        .join('\n'),
    );
    data.capture = { frames: count, timing: captures };
    data.actual = summary(await page.evaluate(() => lab.frames.slice()));
    console.log(id, data.actual.fps, count, 'recorded');
    save();
    await page.close();
    return;
  }
  if (mode === 'series') {
    for (let i = 0; i < 3; i++) await measure('steady' + i, 60, 12);
  }
  if (mode === 'trace') {
    const costs = await page.evaluate(() => lab.frames);
    rows.streaming = { stats: summary(costs), frames: costs };
    save();
  }
  if (mode === 'experiment') {
    data.nodes = await page.evaluate(() => lab.list());
    await page.evaluate(() => (lab.hold = true));
    for (const key of (
      process.env.CUTS ||
      'control,shadows,trees,grass,verge,terrain,water,range,sky,buildings,course,particles,vegetation,backdrop,fog,post,restore'
    ).split(',')) {
      await page.evaluate((k) => lab.off(k), key);
      await measure(key, 18, 7);
    }
  }
  if (
    mode === 'tour' ||
    mode === 'stability' ||
    mode === 'retention' ||
    mode === 'nofx' ||
    mode === 'round'
  ) {
    if (mode === 'nofx') {
      await page.evaluate(() => lab.off('particles'));
      await measure('no-particles', 18, 16);
    }
    if (mode === 'tour') {
      for (const [name, pose] of Object.entries({
        woodland: [-155, 2.2, 25717, -208, 3, 25623, 68],
        village: [-347, 17, 25305, -406, 4, 25246, 55],
        aerial: [-1100, 1650, 25860, 220, 22, 23760, 57],
      })) {
        await page.evaluate((p) => (lab.pose = p), pose);
        await measure(name, 20, 20);
        await shot(name);
      }
      await page.evaluate(() => (lab.pose = null));
      await measure('return', 10, 12);
    }
    data.rounds = [];
    const rounds = mode === 'stability' ? Number(process.env.ROUNDS ?? 10) : mode === 'retention' ? 4 : 1;
    if (!Number.isSafeInteger(rounds) || rounds < 1) throw Error('Invalid round count');
    const testBlur = mode === 'stability' && process.env.TEST_RESULTS_BLUR === '1';
    if (testBlur) {
      await page.addStyleTag({
        content:
          'html:not(.flat-results) .garage--results .garage__sheet { backdrop-filter: blur(var(--blur-panel)) }',
      });
    }
    for (let q = 0; q < rounds; q++) {
      const cutBlur = testBlur && (q % 4 === 1 || q % 4 === 2);
      await page.evaluate(
        (flat) => {
          lab.frames.length = 0;
          if (flat == null) return;
          document.documentElement.classList.toggle('flat-results', flat);
          if (lab.resultsObserver) lab.resultsObserver.disconnect();
          lab.resultsAt = null;
          lab.resultsObserver = new MutationObserver(() => {
            if (!document.querySelector('.garage--results')) return;
            lab.resultsAt = performance.now();
            lab.resultsObserver.disconnect();
          });
          lab.resultsObserver.observe(document.body, { childList: true, subtree: true });
        },
        testBlur ? cutBlur : null,
      );
      await page.keyboard.press('Space');
      await page.getByRole('button', { name: 'Retry', exact: true }).first().waitFor();
      const result = (await page.locator('body').innerText()).slice(0, 350);
      const frames = await page.evaluate(() => lab.frames.slice());
      console.log(id, 'round', q + 1, result.slice(0, 42).replaceAll('\n', ' '), summary(frames).fps);
      for (const name of ['ignition', 'flight', 'impact', 'smoke']) {
        const a = frames.filter((f) => f.phase === name);
        rows[name] = { stats: summary(a), frames: a };
      }
      if (mode === 'tour' || mode === 'round') {
        const replay = page.getByRole('button', { name: /replay/i }).first();
        if (await replay.isVisible()) {
          await replay.click();
          await measure('replay', 16, 4);
          await click('Results');
          await page.getByRole('button', { name: 'Retry', exact: true }).first().waitFor();
        }
      }
      await click('Retry');
      await page.locator('.hud--pad').waitFor();
      await measure('retry', 15, 4);
      const counts = await metrics();
      let retained;
      if (mode === 'retention' || (mode === 'stability' && (q === 0 || q === rounds - 1))) {
        // Outside the timed flight and retry. DOM counters include dead nodes until a major collection.
        await cdp.send('HeapProfiler.collectGarbage');
        retained = await metrics();
      }
      data.rounds.push({
        result,
        cutBlur,
        resultsAt: await page.evaluate(() => lab.resultsAt),
        frames,
        counts,
        retained,
        end: rows.retry.frames.at(-1),
        stats: summary(frames),
      });
      save();
    }
  }
  if (mode === 'stability' || mode === 'trace') {
    const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.end');
    await done;
    data.traces = traces;
  }
  data.end = await dump();
  data.after = await metrics();
  save();
  await page.close();
}
try {
  for (let i = 0; i < Number(times); i++) for (const tier of tiers.split(',')) await run(tier, i);
} finally {
  await browser.close();
  server.close();
}

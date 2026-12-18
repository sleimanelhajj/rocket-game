/** QA only. No hook or global is imported into the game build.
 * Run from the repo root with Playwright Core available. See docs/specs/range-presentation.md.
 */
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const [mode = 'capture', output = 'round-review', tier = 'high', widthText = '1280', roundsText = '1'] =
  process.argv.slice(2);
const dir = resolve(output);
const root = resolve(process.env.ROUND_ROOT || '.');
const width = Number(widthText),
  height = Number(process.env.HEIGHT || Math.round((width * 9) / 16));
const rounds = Number(roundsText);
const fixed = mode === 'capture';
const fps = Number(process.env.RATE || 30);
const filmImpact = fixed && process.env.FILM_IMPACT === '1';
if (filmImpact) mkdirSync(join(dir, 'frames'), { recursive: true });
const overrides = JSON.parse(process.env.GRAPHICS || '{}');
const frames = [],
  errors = [],
  checks = [];
mkdirSync(dir, { recursive: true });
if (!['low', 'medium', 'high', 'ultra'].includes(tier) || !['capture', 'timing', 'movie'].includes(mode))
  throw Error('Invalid option');
// Inject into the local test server only. The same views can be run on 7011793.
function review(ctx, rig, fx, loop, distance, ui, site, presenter, graphics, env, scenery, driver) {
  const { renderer } = ctx;
  const info = renderer.info;
  info.autoReset = false;
  const samples = [];
  let last = 0,
    impact = 0,
    prior = 'prelaunch';
  const tick = (dt) => {
    const t = performance.now();
    info.reset();
    loop.advance(dt);
    const run = distance.run;
    if (run.phase === 'crashed') impact = prior === 'crashed' ? impact + Math.min(dt, 0.05) : 0;
    else impact = 0;
    let live = 0,
      lights = 0;
    fx.root.traverseVisible((n) => {
      if (n.isInstancedMesh || n.name.startsWith('particles_') || (n.isMesh && n.count > 1)) live += n.count;
      if (n.isLight && n.intensity > 0) lights++;
    });
    const phase =
      run.phase === 'crashed'
        ? impact < 0.32
          ? 'impact'
          : 'aftermath'
        : run.phase === 'prelaunch'
          ? 'pad'
          : run.ageS < 0.6
            ? 'ignition'
            : 'flight';
    if (ui.screen.peek() === 'flight' || (prior !== 'crashed' && run.phase === 'crashed'))
      samples.push({
        phase,
        dt: t - last,
        age: run.ageS,
        impact,
        calls: info.render.drawCalls,
        triangles: info.render.triangles,
        live,
        lights,
        bytes: info.memory.total,
        textures: info.memory.textures,
        geometries: info.memory.geometries,
        programs: info.memory.programs,
        w: renderer.domElement.width,
        h: renderer.domElement.height,
      });
    last = t;
    prior = run.phase;
    return samples.at(-1);
  };
  const { backend } = renderer;
  const adapter = backend.device?.adapterInfo;
  const gl = backend.gl;
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  const device = adapter
    ? [adapter.vendor, adapter.architecture, adapter.description, adapter.isFallbackAdapter]
    : ext
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : 'undisclosed';
  window.review = {
    samples,
    tick,
    device,
    backend: ctx.backend,
    graphics,
    ready: () => env.ready(),
    terrain(x, z) {
      return site().groundHeightAt(x, z);
    },
    view([x, y, z, tx, ty, tz, fov = 60], n = 12, seconds = 0) {
      if (seconds) env.updateSky('day', 'clear', 1 / 24);
      const camera = rig.camera,
        h = (x, z) => Math.max(site().groundHeightAt(x, z), 0);
      camera.position.set(x, h(x, z) + y, z);
      camera.lookAt(tx, h(tx, tz) + ty, tz);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      for (let i = 0; i < n; i++) {
        env.update(camera.position, camera);
        scenery.update(true, camera.position, seconds);
      }
      presenter.render();
      return [camera.position.toArray(), camera.quaternion.toArray(), fov];
    },
  };
  return driver({ advance: tick });
}
const server = await createServer({
  root,
  configFile: join(root, 'vite.config.ts'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { allow: [root, process.cwd()] } },
  plugins: [
    {
      name: 'review-local-round',
      enforce: 'pre',
      transform(source, file) {
        if (!file.replaceAll('\\', '/').endsWith('/src/game/app.ts')) return;
        const anchor = 'const stopDriver = startRafDriver(loop);';
        if (!source.includes(anchor)) throw Error('Update review hook for this version');
        return source
          .replace(
            'graphicsQuality: suggested',
            `graphicsQuality: '${tier}',graphicsOverrides: ${JSON.stringify({ adaptiveResolution: false, ...overrides })}`,
          )
          .replace(
            anchor,
            `const stopDriver = (${review.toString()})(ctx,rig,fx,loop,distance,ui,()=>site,presenter,graphics,env,scenery,${fixed ? '()=>()=>{}' : 'startRafDriver'});`,
          );
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.CHANNEL || 'chrome',
  headless: true,
  args: ['--enable-gpu', '--disable-background-timer-throttling'],
});
try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
    ...(mode === 'movie' ? { recordVideo: { dir, size: { width, height } } } : {}),
  });
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'warning') {
      console.log('Browser warning', m.text().slice(0, 200));
    }
    if (m.type() === 'error') {
      console.error(m.text().slice(0, 240));
      errors.push(m.text().slice(0, 500));
    }
  });
  page.on('response', (r) => {
    if (!r.ok() && r.status() >= 400) errors.push(r.url() + ' ' + r.status());
  });
  await page.addInitScript(
    ({ weather }) => {
      localStorage.setItem('flight.presentation.v1', JSON.stringify({ time: 'day', weather, ambient: true }));
      let s = 241215;
      Math.random = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    },
    { weather: process.env.WEATHER || 'clear' },
  );
  const click = async (name) => page.getByRole('button', { name }).first().click();
  const snap = async (name) => {
    await page.screenshot({ path: join(dir, name + '.jpg'), quality: 93 });
    console.log(name);
  };
  const steps = (n) =>
    page.evaluate(
      async ([n, fps]) => {
        let sample;
        for (let i = 0; i < n; i++) {
          sample = window.review.tick(1 / fps);
          await new Promise(requestAnimationFrame);
        }
        return sample;
      },
      [n, fps],
    );
  const start = Date.now();
  await page.goto(server.resolvedUrls.local[0] + (process.env.WEBGL ? '?webgl=1' : ''));
  await page.waitForFunction(() => !!window.review);
  const poll = async () => {
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  };
  await page.evaluate(() => window.review.ready());
  await poll();
  await steps(18);
  const summary = await page.evaluate(() => [window.review.backend, window.review.device]);
  console.log(summary);
  const poses = {};
  await snap('menu');
  await click(/Distance Run/i);
  await steps(12);
  await poll();
  await steps(10);
  await snap('workshop');
  await click(/^Play$/i);
  await steps(18);
  await poll();
  await steps(6);
  await snap('pad');
  const film = process.env.RECORD;
  async function still(scene, i) {
    const path = join(dir, scene + '-' + String(i).padStart(4, '0') + '.jpg');
    await page.screenshot({ path, quality: 91, timeout: 60000 });
    if (i % 48 === 0) console.log(scene, i);
  }
  if (film === 'run') {
    // Unbroken screen capture. Advance one fixed interval per recorded frame, including transitions.
    for (let i = 0; i < fps * 10; i++) {
      if (i === fps) await page.keyboard.press('Space');
      await steps(1);
      await still(film, i);
      if (i > fps * 5 && (await page.getByRole('button', { name: 'Retry', exact: true }).isVisible())) {
        for (let j = 0; j < fps; j++) {
          await steps(1);
          await still(film, ++i);
        }
        console.log('Results', i);
        break;
      }
    }
  }
  const timings = await page.evaluate(() => window.review.samples.slice(-16));
  writeFileSync(join(dir, 'frames.json'), JSON.stringify(timings));
  const views = {
    verge: [22.2, 0.53, 26001, 31, 0.74, 25993, 64],
    low: [125, 80, 25982, -290, 40, 25180, 57],
    woodland: [-155, 2.2, 25717, -208, 3, 25623, 68],
    edge: [-48, 5, 25787, -172, 6, 25707, 60],
    village: [-347, 17, 25305, -406, 4, 25246, 55],
    geology: [-570, 340, 23460, 570, 85, 21760, 52],
    farming: [-232, 240, 23435, -685, 0, 23027, 53],
    aerial: [-1100, 1650, 25860, 220, 22, 23760, 57],
    horizon: [43, 180, 25139, -820, 100, 21639, 40],
    concrete: [2, 1.4, 26006, 7, 0, 26000, 62],
    coastline: [-22369.5, 1.9, 24001, -22396.5, 0.6, 23971, 64],
  };
  await page.evaluate(() =>
    document.querySelectorAll('#app > *:not(:has(canvas))').forEach((n) => (n.style.visibility = 'hidden')),
  );
  if (film === 'fly') {
    const path = [
      [-96, 9, 25882, -228, 12, 25610, 61],
      [-148, 25, 25727, -344, 12, 25414, 61],
      [-256, 52, 25549, -423, 6, 25260, 60],
      [-354, 47, 25355, -438, 15, 25149, 58],
      [-426, 74, 25170, -510, 34, 24855, 57],
      [-501, 182, 24916, -511, 30, 24280, 54],
      [-553, 380, 24654, -424, 58, 23587, 52],
      [-499, 565, 24383, -223, 125, 22894, 53],
      [-325, 760, 24156, 72, 60, 22102, 55],
    ];
    const frames = fps * 14;
    for (let i = 0; i < frames; i++) {
      const u = i / (frames - 1),
        t = Math.min(path.length - 1 - 1e-6, (0.35 * u + 0.65 * u * u * (3 - 2 * u)) * (path.length - 1));
      const k = Math.floor(t),
        p = t - k;
      const pose = path[k].map((b, j) => {
        const a = path[Math.max(0, k - 1)][j],
          c = path[k + 1][j],
          d = path[Math.min(path.length - 1, k + 2)][j];
        return b + 0.5 * p * (c - a + p * (2 * a - 5 * b + 4 * c - d + p * (3 * (b - c) + d - a)));
      });
      await page.evaluate(([v, i, fps]) => window.review.view(v, i ? 1 : 32, i / fps), [pose, i, fps]);
      await still(film, i);
    }
  }
  for (const [name, pose] of Object.entries(film ? {} : views)) {
    await page.evaluate((v) => window.review.view(v, 28), pose);
    await page.waitForTimeout(90);
    poses[name] = await page.evaluate((v) => window.review.view(v, 24), pose);
    await snap(name);
  }
  const spots = await page.evaluate(() => {
    const points = {};
    for (let x = -1000; x < 1000; x += 100)
      for (let z = 24800; z < 26100; z += 100) points[x + ',' + z] = window.review.terrain(x, z);
    return points;
  });
  writeFileSync(join(dir, 'poses.json'), JSON.stringify({ poses, summary, errors, spots }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}

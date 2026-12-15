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
function review(ctx, rig, fx, loop, distance, ui, site, presenter, graphics, driver) {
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
    view(x, y, z, fov) {
      const camera = rig.camera,
        p = site().launchPad;
      camera.position.set(p.x + x, p.heightM + y, p.z + z);
      camera.lookAt(p.x, p.heightM + 2.4, p.z);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      presenter.render();
    },
  };
  return driver({ advance: tick });
}
const server = await createServer({
  root,
  configFile: join(root, 'vite.config.ts'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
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
            `const stopDriver = (${review.toString()})(ctx,rig,fx,loop,distance,ui,()=>site,presenter,graphics,${fixed ? '()=>()=>{}' : 'startRafDriver'});`,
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
  page.setDefaultTimeout(60000);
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
  if (fixed) await steps(8);
  await page.getByRole('button', { name: /Distance Run/i }).waitFor();
  await page.locator('#loading').waitFor({ state: 'detached' });
  const meta = await page.evaluate(() => {
    const { device, backend, graphics } = window.review;
    return {
      device,
      backend,
      graphics,
      transfer: performance.getEntriesByType('resource').reduce((n, e) => n + e.transferSize, 0),
    };
  });
  Object.assign(meta, {
    width,
    height,
    chrome: browser.version(),
    startupMs: Date.now() - start,
    mode,
    fps: fixed ? fps : null,
  });
  console.log(meta.device, meta.backend, meta.chrome, meta.graphics.tier, meta.startupMs);
  if (fixed) await snap('menu');
  await click(/Distance Run/i);
  if (fixed) {
    await steps(12);
    await snap('garage');
  }
  await click(/^Play$/i);
  if (fixed) {
    await steps(18);
    await page.waitForTimeout(500);
    await steps(5);
    await snap('pad');
    for (const [name, view] of [
      ['material', [7, 3.6, 3, 39]],
      ['reverse', [-10, 5, -11, 40]],
    ]) {
      await page.evaluate((v) => window.review.view(...v), view);
      await snap(name);
    }
    await steps(3);
  } else await page.waitForTimeout(1200);
  const text = () => page.locator('body').innerText();
  for (let i = 0; i < rounds; i++) {
    await page.keyboard.press('Space');
    if (fixed) {
      let tick = 0,
        a;
      for (const [name, age] of [
        ['ignition', 0.2],
        ['flight', 0.86],
        ['trail', 2.1],
      ]) {
        const end = Math.round(fps * age);
        a = await steps(end - tick);
        tick = end;
        await snap(name);
      }
      for (let n = 0; n < 3 * fps && a.phase !== 'impact'; n++) a = await steps(1);
      if (a.phase !== 'impact') throw Error('No impact ' + JSON.stringify(a));
      // Anchor to the first contact tick, independent of the duration of the flight.
      const moments = new Map([
        [0, 'contact'],
        [Math.round(fps * 0.135), 'impact'],
        [Math.round(fps * 0.36), 'bloom'],
        [Math.round(fps * 0.57), 'curl'],
        [Math.round(fps * 0.135) + Math.round(fps * 0.68), 'aftermath'],
        [Math.round(fps * 1.35), 'column'],
        [Math.round(fps * 2.3), 'dissolve'],
      ]);
      let current = 0;
      for (let frame = 0; frame < Math.round(fps * 2.5); frame++) {
        if (!filmImpact && !moments.has(frame)) continue;
        if (frame > current) await steps(frame - current);
        current = frame;
        if (filmImpact)
          await page.screenshot({
            path: join(dir, 'frames', String(frame).padStart(4, '0') + '.jpg'),
            quality: 96,
          });
        if (moments.has(frame)) await snap(moments.get(frame));
      }
      await steps(Math.round(fps * 3) - current);
      await page.waitForTimeout(400);
      await snap('result');
    } else {
      if (i === 0 && mode === 'movie') {
        await page.waitForTimeout(850);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: /resume/i }).waitFor();
        await click(/resume/i);
      }
      await page.getByRole('button', { name: /retry/i }).waitFor();
      await page.waitForTimeout(380);
    }
    const result = await text();
    const daily = Number(result.match(/Daily\s*\+\$(\d+)/i)?.[1] ?? 0);
    const paid = Number(result.match(/EARNED \(USD\)\s*\+\$(\d+)/i)?.[1]);
    if (
      !/\b73 m\b/.test(result) ||
      !/2 \/ 12 rings \+\$8/.test(result) ||
      !result.includes('Distance $7') ||
      paid !== 15 + daily
    )
      errors.push('Unexpected stock result ' + result.slice(0, 220));
    const rec = await page.evaluate(() => window.review.samples.splice(0));
    frames.push(rec);
    checks.push(result);
    console.log(result.replaceAll('\n', ' ').slice(0, 160), rec.length, rec.at(-1));
    await click(/retry/i);
    if (fixed) await steps(6);
    await page
      .getByText(/^ready$/i)
      .first()
      .waitFor();
    if (!(await text()).includes('0/12')) errors.push('Retry left rings on HUD');
    if (fixed) await snap('retry');
    await page.waitForTimeout(500);
  }
  if (fixed && process.env.CHECK_UPGRADES === '1') {
    await click(/^Main menu$/i);
    await steps(5);
    await click(/Distance Run/i);
    await steps(12);
    // Keep the translucent previous run out of the upgraded silhouette comparison.
    const ghost = page.getByRole('switch', { name: 'Best ghost' });
    if ((await ghost.getAttribute('aria-checked')) === 'true') await ghost.click();
    await page.getByRole('switch', { name: 'Test upgrades' }).click();
    const controls = page.getByRole('slider', { name: 'Controls level' });
    await controls.press('End');
    if ((await controls.inputValue()) !== '40') throw Error('Unable to activate cosmetic upgrades');
    await steps(12);
    await snap('garageMax');
    await click(/^Play$/i);
    await steps(23);
    await snap('padMax');
    await page.evaluate(() => window.review.view(7, 3.6, 3, 39));
    await snap('materialMax');
    await steps(3);
    await page.keyboard.press('Space');
    await steps(Math.round(fps * 0.86));
    await snap('flightMax');
  }
  const stats = [];
  for (const phase of ['ignition', 'flight', 'impact', 'aftermath', 'all']) {
    const data = frames.flat().filter((f) => (phase === 'all' ? f.phase !== 'pad' : f.phase === phase));
    const values = (key) => data.map((f) => f[key]).sort((a, b) => a - b);
    const at = (k, p) => values(k)[Math.ceil(data.length * p) - 1];
    stats.push({
      phase,
      n: data.length,
      median: fixed ? null : at('dt', 0.5),
      p95: fixed ? null : at('dt', 0.95),
      draws: at('calls', 0.5),
      triangles: at('triangles', 0.5),
      peakFx: at('live', 1),
      peakLights: at('lights', 1),
      peakMemory: at('bytes', 1),
      w: at('w', 0.5),
      h: at('h', 0.5),
    });
  }
  console.table(stats);
  writeFileSync(join(dir, 'check.json'), JSON.stringify({ meta, stats, checks, errors, frames }, null, 2));
  if (mode === 'movie') {
    const clip = page.video();
    await page.close();
    await clip.saveAs(join(dir, 'round.webm'));
    await clip.delete();
  } else await page.close();
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}

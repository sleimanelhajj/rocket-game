/** Start a production preview. node scripts/review-stream.mjs <url> <webgl|webgpu> <outputDir> */
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const [url = 'http://127.0.0.1:5188/', backend = 'webgpu', out = 'review'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] });
let resume;
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
  const start = Date.now(),
    events = [],
    errors = [],
    held = [];
  const log = (...args) => console.log(((Date.now() - start) / 1000).toFixed(1), ...args);
  const barrier = new Promise((r) => (resume = r));
  const delay = /island-01-surface-1|stratum-|vegetation-02|cirques\.webp|textures\/apron/;
  await page.route(delay, async (request) => {
    held.push(request.request().url());
    await barrier;
    await request.continue();
  });
  page.on('requestfinished', (r) => events.push(r.url().split('/').pop()));
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') {
      log(m.type(), m.text().slice(0, 170));
      if (
        m.type() === 'error' ||
        /unavailable|failed|using placeholders|invalid|shader error/i.test(m.text())
      )
        errors.push(m.text().slice(0, 160));
    }
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.setDefaultTimeout(120000);
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const snap = (name) => page.screenshot({ path: join(out, backend + '-' + name + '.jpg'), quality: 93 });
  await page.goto(url + (backend === 'webgl' ? '?webgl=1' : ''), { waitUntil: 'domcontentloaded' });
  await page.locator('#loading').waitFor({ state: 'detached' });
  await btn('Distance Run').waitFor();
  log('menu', held.length);
  await btn('Distance Run').click();
  await btn('Play').click();
  await page.locator('.hud--pad').waitFor();
  await page.waitForTimeout(1000);
  await snap('starter');
  log(
    'first playable frame',
    events.filter((n) => /starter|preview|contact/.test(n)),
  );
  assert.ok(events.includes('island-01-contact.gzbin'));
  assert.ok(events.includes('vegetation-preview.glb.pack'));
  assert.ok(events.includes('starter.webp'));
  assert.ok(held.some((url) => url.includes('stratum-')));
  assert.ok(!events.some((n) => delay.test(n)));
  await page.keyboard.press('Space');
  await btn('Retry').waitFor();
  log('completed with outer data held back');
  resume();
  await btn('Retry').click();
  await page.locator('.hud--pad').waitFor();
  for (
    let i = 0;
    i < 200 &&
    (!events.includes('island-01-surface-3.gzbin') ||
      events.filter((n) => n.startsWith('stratum-')).length < 10);
    i++
  )
    await page.waitForTimeout(200);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  await snap('after');
  assert.equal(events.filter((n) => n.startsWith('stratum-')).length, 10);
  assert.equal(events.filter((n) => n.includes('island-01-surface-')).length, 3);
  assert.ok(events.includes('vegetation-02.glb.pack'));
  assert.ok(!events.some((n) => n.includes('island-01.u16') || n.includes('island-01.masks')));
  const fps = await page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    let t = await frame();
    for (let i = 0; i < 45; i++) await frame();
    return 45000 / (performance.now() - t);
  });
  log('refined', backend, Math.round(fps), 'fps in headless browser');
  await page.keyboard.press('Space');
  await btn('Retry').waitFor();
  await snap('result');
  log('second run complete', errors.slice(0, 4));
  assert.equal(errors.length, 0);
} finally {
  resume?.();
  await browser.close();
}

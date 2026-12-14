/** Touch and keyboard checks on the production build. Uses a fresh local profile, with no game hooks. */
import { mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out = resolve(process.argv[2] || 'round-review/touch');
mkdirSync(out, { recursive: true });
const server = await preview({
  build: { outDir: resolve(process.argv[3] || 'dist') },
  preview: { host: '127.0.0.1', port: 0, open: false },
});
const url = server.resolvedUrls.local[0];
const errors = [];
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.CHANNEL || 'chrome',
    headless: true,
    args: ['--enable-gpu'],
  });
  const portrait = { width: 390, height: 844 };
  const page = await browser.newPage({
    viewport: portrait,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(35000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'warning') console.warn(m.text().slice(0, 250));
    if (m.type() === 'error') errors.push(m.location().url + ' ' + m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
  });
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const press = async (name) => button(name).tap();
  const snap = async (name) => {
    console.log(name, (await page.locator('body').innerText()).slice(-240).replaceAll('\n', ' '));
    await page.screenshot({ path: join(out, name + '.jpg'), quality: 90 });
  };
  const slider = (label) => page.getByLabel(label, { exact: true });
  const motion = page.getByRole('switch', { name: 'Reduce motion' });
  const levels = new Map();
  const start = Date.now();
  await page.goto(url);
  await button('Settings').waitFor();
  await page.locator('#loading').waitFor({ state: 'detached' });
  console.log(
    browser.version(),
    'menu ready ms',
    Date.now() - start,
    'transfer bytes',
    await page.evaluate(() =>
      performance.getEntriesByType('resource').reduce((n, e) => n + e.transferSize, 0),
    ),
  );
  assert.equal(await page.evaluate(() => 'review' in window), false);
  await press('Settings');
  for (const name of ['Medium', 'Low']) {
    const preset = page
      .getByRole('radiogroup', { name: 'Graphics preset' })
      .getByRole('radio', { name, exact: true });
    await preset.tap();
    assert.equal(await preset.getAttribute('aria-checked'), 'true');
  }
  await motion.tap();
  assert.equal(await motion.getAttribute('aria-checked'), 'true');
  for (const label of ['Master volume', 'Effects volume', 'Ambience volume']) {
    const input = slider(label),
      before = await input.inputValue();
    await input.press('ArrowLeft');
    levels.set(label, await input.inputValue());
    assert.notEqual(before, levels.get(label));
  }
  await snap('settings');
  await press('Back');
  await press('Play');
  const launch = page.locator('.touch__launch');
  // The hint is transparent to input. The game handles touches on the canvas underneath it.
  await launch.waitFor();
  const zone = await launch.boundingBox();
  assert.ok(zone);
  await page.touchscreen.tap(zone.x + zone.width / 2, zone.y + zone.height / 2);
  await launch.waitFor({ state: 'hidden' });
  await page.getByText(/^boost$/i).first().waitFor();
  await snap('sandbox');
  await press('Pause');
  await press('Resume');
  await press('Pause');
  await press('Main menu');
  await press(/^Highland Drive/);
  await button('Pause drive').waitFor();
  await snap('drive');
  await press('Pause drive');
  await press('Main menu');
  await press('Distance Run');
  await press('Play');
  await page.locator('.hud--pad').waitFor();
  await page.setViewportSize({ width: 844, height: 390 });
  await snap('landscape');
  await page.setViewportSize(portrait);
  await page.keyboard.press('Space');
  await button('Watch replay').waitFor();
  await snap('result');
  assert.match(await page.locator('body').innerText(), /73 m[\s\S]*\+\$15[\s\S]*2 \/ 12 rings/);
  await press('Watch replay');
  await button('Results').waitFor();
  await page.waitForTimeout(500);
  await snap('replay');
  await press('Results');
  await press('Retry');
  await page.locator('.hud--pad').waitFor();
  assert.match(await page.locator('body').innerText(), /0\/12/);
  await snap('retry');
  await press('Pause');
  await press('Main menu');
  await page.reload();
  await press('Settings');
  for (const [label, value] of levels) assert.equal(await slider(label).inputValue(), value);
  assert.equal(await motion.getAttribute('aria-checked'), 'true');
  assert.deepEqual(errors, []);
  console.log('Settings persisted after reload. All release checks passed.');
} finally {
  if (errors.length) console.error(errors);
  await browser?.close();
  await server.close();
}

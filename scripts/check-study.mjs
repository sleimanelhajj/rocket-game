/** Verify the civil flight in the built site using only public controls. */
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { preview } from 'vite';

const dir = resolve(process.argv[2] || 'dist/study-review');
mkdirSync(dir, { recursive: true });
const live = process.env.DEPLOY_URL;
const server = live
  ? undefined
  : await preview({
      build: { outDir: resolve(process.argv[3] || 'dist') },
      preview: { host: '127.0.0.1', port: 0, open: false },
    });
const url = live || server.resolvedUrls.local[0];
const errors = [];
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.CHANNEL || 'chrome',
    headless: true,
    args: ['--enable-gpu'],
  });
  const viewport = { width: 1366, height: 768 };
  const video = process.env.MOVIE === '1' ? { dir, size: viewport } : undefined;
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, recordVideo: video });
  page.setDefaultTimeout(55000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    if (m.type() === 'warning') console.warn(m.text().slice(0, 200));
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const press = (name) => button(name).click();
  const snap = async (name) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(dir, name + '.jpg'), quality: 94 });
    console.log(
      name,
      await page
        .locator('.ns-value')
        .first()
        .textContent({ timeout: 100 })
        .catch(() => ''),
    );
  };
  const ready = async () => {
    await page.locator('#loading').waitFor({ state: 'detached' });
    await button('Launch study').waitFor();
  };
  const start = Date.now();
  await page.goto(url + (process.env.WEBGL ? '?webgl=1' : ''));
  await ready();
  console.log(browser.version(), 'menu ms', Date.now() - start);
  await snap('launch-site');
  await press('Inspect');
  await press('Capsule');
  await snap('capsule');
  await press('Booster');
  await press('Copper');
  await snap('finish');
  if (!video) {
    await page.reload();
    await ready();
    await press('Inspect');
    assert.equal(await button('Copper').getAttribute('aria-pressed'), 'true');
  }
  await press('Reference');
  await press('Launch study');
  await press('Pause');
  await press('Liftoff');
  const rate = page.getByLabel('Playback speed');
  await rate.selectOption('4');
  await press('Resume');
  await page.waitForTimeout(670);
  await snap('ascent');
  await rate.selectOption('32');
  await button('Replay').waitFor({ timeout: 90000 });
  assert.equal(await page.locator('.ns-transport strong').innerText(), 'T+10:09');
  await snap('touchdown');
  await press('Replay');
  await press('Apogee');
  await snap('apogee');
  assert.equal(await page.locator('.ns-value b').innerText(), '105.75');
  await press('Scale experiment');
  await page.getByText('0.00 N', { exact: true }).waitFor();
  await snap('experiment');
  const downloading = page.waitForEvent('download');
  await press('Export study CSV');
  const file = join(dir, 'NS-13-reconstruction.csv');
  await (await downloading).saveAs(file);
  const rows = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  assert.equal(rows.length, 612);
  assert.ok(rows.some((row) => row.includes('105754.63')));
  await press('Close experiment');
  await press('Flight data');
  await page.getByRole('dialog').waitFor();
  await press('Close flight data');
  await press('Main menu');
  await page.setViewportSize({ width: 390, height: 844 });
  await snap('portrait');
  await press('Launch study');
  await press('Main chutes');
  await snap('recovery');
  await press('Touchdown');
  await snap('portrait-touchdown');
  await press('Main menu');
  await page.setViewportSize({ width: 844, height: 390 });
  await snap('landscape');
  await press('Launch study');
  await press('Apogee');
  await snap('landscape-apogee');
  await press('Main menu');
  const clip = page.video();
  await page.close();
  if (clip) {
    await clip.saveAs(join(dir, 'NS-13.webm'));
    await clip.delete();
  }
  assert.deepEqual(errors, []);
  console.log('Full study, replay, event seek, CSV, evidence, camera and paint checks passed.');
} finally {
  if (errors.length) console.error(errors.slice(0, 3));
  await browser?.close();
  await server?.close();
}

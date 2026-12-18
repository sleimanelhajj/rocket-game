import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const host = await createServer({
  configFile: false,
  optimizeDeps: { entries: ['assets-src/broadcast/interiors.js'] },
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
await host.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const key of ['Research', 'CityHQ']) {
    const dir = path.join(process.argv[2], key);
    await mkdir(dir, { recursive: true });
    const page = await browser.newPage();
    await page.route('**/film', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
    );
    await page.goto(host.resolvedUrls.local[0] + 'film');
    await page.evaluate(async (key) => {
      window.frame = await (await import('/assets-src/broadcast/interiors.js')).build(key);
    }, key);
    for (const n of process.argv.includes('--preview')
      ? [9, 54, 99]
      : Array.from({ length: 108 }, (_, i) => i)) {
      const data = await page.evaluate((n) => window.frame(n), n);
      await writeFile(path.join(dir, String(n).padStart(4, '0') + '.jpg'), Buffer.from(data, 'base64'));
    }
    await page.close();
  }
} finally {
  await browser.close();
  await host.close();
}

// Offline render with installed Chrome and Playwright. Serve only the scene and its dependencies.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const root = fileURLToPath(new URL('../../', import.meta.url));
const dest = path.resolve(process.argv[2]);
await mkdir(dest, { recursive: true });
const command = process.argv[3] === 'command';
const finale = process.argv[3]?.startsWith('finale');
const intel = process.argv[3]?.startsWith('intel');
const host = createServer(async (req, res) => {
  if (req.url === '/' || req.url === '/?intel' || req.url === '/?finale') {
    res.setHeader('content-type', 'text/html');
    res.end(
      '<link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><script type="module" src="/assets-src/broadcast/' +
        (command ? 'command' : 'sequence') +
        '.js"></script>',
    );
    return;
  }
  const name = new URL(req.url, 'http://localhost').pathname;
  if (
    !/^\/(assets-src\/broadcast|public\/assets\/models|node_modules\/three)\/[a-zA-Z0-9_.\/-]+$/.test(name) ||
    name.includes('..')
  ) {
    res.writeHead(404).end();
    return;
  }
  try {
    res.setHeader(
      'content-type',
      name.endsWith('.js')
        ? 'application/javascript'
        : name.endsWith('.png')
          ? 'image/png'
          : 'model/gltf-binary',
    );
    res.end(await readFile(path.join(root, name)));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => host.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await b.newPage();
  page.on('pageerror', (e) => console.log(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 175));
  });
  await page.goto(
    'http://127.0.0.1:' + host.address().port + (intel ? '/?intel' : finale ? '/?finale' : '/'),
  );
  await page.waitForFunction(() => window.drawFrame !== undefined);
  if (intel) {
    const shots = [
      'Radar',
      'Truck',
      'Tank',
      'Barracks',
      'DefenceSystem',
      'DefenceBattery',
      'Hangar',
      'Maintenance',
      'JetA',
      'JetB',
      'Headquarters',
      'host36',
      'host37',
      'host38',
      'host39',
      'host40',
    ];
    const selected = process.argv[4];
    if (selected && !shots.includes(selected)) throw new Error('Unknown shot ' + selected);
    for (const key of selected ? [selected] : shots) {
      const total = key.startsWith('host') ? 120 : 72;
      await mkdir(path.join(dest, key), { recursive: true });
      const frames =
        process.argv[3] === 'intel-preview' ? [16, 52] : Array.from({ length: total }, (_, i) => i);
      for (const frame of frames) {
        const jpg = await page.evaluate((args) => window.drawFrame(args), [key, frame, total]);
        await writeFile(
          path.join(dest, key, String(frame).padStart(4, '0') + '.jpg'),
          Buffer.from(jpg, 'base64'),
        );
      }
      console.log(key);
    }
  } else
    for (const frame of finale
      ? process.argv[3] === 'finale-preview'
        ? [40, 116, 136, 150, 166, 185, 202, 225, 245, 295]
        : Array.from({ length: 312 }, (_, i) => i)
      : process.argv[3] === 'ridge'
        ? Array.from({ length: 112 }, (_, i) => i + 320)
        : process.argv[3] === 'preview'
          ? [23, 137, 237, 290, 380]
          : Array.from({ length: command ? 108 : 432 }, (_, i) => i)) {
      const jpg = await page.evaluate((t) => window.drawFrame(t), frame / 24);
      await writeFile(path.join(dest, String(frame).padStart(4, '0') + '.jpg'), Buffer.from(jpg, 'base64'));
    }
} finally {
  await b.close();
  host.close();
}

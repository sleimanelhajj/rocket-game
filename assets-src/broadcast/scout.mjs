// Use the game loader and stride directly. Vite resolves the packed asset imports in development mode.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const dest = process.argv[2];
await mkdir(dest, { recursive: true });
const host = await createServer({
  configFile: false,
  resolve: { alias: { '@': '/src' } },
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
await host.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  page.on('pageerror', (err) => console.log(err.message));
  await page.route('**/scout-film', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto(host.resolvedUrls.local[0] + 'scout-film');
  await page.evaluate(async () => {
    const { loadScout } = await import('/src/render/environment/scout.ts');
    const { T, GLTFLoader } = await import('/assets-src/broadcast/scout-modules.js');
    const actor = await loadScout();
    const loader = new GLTFLoader();
    const models = await Promise.all(
      [
        '/assets-src/broadcast/set.glb',
        '/assets/models/course-01.glb',
        '/assets/models/city.glb',
        '/assets/models/campaign-fleet.glb',
      ].map((url) => loader.loadAsync(url)),
    );
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(35, 16 / 9, 0.05, 300);
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(1280, 720);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    scene.background = new T.Color(0xffc289);
    scene.fog = new T.FogExp2(0xe49b69, 0.026);
    scene.add(actor.root, new T.HemisphereLight(0xc7e4ff, 0xffceb0, 2.3));
    function place(name, x, z, s = 1, a = 0) {
      const obj = models
        .map((m) => m.scene.getObjectByName(name))
        .find(Boolean)
        .clone();
      obj.position.set(x, 0, z);
      obj.scale.setScalar(s);
      obj.rotation.y = a;
      obj.traverse((m) => {
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      scene.add(obj);
    }
    place('Hardstand', 0, 0);
    place('Highlands', 0, 0);
    place('Striping', -6, 0);
    place('Truck', -5, 1, 1, 0.35);
    place('Radar', 13, -26, 0.6, 0.35);
    for (let i = -3; i <= 3; i++) place('Depot', i * 19, -45, 0.53);
    for (const side of [-1, 1]) for (let i = -3; i < 2; i++) place('StreetLight', side * 6, i * 12);
    const sun = new T.DirectionalLight(0xffba71, 6);
    sun.position.set(24, 15, -9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.1, far: 80 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.012;
    const fill = new T.DirectionalLight(0xcee9ff, 4.2);
    fill.position.set(-4, 3, 12);
    scene.add(sun, sun.target, fill);
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    const shade = ctx.createRadialGradient(640, 360, 240, 640, 360, 804);
    shade.addColorStop(0, '#080b1600');
    shade.addColorStop(1, '#080b16af');
    window.drawFrame = (t) => {
      const p = t / 3,
        z = t * 3.5;
      actor.root.position.set(0, 0.02, z);
      actor.update(t);
      camera.position.set(2.75 - 3.28 * p, 0.78 + 0.4 * p, z + 5.3 - 1.18 * p);
      camera.lookAt(0, 0.98, z);
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, 0, 0);
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = 'rgba(4,8,12,' + Math.max(0, 1 - p * 20, (p - 0.94) / 0.06) + ')';
      ctx.fillRect(0, 0, 1280, 720);
      return canvas.toDataURL('image/jpeg', 0.96).split(',')[1];
    };
  });
  for (let i = 0; i < 72; i++) {
    const data = await page.evaluate((t) => window.drawFrame(t), i / 24);
    await writeFile(path.join(dest, String(i).padStart(4, '0') + '.jpg'), Buffer.from(data, 'base64'));
  }
} finally {
  await browser.close();
  await host.close();
}

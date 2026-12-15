/** Local inspection only. Serve the shipped glTF and real progression layers in isolation.
 * node scripts/hero-review.mjs OUTPUT [WIDTH] [FRAMES_PER_TURN]
 * Set ROUND_ROOT to inspect another checkout at the same settings.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const root = resolve(process.env.ROUND_ROOT || '.');
const output = resolve(process.argv[2] || 'hero-review');
const width = Number(process.argv[3] || 1920);
const frames = Number(process.argv[4] || 0);
const height = Math.round((width * 9) / 16);
mkdirSync(output, { recursive: true });

async function setup(T, GLTFLoader, createCareerCosmetics, url) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(25, innerWidth / innerHeight, 0.04, 100);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  document.body.appendChild(renderer.domElement);
  const model = (await new GLTFLoader().loadAsync(url)).scene;
  const textures = {};
  model.traverse((part) => {
    if (!part.isMesh) return;
    for (const key of ['map', 'normalMap', 'aoMap', 'metalnessMap', 'roughnessMap']) {
      const tex = part.material[key];
      if (tex) textures[key] = [tex.image.width, tex.image.height];
    }
  });
  const upgrades = createCareerCosmetics(model);
  scene.add(model);

  // Virtual softboxes. HDR values feed the BRDF only, never the surface maps.
  const room = new T.Scene();
  room.background = new T.Color(0x333941);
  function panel(x, y, z, w, h, luminance) {
    const material = new T.MeshBasicMaterial({ color: new T.Color(...luminance), side: T.DoubleSide });
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  }
  panel(-3, 4, 0, 11, 2, [5.8, 5.7, 5.5]);
  panel(3, 2, -2, 7, 1, [6, 7.3, 8.5]);
  panel(0, 0, 5, 3, 4, [2.5, 2.3, 2.2]);
  panel(0, -4, 0, 12, 8, [0.29, 0.31, 0.34]);
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.025, 0.1, 20).texture;
  const fill = new T.HemisphereLight();
  const key = new T.DirectionalLight();
  const edge = new T.DirectionalLight(0xb4daff);
  edge.position.set(2, 3, -3);
  scene.add(fill, key, edge);
  function light(mode) {
    const daylight = mode === 'daylight';
    const overcast = mode === 'overcast';
    scene.environmentIntensity = overcast ? 0.52 : daylight ? 0.35 : 0.91;
    fill.color.set(daylight ? 0xa8d6ff : overcast ? 0xe1eeff : 0xd5eaff);
    fill.groundColor.set(daylight ? 0x987e5e : 0x8b8b89);
    fill.intensity = daylight ? 1.75 : overcast ? 2.15 : 0.68;
    key.position.set(daylight ? -2 : -4, 5, daylight ? -1 : 2);
    key.color.set(daylight ? 0xffe2b2 : 0xfffaf4);
    key.intensity = daylight ? 3.7 : overcast ? 0.5 : 1.45;
    edge.intensity = overcast ? 0.25 : daylight ? 0.48 : 1.65;
    document.body.style.background = daylight
      ? 'linear-gradient(#6799b5,#cddde0 65%,#b1b099)'
      : overcast
        ? 'linear-gradient(#93a1ae,#d2d6d9 64%,#959999)'
        : 'radial-gradient(ellipse at 55% 45%,#58616a,#262d35 62%,#12171d)';
  }
  window.inspectHero = ({
    az = 0,
    el = 18,
    distance = 9.25,
    target = -0.36,
    level = 0,
    lightMode = 'studio',
    loose = false,
    bank = 0,
  }) => {
    const a = (az * Math.PI) / 180,
      e = (el * Math.PI) / 180;
    upgrades.update(level);
    model.getObjectByName('booster').visible = !loose;
    model.rotation.z = (bank * Math.PI) / 180;
    light(lightMode);
    camera.position.set(
      -distance * Math.cos(a) * Math.cos(e),
      distance * Math.sin(e),
      target + distance * Math.sin(a) * Math.cos(e),
    );
    camera.lookAt(0, 0, target);
    renderer.render(scene, camera);
  };
  window.reviewData = { textures };
}
const server = await createServer({
  root,
  configFile: join(root, 'vite.config.ts'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  plugins: [
    {
      name: 'inspection-room',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url !== '/review.html') return next();
          const doc =
            '<!doctype html><link rel="icon" href="data:,"><body style="margin:0;overflow:hidden"><script type="module">' +
            'import * as T from "three"; import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";' +
            'import { createCareerCosmetics } from "/src/render/missile/career-cosmetics.ts";' +
            'import { VEHICLE_MODELS } from "/src/config/missile-visuals.ts";' +
            'await (' +
            setup.toString() +
            ')(T,GLTFLoader,createCareerCosmetics,VEHICLE_MODELS.missile.url);</script></body>';
          res.setHeader('Content-Type', 'text/html');
          res.end(await server.transformIndexHtml('/review.html', doc));
        });
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.CHANNEL || 'chrome',
  headless: true,
  args: ['--enable-gpu'],
});
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text());
      errors.push(m.text());
    }
  });
  await page.goto(server.resolvedUrls.local[0] + 'review.html');
  await page.waitForFunction(() => window.reviewData, null, { timeout: 60000 });
  const info = await page.evaluate(() => window.reviewData);
  console.log(info);
  writeFileSync(join(output, 'materials.json'), JSON.stringify(info, null, 2));
  for (const [name, options] of Object.entries({
    studio: { az: -29, el: 24, distance: 9.1, target: -0.77 },
    daylight: { lightMode: 'daylight', az: 28, el: 29, distance: 9.1, target: 0.06 },
    overcast: { lightMode: 'overcast', az: 160, el: 21, target: -0.1 },
    macro: { az: 13, el: 11, distance: 2.92, target: 0.05 },
    reverseMacro: { az: 168, el: 14, distance: 3.4, target: 0.13 },
    aft: { az: -39, el: 25, distance: 3, target: -2.23 },
    front: { az: 35, el: 19, distance: 2.75, target: 1.94 },
    underside: { bank: 155, az: -9, el: 6, level: 0 },
    top: { el: 83, level: 3 },
    stage0: {},
    stage1: {},
    stage2: {},
    stage3: {},
    upgraded: { level: 3, az: 136, el: 29, distance: 8.95, target: 0.18 },
    detached: { level: 3, loose: true, az: -137, el: 24, distance: 8.3, target: -0.45 },
  })) {
    if (name.startsWith('stage'))
      Object.assign(options, { level: Number(name.at(-1)), az: -26, el: 33, distance: 9.2, target: -0.71 });
    await page.evaluate((o) => window.inspectHero(o), options);
    await page.screenshot({ path: join(output, name + '.jpg'), quality: 97 });
  }
  if (frames) {
    const turn = join(output, 'turn');
    mkdirSync(turn, { recursive: true });
    for (let i = 0; i < frames * 2; i++) {
      const az = ((i % frames) / frames) * 360 - 22;
      const el = 22 + 9 * Math.sin((az * Math.PI) / 180);
      await page.evaluate((o) => window.inspectHero(o), {
        az,
        el,
        distance: 9.65,
        target: -0.36 + 0.9 * Math.sin((az * Math.PI) / 180),
        level: i < frames ? 0 : 3,
      });
      await page.screenshot({ path: join(turn, String(i).padStart(4, '0') + '.jpg'), quality: 96 });
      if (i % 60 === 0) console.log('frame', i);
    }
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
  await server.close();
}

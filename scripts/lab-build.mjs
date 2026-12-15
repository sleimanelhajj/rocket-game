/** Instrument only the separate local production audit bundle. No hooks in the shipping game. */
import { build } from 'vite';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const outDir = resolve(process.argv[2], 'bundle');
mkdirSync(outDir, { recursive: true });
function connect(
  ctx,
  env,
  presenter,
  rig,
  scenery,
  fx,
  loop,
  ui,
  distance,
  getSite,
  driver,
  settings,
  presentation,
) {
  const { renderer: r, scene } = ctx,
    { info, backend } = r,
    cam = rig.camera;
  const { device, gl } = backend,
    ext = gl?.getExtension('WEBGL_debug_renderer_info');
  const adapter = device?.adapterInfo;
  const deviceInfo = adapter
    ? [adapter.vendor, adapter.architecture, adapter.description, adapter.isFallbackAdapter]
    : ext
      ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      : 'unknown';
  info.autoReset = false;
  // Reproduce the Phase 2 pad buffer policy in the matched comparison only.
  if (window.auditFixed) {
    const size = ctx.updateResolution;
    ctx.updateResolution = (dt) => size(dt, false);
  }
  let prev = 0,
    phase = '',
    gpu = 0,
    querying = false,
    lastImpact = 0;
  const frames = [],
    orig = presenter.render,
    undo = [];
  const lab = (window.lab = {
    frames,
    deviceInfo,
    backend: ctx.backend,
    track: backend.trackTimestamp,
    ready: () => env.ready(),
    particleCounts: () => fx.counts(),
    replay: () => presentation.startReplay(),
    clockScale: 1,
    advanceFrame(dt) {
      advance(dt);
    },
    freeze: false,
    record: false,
    hold: false,
    pose: null,
    skip: '',
    label: '',
    raw: false,
    list: () => scene.children.map((v) => [v.name, v.children.map((o) => o.name).slice(0, 18)]),
    site: () => getSite().launchPad,
    sky: (t, w) => (presentation.options.value = { ...presentation.options.peek(), time: t, weather: w }),
    camera: () => [cam.position.toArray(), cam.quaternion.toArray(), cam.fov],
    setTier: (t) => settings.update({ graphicsQuality: t, graphicsOverrides: {} }),
    stage: () => [ui.screen.peek(), distance.run.phase],
    off(key) {
      while (undo.length) undo.pop()();
      this.skip = key;
      this.raw = key === 'post';
      const hide = (o) => {
        if (o) {
          const v = o.visible;
          undo.push(() => (o.visible = v));
          o.visible = false;
        }
      };
      const names = {
        slab: ['launch-pad'],
        terrain: ['terrain'],
        trees: ['scatter'],
        grass: ['ground-cover'],
        vegetation: ['scatter', 'ground-cover', 'Meadow verge and loose aggregate'],
        verge: ['Meadow verge and loose aggregate'],
        water: ['water'],
        sky: ['sky'],
        range: ['outer-limestone-range'],
        buildings: ['Civilian scenery'],
        course: ['distance-course'],
        backdrop: ['sky', 'outer-limestone-range'],
        objects: ['Civilian scenery', 'distance-course'],
      };
      for (const k of names[key] || []) hide(scene.getObjectByName(k));
      if (key === 'particles') hide(fx.root);
      if (key === 'fog') {
        let f = scene.fogNode;
        scene.fogNode = null;
        undo.push(() => (scene.fogNode = f));
      }
      if (key === 'flat') {
        const t = scene.getObjectByName('terrain'),
          m = t.children[0].material;
        const old = m.colorNode;
        m.colorNode = null;
        m.needsUpdate = true;
        undo.push(() => {
          m.colorNode = old;
          m.needsUpdate = true;
        });
      }
      if (key === 'shadows') {
        const s = env.sun.shadow,
          auto = s.autoUpdate;
        s.autoUpdate = false;
        s.needsUpdate = false;
        undo.push(() => (s.autoUpdate = auto));
      }
    },
  });
  let updateMs = 0;
  const update = env.update;
  env.update = (...args) => {
    let t = performance.now();
    update(...args);
    updateMs += performance.now() - t;
  };
  let presented = false;
  const draw = () => {
    presented = true;
    if (lab.raw) r.render(scene, cam);
    else orig();
  };
  presenter.render = draw;
  function advance(dt) {
    const t = performance.now();
    presented = false;
    info.reset();
    updateMs = 0;
    if (lab.pose) {
      const prefs = presentation.options.peek();
      if (lab.animate) env.updateSky(prefs.time, prefs.weather, dt);
      const [x, y, z, u, v, w, fov] = lab.pose;
      const h = (x, z) => Math.max(0, getSite().groundHeightAt(x, z));
      cam.position.set(x, h(x, z) + y, z);
      cam.lookAt(u, h(u, w) + v, w);
      cam.fov = fov;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      if (!lab.hold) {
        env.update(cam.position, cam);
        scenery.update(true, cam.position, 0);
      }
      draw();
    } else if (lab.hold) draw();
    else loop.advance(dt);
    if (lab.record && frames.length > 1) {
      const e = document.querySelector('#fps-clock'),
        old = frames[Math.max(0, frames.length - 20)];
      if (e && (!Number(e.dataset.t) || t - Number(e.dataset.t) > 250)) {
        e.dataset.t = String(t);
        e.textContent = Math.round((Math.min(20, frames.length) * 1000) / (t - old.t)) + ' FPS';
      }
    }
    if (!presented) return;
    const cpu = performance.now() - t,
      run = distance.run;
    if (run.phase === 'crashed' && phase !== 'crashed') lastImpact = t;
    phase = run.phase;
    const mem = info.memory;
    frames.push({
      t,
      dt: prev ? t - prev : 0,
      cpu,
      env: updateMs,
      gpu,
      calls: info.render.drawCalls,
      tris: info.render.triangles,
      particles: fx.counts(),
      age: run.ageS,
      w: r.domElement.width,
      h: r.domElement.height,
      tex: mem.texturesSize,
      total: mem.total,
      geos: mem.geometries,
      textures: mem.textures,
      programs: mem.programs,
      heap: performance.memory?.usedJSHeapSize,
      phase:
        lab.label ||
        (phase === 'crashed'
          ? t - lastImpact < 380
            ? 'impact'
            : 'smoke'
          : phase === 'prelaunch'
            ? ui.screen.peek() === 'flight'
              ? 'pad'
              : ui.screen.peek()
            : run.ageS < 0.7
              ? 'ignition'
              : 'flight'),
    });
    prev = t;
    if (backend.trackTimestamp && !querying) {
      querying = true;
      r.resolveTimestampsAsync()
        .then((ms) => {
          gpu = ms;
          querying = false;
        })
        .catch(() => {
          gpu = 0;
        });
    }
  }
  return driver({
    advance: (dt) => {
      if (!lab.freeze) advance(dt * lab.clockScale);
    },
  });
}
const anchor = 'const stopDriver = startRafDriver(loop);';
await build({
  logLevel: 'error',
  build: { outDir, emptyOutDir: true },
  plugins: [
    {
      name: 'local-audit',
      enforce: 'pre',
      transform(code, id) {
        const file = id.replaceAll('\\', '/');
        if (file.endsWith('/src/render/core/render-context.ts'))
          return code.replace(
            'new WebGPURenderer({ antialias,',
            'new WebGPURenderer({ trackTimestamp: !!window.auditGpu, antialias,',
          );
        if (!file.endsWith('/src/game/app.ts')) return;
        if (!code.includes(anchor)) throw Error('Driver hook missing');
        return code
          .replace(
            'graphicsQuality: suggested',
            'graphicsQuality: window.auditTier || suggested, graphicsOverrides: window.auditOverrides || {}',
          )
          .replace('await warmScene(', "performance.mark('shader-start');await warmScene(")
          .replace('presenter.prepare);', "presenter.prepare);performance.mark('shader-finish');")
          .replace(
            anchor,
            'const stopDriver = (' +
              connect.toString() +
              ')(ctx,env,presenter,rig,scenery,fx,loop,ui,distance,()=>site,startRafDriver,settingsStore,presentation);',
          );
      },
    },
  ],
});

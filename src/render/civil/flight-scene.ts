import {
  Box3,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Texture,
  type Material,
  type BufferGeometry,
} from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createSkyProbe } from '@/render/environment/sky-probe';
import type { RenderContext } from '@/render/core/render-context';
import { CHUTE_S, FLIGHT_SECONDS, SEPARATION_S, sampleFlight } from '@/civil/profile';
import { createStudy, PAINTS } from '@/civil/study';
import { createAtmosphere } from './atmosphere';
import { createCivilSite } from './site';
import { recovery } from './recovery';
import { liftoff } from './liftoff';
const smooth = MathUtils.smoothstep;
const baseYaw = (21 * Math.PI) / 180;
const DECK = 3;
function release(scene: Scene) {
  const mats = new Set<Material>(),
    buffers = new Set<BufferGeometry>(),
    maps = new Set<Texture>();
  scene.traverse((obj) => {
    if (obj instanceof InstancedMesh) obj.dispose();
    if ('geometry' in obj && obj.geometry) buffers.add(obj.geometry as BufferGeometry);
    if ('material' in obj && obj.material) {
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material as Material]) {
        mats.add(mat);
        for (const key of Object.values(mat)) if (key instanceof Texture) maps.add(key);
      }
    }
  });
  for (const item of [...mats, ...buffers, ...maps]) item.dispose();
  scene.clear();
}

export async function createFlightScene(ctx: RenderContext) {
  const { scene: art } = await new GLTFLoader().loadAsync(
    import.meta.env.BASE_URL + 'assets/models/new-shepard.glb',
  );
  const capsule = art.getObjectByName('Capsule'),
    booster = art.getObjectByName('Booster');
  if (!capsule || !booster) throw Error('Missing New Shepard exterior');
  const origin = new Box3().setFromObject(capsule, true).min.y + DECK;
  const scene = new Scene(),
    camera = new PerspectiveCamera(44, 1, 0.07, 4300);
  const fog = new FogExp2(0xd8cbbc, 0.00089);
  scene.fog = fog;
  const study = createStudy(FLIGHT_SECONDS),
    site = createCivilSite(),
    air = createAtmosphere();
  const sand = site.getObjectByName('Desert ground');
  const parachutes = recovery(),
    wake = liftoff();
  const probe = createSkyProbe(scene, ENVIRONMENT_CONFIG.lighting);
  probe.setEnabled(true);
  const sun = new DirectionalLight(0xffeed0, 3.65);
  sun.position.set(-30, 45, 35);
  sun.target.position.set(0, 4, 0);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 122 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00005;
  const fill = new HemisphereLight(0xcee6ff, 0xdfb78a, 1.18);
  const paints = new Map<MeshStandardMaterial, Color>();
  art.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    const mat = o.material;
    if (mat instanceof MeshStandardMaterial && (mat.name === 'OriginBlue' || mat.name === 'Plume'))
      paints.set(mat, mat.color.clone());
  });
  art.position.y = DECK;
  scene.add(art, site, air.sky, sun, sun.target, fill, parachutes.root, wake.root);
  let idle = 0,
    previous = '';
  const draw = (dt: number, reduced: boolean) => {
    study.tick(dt);
    const t = study.time.peek(),
      view = study.mode.peek();
    const { altitudeM: h } = sampleFlight(t);
    const { width: w, height: b } = ctx.size();
    if (!study.running.peek()) {
      const state = [
        view,
        t,
        w,
        b,
        study.focus.peek(),
        study.paint.peek(),
        study.distance.peek(),
        study.yaw.peek(),
        study.pitch.peek(),
        study.lab.peek(),
        reduced,
        ctx.renderer.shadowMap.enabled,
      ].join('|');
      idle += dt;
      if (state === previous && idle < 0.26) return;
      previous = state;
      idle = 0;
    } else previous = '';
    const portrait = b > w;
    const open = view !== 'flight';
    const inspection = view === 'inspect';
    const deployment = parachutes.update(t);
    const solo = smooth(t, SEPARATION_S, SEPARATION_S + 16);
    const space = smooth(h, 1500, 41000);
    const landing = t > CHUTE_S;
    // Floating origin follows the stack, then the capsule. Move the site, never the playback data.
    const cabinFloor = (1 - solo) * origin;
    capsule.position.y = cabinFloor - origin;
    booster.position.y = -Math.max(0, t - SEPARATION_S) * 1.68;
    booster.visible = t < SEPARATION_S + 18;
    parachutes.root.position.y = cabinFloor + 2.76;
    air.height.value = h;
    site.visible = h < 2150;
    site.position.set(landing ? -104 : 0, -h, landing ? 82 : 0);
    if (sand instanceof Mesh && sand.material instanceof MeshStandardMaterial)
      sand.material.opacity = 1 - smooth(h, 240, 1510);
    fog.density = 0.00089;
    sun.intensity = 3.65 + space * 0.86;
    fill.intensity = 1.18 - space * 0.75;
    scene.environmentIntensity = 0.51 - space * 0.32;
    const ink = study.paint.peek();
    paints.forEach((color, mat) => {
      if (ink === 'Reference') mat.color.copy(color);
      else mat.color.set(PAINTS[ink]);
    });
    const departure = smooth(h, 0, 36);
    const timeTilt = departure * (0.2 + 0.095 * space);
    const az =
      baseYaw + study.yaw.peek() + (reduced ? 0 : 0.41 * smooth(t, 0, 220) + 0.53 * smooth(t, 243, 520));
    const pitch = MathUtils.clamp(study.pitch.peek() + timeTilt - (open ? 0.105 : 0.035), -0.85, 1.32);
    const spread = smooth(t, SEPARATION_S + 3, SEPARATION_S + 17);
    const focus = inspection ? study.focus.peek() : 'Full stack';
    const aimY =
      focus === 'Capsule'
        ? 19.2
        : focus === 'Booster'
          ? 10.3
          : 11.25 * (1 - solo) + solo * 1.58 + deployment * 1.49;
    const range = open
      ? focus === 'Capsule'
        ? 10
        : focus === 'Booster'
          ? 24
          : inspection
            ? 30
            : 31
      : 37 + departure * 4 - spread * 30 + deployment * 6.25;
    const aspect = w / b;
    const k = portrait ? (inspection ? 1.83 : open ? 1.61 : 1.42) : b < 540 && !open ? 1.16 : 1;
    const adjust = portrait && (solo || focus === 'Capsule') ? Math.max(1, 0.6 / aspect) : 1;
    const dist = range * study.distance.peek() * k * adjust;
    const groundLimit = Math.max(0.85 - h, -400);
    const y = Math.max(groundLimit, aimY + dist * Math.sin(pitch));
    const radius = Math.max(3.3, Math.sqrt(Math.max(0, dist ** 2 - (y - aimY) ** 2)));
    camera.position.set(radius * Math.sin(az), y, radius * Math.cos(az));
    camera.lookAt(0, aimY, 0);
    const xShift = portrait ? 0 : open ? 0.166 : study.lab.peek() ? 0.153 : 0.035;
    const yShift = portrait
      ? inspection
        ? -0.104
        : open
          ? -0.056
          : -0.004
      : open
        ? -0.012
        : b < 540
          ? -0.126
          : -0.102;
    camera.setViewOffset(w, b, -w * xShift, -b * yShift, w, b);
    air.sky.position.copy(camera.position);
    wake.update(t, h, camera, reduced);
    ctx.updateResolution(dt, study.running.peek());
    ctx.renderer.render(scene, camera);
  };
  return {
    study,
    draw,
    dispose() {
      sun.shadow.dispose();
      air.dispose();
      wake.dispose();
      probe.dispose();
      release(scene);
    },
  };
}

/** Distance Run scenery. See docs/specs/course-art.md §3. */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Material,
  type Scene,
  type Texture,
} from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CourseTarget } from '@/config/target-course';
import { nearRoad } from '@/sim/world/course-roads';
import { targetPose } from '@/sim/world/target-course';
import { courseBurstFor } from '@/config/effects';
import { prepareBreakup, type BuildingBreakup } from './building-breakup';
import { roadGeometry, roadTexture } from './road-surface';

const SURFACE_Y = 0.12;
const SIGN_LIFT = 0.04;
const VISIBILITY_M = 2200;
const NONE: readonly number[] = [];

function paintedSurface(positions: number[], colours: number[], indices: number[]) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Four faded corners on the ground while the shared model file is unavailable. */
function groundSign() {
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const tint = new Color(0xcac5b1);
  function stripe(x: number, z: number, w: number, d: number) {
    const a = positions.length / 3;
    positions.push(x, 0, z, x, 0, z + d, x + w, 0, z + d, x + w, 0, z);
    for (let i = 0; i < 4; i++) colours.push(tint.r, tint.g, tint.b);
    indices.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      stripe(x * 0.375 - 0.125, z * 0.475 - 0.025, 0.25, 0.05);
      stripe(x * 0.475 - 0.025, z * 0.35 - 0.1, 0.05, 0.2);
    }
  }
  return paintedSurface(positions, colours, indices);
}

interface Site {
  target: CourseTarget;
  road?: Mesh;
  prop: Mesh;
  building?: BufferGeometry;
  preparation?: ReturnType<typeof prepareBreakup>;
  breakup?: BuildingBreakup;
  ready?: boolean;
  visibleRangeSq: number;
}

export function createCourseView(scene: Scene, targets: readonly CourseTarget[]) {
  const root = new Group();
  root.name = 'distance-course';
  root.visible = false;
  scene.add(root);
  let disposed = false;
  const sites: Site[] = [];
  const resources = new Set<BufferGeometry | Material | Texture>();
  let lastHit: number | undefined;
  let age = 0,
    contactX = 0,
    contactZ = 0;

  function release() {
    for (const resource of resources) resource.dispose();
    resources.clear();
  }

  async function loadModels(sign: BufferGeometry) {
    let models: Group;
    try {
      models = (await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/course-01.glb'))
        .scene;
    } catch (error) {
      if (!disposed) console.warn('Course models unavailable, using painted markers', error);
      return;
    }
    // The two trucks share geometry. All nine Blender meshes use a single material.
    models.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      resources.add(node.geometry);
      if (Array.isArray(node.material)) node.material.forEach((m) => resources.add(m));
      else resources.add(node.material);
    });
    if (disposed) return release();
    for (const site of sites) {
      const { target, prop } = site;
      const model = models.getObjectByName(target.model);
      if (!(model instanceof Mesh)) continue;
      site.ready = true;
      if (target.model === 'Barracks' || target.model === 'Hangar') site.building = model.geometry;
      prop.geometry = model.geometry;
      prop.material = model.material;
      prop.scale.setScalar(1);
      prop.castShadow = true;
      prop.position.y += (target.model.startsWith('Jet') ? 0.1 : 0) - SIGN_LIFT;
    }
    if (sites.every((site) => site.prop.geometry !== sign)) {
      resources.delete(sign);
      sign.dispose();
    }
  }

  function begin() {
    const surface = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
    let asphalt: MeshStandardMaterial | undefined;
    const sign = groundSign();
    resources.add(sign);
    resources.add(surface);
    for (const target of targets) {
      const radius = target.model === 'Hangar' ? 320 : 0;
      const prop = new Mesh(sign, surface);
      prop.name = 'course-prop-' + target.id;
      prop.receiveShadow = true;
      prop.scale.set(target.size[0], 1, target.size[2]);
      prop.position.set(target.x, target.y + SURFACE_Y + SIGN_LIFT, target.z);
      root.add(prop);
      const site: Site = { target, prop, visibleRangeSq: (VISIBILITY_M + radius) ** 2 };
      if (target.route) {
        if (!asphalt) {
          const map = roadTexture();
          asphalt = new MeshStandardMaterial({ map, roughness: 0.97 });
          resources.add(map);
          resources.add(asphalt);
        }
        const road = new Mesh(roadGeometry(target, target.route), asphalt);
        resources.add(road.geometry);
        road.name = 'course-road-' + target.id;
        road.position.set(target.x, target.y + SURFACE_Y, target.z);
        road.receiveShadow = true;
        root.add(road);
        site.road = road;
      }
      sites.push(site);
    }
    void loadModels(sign);
  }

  return {
    update(
      active: boolean,
      focus: { x: number; y: number; z: number },
      seconds: number,
      hit: CourseTarget | null,
      completedIds: readonly number[] = NONE,
      fxDt = 0,
    ) {
      if (disposed) return;
      root.visible = active;
      if (!active || !targets.length) {
        lastHit = undefined;
        return;
      }
      if (!sites.length) begin();
      if (lastHit !== hit?.id) {
        lastHit = hit?.id;
        age = 0;
        if (hit) {
          contactX = focus.x - hit.x;
          contactZ = focus.z - hit.z;
        }
      }
      if (hit) age += Math.max(0, fxDt);
      for (const site of sites) {
        const { target: t, prop, road, visibleRangeSq, building } = site;
        const truck = t.route ? targetPose(t, seconds) : undefined;
        const pose = truck ?? t;
        const visible =
          (focus.x - pose.x) ** 2 + (focus.y - pose.y) ** 2 + (focus.z - pose.z) ** 2 <= visibleRangeSq;
        if (road && t.route) road.visible = nearRoad(t.route, focus.x, focus.z, VISIBILITY_M + 8);
        const struck = hit?.id === t.id;
        const cleared = struck || completedIds.includes(t.id);
        const flashing = struck && !!site.ready && age < courseBurstFor(t.model).delay + 0.05;
        prop.visible = visible && (!cleared || !!building || flashing);
        if (!prop.visible) continue;
        if (building && !site.breakup && (cleared || fxDt > 0)) {
          const task = (site.preparation ??= prepareBreakup(building, t.model === 'Hangar'));
          let batch = task.next();
          while (cleared && !batch.done) batch = task.next();
          if (batch.done) {
            site.preparation = undefined;
            site.breakup = batch.value;
            resources.add(batch.value.geometry);
          }
        }
        if (building && cleared && site.breakup) {
          prop.geometry = site.breakup.geometry;
          site.breakup.update(struck ? age : Infinity, contactX, contactZ);
        } else if (building) prop.geometry = building;
        if (truck) {
          prop.position.set(truck.x, truck.y + SURFACE_Y + (site.ready ? 0 : SIGN_LIFT), truck.z);
          prop.rotation.set(truck.pitch, truck.yaw, 0, 'YXZ');
        }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      root.clear();
      sites.length = 0;
      release();
    },
  };
}

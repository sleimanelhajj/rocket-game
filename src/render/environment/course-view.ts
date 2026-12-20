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
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadScout } from './scout';
import { loadModel } from './packed-model';
import { TARGETS, SCOUT_ID, SCOUT_RUN, type CourseTarget } from '@/config/target-course';
import { AIRFIELD_FOOTPRINT, HANGAR_ID, MAINTENANCE_ID } from '@/config/airfield';
import type { DamageMap } from '@/sim/world/building-damage';
import { nearRoad } from '@/sim/world/course-roads';
import { coursePieces, targetPose } from '@/sim/world/target-course';
import { courseBurstFor } from '@/config/effects';
import { prepareBreakup, type BuildingBreakup } from './building-breakup';
import { createBay } from './airfield-view';
import type { CollapseSequence } from './signature-collapse';
import { roadGeometry, roadMaterial } from './road-surface';

const SURFACE_Y = 0.12;
const SIGN_LIFT = 0.04;
const VISIBILITY_M = 2200;
const COLUMN_REACTION_MPS = 200;
const COLUMN_ORIGIN_SCALE = 1 / 24; // Keep the farthest reaction inside the tank mesh.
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

/** Retain the outer walls of the Blender yard. Lift its central keep and fit a roof scanner. */
function headquarters(models: Group) {
  const base = models.getObjectByName('Barracks');
  const radar = models.getObjectByName('Radar');
  if (!(base instanceof Mesh) || !(radar instanceof Mesh)) return;
  const keep: BufferGeometry = base.geometry.clone();
  const vertices = keep.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    if (Math.abs(vertices.getX(i)) < 20 && Math.abs(vertices.getZ(i)) < 15)
      vertices.setY(i, vertices.getY(i) * 1.45);
  }
  const scanner = radar.geometry.clone().scale(0.48, 0.48, 0.48).translate(0, 16.5, 0);
  const fortress = mergeGeometries([keep, scanner]);
  keep.dispose();
  scanner.dispose();
  if (!fortress) return;
  const model = new Mesh(fortress, base.material);
  model.name = 'Headquarters';
  models.add(model);
}

// Existing Blender yards and vehicles arranged around the convoy road.
// The nearer half falls on the first hit, the other half stays operational.
function compound(t: CourseTarget): CourseTarget[] {
  if (t.id !== 43) return [t];
  const parts: CourseTarget[] = [];
  function add(model: string, dx: number, dz: number) {
    const size = TARGETS.find((s) => s.model === model)!.size;
    parts.push({ ...t, model, x: t.x + dx, z: t.z + dz, size });
  }
  add('Barracks', 0, 0);
  for (const side of [-1, 1]) {
    add('Barracks', side * 92, 54);
    add('Barracks', side * 92, -45);
    add('Radar', side * 38, -72);
    add('DefenceSystem', side * 24, 74);
    for (let i = 0; i < 3; i++) add('Tank', side * 11, 48 + 21 * i);
  }
  return parts;
}

interface Site {
  target: CourseTarget;
  bay?: ReturnType<typeof createBay>;
  sequence?: CollapseSequence;
  road?: Mesh;
  prop: Mesh;
  building?: BufferGeometry;
  preparation?: ReturnType<typeof prepareBreakup>;
  breakup?: BuildingBreakup;
  repeat?: BuildingBreakup;
  ready?: boolean;
  visibleRangeSq: number;
}

export function createCourseView(scene: Scene, targets: readonly CourseTarget[]) {
  const root = new Group();
  root.name = 'distance-course';
  root.visible = false;
  scene.add(root);
  let disposed = false;
  let scout: Awaited<ReturnType<typeof loadScout>> | undefined;

  const compoundCentre = targets.find((t) => t.id === 43);
  async function addScout() {
    try {
      const actor = await loadScout();
      if (disposed) return actor.dispose();
      scout = actor;
      actor.root.name = 'advance-scout';
      actor.root.visible = false;
      root.add(actor.root);
    } catch (error) {
      if (!disposed) console.warn('Scout model unavailable, using course marker', error);
    }
  }
  let library: Group | undefined;
  let tankTemplate: Mesh | undefined;
  const sites: Site[] = [];
  const resources = new Set<BufferGeometry | Material>();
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
      models = (await loadModel(import.meta.env.BASE_URL + 'assets/models/course-01.glb')).scene;
    } catch (error) {
      if (!disposed) console.warn('Course models unavailable, using painted markers', error);
      return;
    }
    if (!disposed && sites.some((s) => s.target.model === 'Headquarters')) headquarters(models);
    // All course meshes share the original vertex-colour material.
    models.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      resources.add(node.geometry);
      if (Array.isArray(node.material)) node.material.forEach((m) => resources.add(m));
      else resources.add(node.material);
    });
    if (disposed) return release();
    library = models;
    for (const site of sites) {
      const { target, prop } = site;
      const key = target.id === MAINTENANCE_ID ? 'Maintenance' : target.model;
      const model = models.getObjectByName(key === 'Recon' ? 'Truck' : key);
      if (!(model instanceof Mesh)) continue;
      site.ready = true;
      if (target.model === 'Tank') tankTemplate = model;
      site.building = model.geometry;
      prop.geometry = model.geometry;
      prop.material = model.material;
      // Fit the shared truck to the opening six-metre contact box.
      prop.scale.setScalar(key === 'Recon' ? 0.55 : 1);
      prop.castShadow = true;
      prop.position.y += (target.model.startsWith('Jet') ? 0.1 : 0) - SIGN_LIFT;
      if (target.model === 'Hangar') site.bay = createBay(root, models, target.id, prop, target.y);
    }
    if (sites.every((site) => site.prop.geometry !== sign)) {
      resources.delete(sign);
      sign.dispose();
    }
  }

  function begin() {
    const surface = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
    let asphalt: ReturnType<typeof roadMaterial> | undefined;
    const sign = groundSign();
    resources.add(sign);
    resources.add(surface);
    for (const target of coursePieces(targets).flatMap(compound)) {
      if (target.model === 'Safehouse' || target.model === 'Command') continue;
      if (target.model === 'Scout') void addScout();
      const radius = target.id === HANGAR_ID ? AIRFIELD_FOOTPRINT[0] : 0;
      const prop = new Mesh(sign, surface);
      prop.name = 'course-prop-' + target.id;
      prop.receiveShadow = true;
      prop.scale.set(target.size[0], 1, target.size[2]);
      prop.position.set(target.x, target.y + SURFACE_Y + SIGN_LIFT, target.z);
      root.add(prop);
      const site: Site = { target, prop, visibleRangeSq: (VISIBILITY_M + radius) ** 2 };
      if (target.model === 'Hangar') site.sequence = target.id === MAINTENANCE_ID ? 'maintenance' : 'hangar';
      if (target.model === 'Radar' && target.id !== 43) site.sequence = 'radar';
      if (target.route) {
        if (!asphalt) {
          asphalt = roadMaterial(scene, 'asphalt');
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
    get library() {
      return library;
    },
    get tankTemplate() {
      return tankTemplate;
    },
    update(
      active: boolean,
      focus: { x: number; y: number; z: number },
      seconds: number,
      hit: CourseTarget | null,
      completedIds: readonly number[] = NONE,
      fxDt = 0,
      damageRadius = 0,
      power = 1,
      damage?: DamageMap,
      deployColumn = completedIds.includes(28),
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
      if (hit || damageRadius > 0) age += Math.max(0, fxDt);
      else age = 0;
      for (const site of sites) {
        const { target: t, prop, road, visibleRangeSq, building } = site;
        if (t.id === 42 && !deployColumn) {
          prop.visible = false;
          if (road) road.visible = nearRoad(t.route!, focus.x, focus.z, VISIBILITY_M + 8);
          continue;
        }
        const moving =
          t.id === 42
            ? targetPose(t, seconds)
            : t.model === 'Truck' || t.id === SCOUT_ID
              ? targetPose(hit?.id === t.id ? hit : t, seconds)
              : undefined;
        const pose = moving ?? t;
        const visible =
          (focus.x - pose.x) ** 2 + (focus.y - pose.y) ** 2 + (focus.z - pose.z) ** 2 <= visibleRangeSq;
        if (road && t.route) road.visible = nearRoad(t.route, focus.x, focus.z, VISIBILITY_M + 8);
        const base = t.id === 43;
        const scar = base ? damage?.get('target:43') : undefined;
        const centre = base ? compoundCentre : undefined;
        const nearWing = !centre || t.z >= centre.z === (scar?.z ?? focus.z) >= centre.z;
        const struck = hit?.id === t.id && (!base || nearWing || !!scar || power >= 2);
        const collected = completedIds.includes(t.id);
        if (t.model === 'Scout') {
          // The wallet credits the clear before the impact animation begins.
          const show = visible && (struck ? !!scout && age < 1.46 : !collected);
          prop.visible = show && !scout;
          if (scout) scout.root.visible = show;
          if (show) {
            const actor = scout?.root ?? prop;
            actor.position.set(pose.x, pose.y + (scout ? 0.02 : SIGN_LIFT), pose.z);
            actor.rotation.set(0, 0, 0);
            if (struck) {
              const yaw = Math.atan2(-contactX, -contactZ);
              const travel = age * (11 + 6 * power);
              actor.position.x += Math.sin(yaw) * travel;
              actor.position.z += Math.cos(yaw) * travel;
              actor.position.y += age * (11.2 - 8 * age);
              actor.rotation.set(age * 6, yaw, age * 2.4, 'YXZ');
            }
            scout?.update(Math.min(seconds, SCOUT_RUN.distance / SCOUT_RUN.speed));
          }
          continue;
        }
        const distance = Math.hypot(
          Math.max(0, Math.abs(focus.x - pose.x) - t.size[0] / 2),
          Math.max(0, pose.y - focus.y, focus.y - pose.y - t.size[1]),
          Math.max(0, Math.abs(focus.z - pose.z) - t.size[2] / 2),
        );
        const adjacent = !base && visible && !struck && !collected && distance < damageRadius;
        const style = courseBurstFor(t.model);
        const structure = !!style.masonry;
        const saved = base
          ? nearWing || scar?.full
            ? scar
            : undefined
          : structure || site.sequence === 'radar'
            ? damage?.get('target:' + t.id)
            : undefined;
        const cleared = struck || collected || adjacent || !!saved;
        if (base && saved && !structure) {
          prop.visible = false;
          continue;
        }
        const repeat = !base && saved && !saved.full && (struck || adjacent);
        if (!repeat && site.repeat) {
          site.repeat.dispose();
          site.repeat = undefined;
        }
        prop.visible = visible && (!cleared || (!!building && (structure || struck || adjacent || !!saved)));
        site.bay?.show(prop.visible);
        if (!prop.visible) continue;
        const full =
          cleared &&
          (base ||
            !structure ||
            (!!repeat && distance < damageRadius * 0.12) ||
            (!adjacent && (!struck || !damageRadius || distance < damageRadius * 0.36)) ||
            (distance < damageRadius * 0.36 &&
              damageRadius >=
                Math.hypot(focus.x - pose.x, focus.z - pose.z) + Math.min(t.size[0], t.size[2]) * 0.3));
        const contact = struck || adjacent;
        site.bay?.update(
          contact ? focus : t,
          contact ? age : Infinity,
          power,
          contact ? damageRadius : 0,
          full && (contact || collected),
          fxDt > 0,
          saved,
          damage,
        );
        if (building && !site.breakup && (cleared || ((structure || site.sequence) && fxDt > 0))) {
          const task = (site.preparation ??= prepareBreakup(
            building,
            t.model === 'Hangar',
            t.model === 'Headquarters',
            structure || site.sequence ? 'course' : 'vehicle',
            t.id !== 42, // Sample the column analytically, including direct replay seeks.
            site.sequence,
          ));
          let batch = task.next();
          while (cleared && !batch.done) batch = task.next();
          if (batch.done) {
            site.preparation = undefined;
            site.breakup = batch.value;
          }
        }
        if (building && cleared && site.breakup) {
          let breakup = site.breakup;
          if (saved) {
            breakup.update(
              Infinity,
              saved.x - t.x,
              saved.z - t.z,
              saved.power,
              saved.radius,
              saved.y - t.y,
              base || saved.full,
            );
            prop.geometry = breakup.geometry;
            if (!repeat) continue;
            // Fracture the remaining walls, starting from their settled shape.
            if (!site.repeat) {
              const task = prepareBreakup(
                breakup.geometry,
                t.model === 'Hangar',
                t.model === 'Headquarters',
                'course',
                true,
                site.sequence,
              );
              let batch = task.next();
              while (!batch.done) batch = task.next();
              site.repeat = batch.value;
            }
            breakup = site.repeat;
          }
          prop.geometry = breakup.geometry;
          // The five tanks share one clear. Use the resolved tank pose, even for splash
          // hits. Round away the sub-tick travel between collision and rendering.
          const columnGap = t.id === 42 && struck && hit ? Math.round(hit.z - pose.z) : 0;
          const delay = structure ? 0 : style.delay + Math.abs(columnGap) / COLUMN_REACTION_MPS;
          const vehicleZ = columnGap * COLUMN_ORIGIN_SCALE;
          breakup.update(
            struck || adjacent ? Math.max(0, age - delay) : Infinity,
            base ? focus.x - t.x : moving ? 0 : struck ? contactX : adjacent ? focus.x - pose.x : 0,
            base ? focus.z - t.z : moving ? vehicleZ : struck ? contactZ : adjacent ? focus.z - pose.z : 0,
            power,
            damageRadius || 10,
            cleared && !struck && !adjacent ? 0 : focus.y - pose.y,
            full,
          );
        } else if (building) prop.geometry = building;
        if (moving) {
          prop.position.set(moving.x, moving.y + SURFACE_Y + (site.ready ? 0 : SIGN_LIFT), moving.z);
          prop.rotation.set(moving.pitch, moving.yaw, 0, 'YXZ');
        }
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      root.clear();
      scout?.dispose();
      for (const site of sites) {
        site.breakup?.dispose();
        site.repeat?.dispose();
        site.bay?.dispose();
      }
      sites.length = 0;
      release();
    },
  };
}

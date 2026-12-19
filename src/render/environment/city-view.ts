/** Streaming and inspection of city districts. See docs/specs/city-view.md. */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type Scene,
} from 'three/webgpu';
import type { CourseTarget } from '@/config/target-course';
import { settledBuildings } from './settled-buildings';
import { NO_DAMAGE, type DamageMap } from '@/sim/world/building-damage';
import { CITY_BOXES, type CitySite } from '@/config/city-sites';
import { roadGeometry, roadMaterial } from './road-surface';
import { addCityGardens } from './city-gardens';
import { loadModel } from './packed-model';
import { walkerPose, type StreetImpact } from './city-walkers';
import { createCityFractures } from './city-fractures';
import { isPortalBuild } from '@/config/distribution';
import type { FocusPoint } from './types';

const NO_CLEARS: readonly number[] = [];

export function districtFrame(aspect: number, portrait: boolean) {
  return {
    distanceScale: portrait
      ? Math.min(6, Math.max(4.5, 3.1 / aspect))
      : Math.min(6, Math.max(3.4, 6.8 / aspect)),
    verticalOffset: portrait ? 0.24 : 0,
    near: 12,
  };
}

function streets(site: CitySite, ground: number) {
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const tint = new Color();
  const rect = (x: number, z: number, w: number, d: number, y: number, color: number) => {
    tint.setHex(color);
    const i = vertices.length / 3;
    for (const [u, v] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ] as const) {
      vertices.push(x + (u * w) / 2, ground + y, z + (v * d) / 2);
      colors.push(tint.r, tint.g, tint.b);
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const { x, z } = site;
  for (const { dx, dz } of site.blocks ?? []) {
    rect(x + dx, z + dz, 108, 96, 0.045, 0x999990);
    rect(x + dx, z + dz, 85, 74, 0.065, 0xb8b4a7);
    rect(x + dx, z + dz, 79, 68, 0.08, 0x878884);
  }
  for (const r of site.roads) {
    const vertical = r.depth > r.width;
    rect(r.x, r.z, r.width, r.depth, r.plaza ? 0.15 : vertical ? 0.1 : 0.115, r.plaza ? 0x767773 : 0x42464a);
    if (r.plaza) continue;
    const along = (u: number, v: number, l: number, w: number, c: number) => {
      const cx = r.x + (vertical ? v : u),
        cz = r.z + (vertical ? u : v);
      if (Math.abs(cx - x) < 53 && Math.abs(cz - z) < 45) return;
      rect(cx, cz, vertical ? w : l, vertical ? l : w, 0.165, c);
    };
    const spacing = vertical ? 96 : 108;
    const halfBlocks = Math.round((vertical ? r.depth : r.width) / spacing) / 2;
    for (let k = 0.5 - halfBlocks; k < halfBlocks; k++) {
      for (let i = -3; i <= 3; i++) along(k * spacing + i * 10, 0, 5, 0.28, 0xd7c593);
      for (const side of [-1, 1]) {
        along(k * spacing, side * 5, spacing - 28, 0.2, 0xbfc1bb);
        for (let i = -4; i <= 4; i++)
          along(k * spacing + side * (spacing / 2 - 13), i * 1.35, 2.4, 0.65, 0xc6c7c0);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const surface = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  surface.name = 'Streets';
  surface.receiveShadow = true;
  return surface;
}

// Keep hidden gardens attached for streaming and tree strikes, but skip the frame traversal.
class DistrictGroup extends Group {
  override updateMatrixWorld(force?: boolean) {
    if (this.visible) super.updateMatrixWorld(force);
  }
}

function buildDistrict(
  scene: Scene,
  site: CitySite,
  kit: Group,
  targets: readonly CourseTarget[],
  highwayMaterial: () => ReturnType<typeof roadMaterial>,
) {
  const group = new DistrictGroup(),
    near = new DistrictGroup(),
    far = new DistrictGroup();
  const ruins = settledBuildings(group);
  group.name = site.name;
  const ground = site.objects[0]!.y;
  const asphalt = streets(site, ground);
  group.add(near, far, asphalt);
  const highways = (site.links ?? []).map((link) => {
    const origin = link.rows[0]!;
    const road = new Mesh(roadGeometry(origin, link), highwayMaterial());
    road.position.set(origin.x, origin.y + 0.12, origin.z);
    road.receiveShadow = true;
    road.name = 'Intercity road';
    group.add(road);
    return road;
  });
  const releaseGardens = addCityGardens(scene, near, site);
  const transform = new Object3D();
  function batch(parent: Group, name: string, count: number) {
    const part = kit.getObjectByName(name) as Mesh;
    const mesh = new InstancedMesh(part.geometry, part.material, count);
    mesh.name = name;
    mesh.castShadow = parent === near;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const facades: ((focus: FocusPoint, reach: number) => void)[] = [];
  for (const [name, box] of Object.entries(CITY_BOXES)) {
    const pieces = site.objects.filter((p) => p.model === name);
    if (!pieces.length) continue;
    const isBuilding = box[1] > 6;
    // The distant skyline needs only one draw per type. Split the close view
    // into neighbourhoods so flying past one edge doesn't draw every window.
    const simple = isBuilding ? batch(far, name + 'Far', pieces.length) : undefined;
    const sectors = new Map<number, typeof pieces>();
    for (const p of pieces) {
      const key = isBuilding ? Math.round((p.x - site.x) / 324) + 5 * Math.round((p.z - site.z) / 288) : 0;
      const sector = sectors.get(key);
      if (sector) sector.push(p);
      else sectors.set(key, [p]);
    }
    let simpleIndex = 0;
    for (const lots of sectors.values()) {
      const close = batch(near, name, lots.length);
      close.userData = { impactKind: isBuilding ? 'building' : 'prop', box };
      if (simple) {
        const full = close.geometry;
        facades.push((focus, reach) => {
          const limit = Math.max(180, reach + 26);
          const detailed = lots.some(
            (p) =>
              (focus.x - p.x) ** 2 + (focus.z - p.z) ** 2 + Math.max(0, focus.y - p.y - box[1]) ** 2 <
              limit ** 2,
          );
          close.geometry = detailed ? full : simple.geometry;
          close.castShadow = detailed;
        });
      }
      lots.forEach((p, i) => {
        transform.position.set(p.x, p.y + 0.12, p.z);
        transform.rotation.set(0, p.yaw, 0);
        transform.updateMatrix();
        close.setMatrixAt(i, transform.matrix);
        simple?.setMatrixAt(simpleIndex, transform.matrix);
        if (!simple) return;
        const safehouse = isBuilding
          ? targets.find(
              (t) =>
                (t.model === 'Safehouse' || t.model === 'Command') &&
                Math.abs(t.x - p.x) < 0.1 &&
                Math.abs(t.z - p.z) < 0.1,
            )
          : undefined;
        if (safehouse) {
          close.userData.safehouseIndex = i;
          close.userData.safehouseId = safehouse.id;
          if (safehouse.briefing === 'CityHQ' && name === 'Pinnacle') {
            close.userData.headquarters = { id: safehouse.id, index: i };
          }
        }
        ruins.add(close, i, p.x, p.z, simple, safehouse?.id, simpleIndex++);
      });
    }
  }
  const people = isPortalBuild() ? null : batch(near, 'Pedestrian', site.walkers.length);
  if (people) people.frustumCulled = false;
  const lastFocus = new Vector3();
  let lastReach = -1;
  let lastTime = NaN;
  let lastBlast: StreetImpact | undefined;
  let lastElapsed: number | undefined;
  function update(
    focus: FocusPoint,
    distance: number,
    time: number,
    completed: readonly number[],
    damage: DamageMap,
    blast?: StreetImpact,
  ) {
    near.visible = distance < 1150;
    far.visible = !near.visible;
    const reach = blast?.reach ?? 0;
    if (near.visible && (lastReach !== reach || !lastFocus.equals(focus))) {
      for (const select of facades) select(focus, reach);
      lastFocus.copy(focus);
      lastReach = reach;
    }
    if (!blast) ruins.update(damage, completed);
    if (!people) return;
    people.visible = distance < 720;
    if (!people.visible) return;
    if (time === lastTime && blast === lastBlast && blast?.elapsed === lastElapsed) return;
    lastTime = time;
    lastBlast = blast;
    lastElapsed = blast?.elapsed;
    site.walkers.forEach((path, i) => {
      const pose = walkerPose(path, i, time, blast, ground);
      transform.position.set(pose.x, ground + 0.12, pose.z);
      transform.rotation.set(pose.fall, pose.yaw, Math.sin(time * 9 + i) * 0.035, 'YXZ');
      transform.scale.setScalar(pose.scale);
      transform.updateMatrix();
      people.setMatrixAt(i, transform.matrix);
    });
    people.instanceMatrix.needsUpdate = true;
  }
  function dispose() {
    releaseGardens();
    ruins.dispose();
    group.traverse((o) => {
      if (o instanceof InstancedMesh) o.dispose();
    });
    for (const road of highways) road.geometry.dispose();
    asphalt.geometry.dispose();
    asphalt.material.dispose();
  }
  return { group, update, dispose };
}
function disposeKit(kit: Group) {
  const materials = new Set<MeshStandardMaterial>();
  kit.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      materials.add(o.material);
    }
  });
  materials.forEach((m) => m.dispose());
}
export function createCityView(
  scene: Scene,
  sites: readonly CitySite[],
  load = async () => (await loadModel(import.meta.env.BASE_URL + 'assets/models/city.glb')).scene,
  targets: readonly CourseTarget[] = [],
) {
  const districts = new Map<CitySite, ReturnType<typeof buildDistrict>>();
  let fractures: ReturnType<typeof createCityFractures> | undefined;
  let asphalt: ReturnType<typeof roadMaterial> | undefined;
  const highwayMaterial = () => {
    if (!asphalt) {
      asphalt = roadMaterial(scene, 'asphalt');
      asphalt.polygonOffset = true;
      asphalt.polygonOffsetFactor = -1;
      asphalt.polygonOffsetUnits = -2;
    }
    return asphalt;
  };
  let failed = false,
    loading = false,
    disposed = false,
    kit: Group | undefined,
    blast: StreetImpact | undefined;
  function update(
    active: boolean,
    at: FocusPoint,
    time: number,
    dt: number,
    completed: readonly number[] = NO_CLEARS,
    damage: DamageMap = NO_DAMAGE,
  ) {
    if (disposed) return;
    if (blast) blast.elapsed += dt;
    else if (active && dt > 0) fractures?.advance();
    const focus = blast ?? at;
    for (const site of sites) {
      const dist = active
        ? Math.hypot(focus.x - site.x, focus.y - site.objects[0]!.y, focus.z - site.z)
        : Infinity;
      if (!loading && dist < 7400) {
        loading = true;
        void load()
          .then((sceneKit) => {
            if (disposed) disposeKit(sceneKit);
            else {
              kit = sceneKit;
              const models = new Set<string>();
              for (const site of sites) for (const object of site.objects) models.add(object.model);
              fractures = createCityFractures(
                kit,
                targets.some((t) => t.briefing === 'CityHQ'),
                models,
              );
            }
          })
          .catch(() => {
            // packedResponse has already retried. Allow another attempt only after a new sortie.
            failed = true;
          });
      }
      let district = districts.get(site);
      if (!kit || dist > 5200) {
        if (district) district.group.visible = false;
        continue;
      }
      if (!district) {
        district = buildDistrict(scene, site, kit, targets, highwayMaterial);
        districts.set(site, district);
        scene.add(district.group);
      }
      district.group.visible = true;
      district.update(focus, dist, time, completed, damage, blast);
    }
  }
  return {
    update,
    get library() {
      return kit;
    },
    impact(at: FocusPoint, reach: number, time: number) {
      blast = { x: at.x, y: at.y, z: at.z, reach, time, elapsed: 0 };
      update(true, at, time, 0);
    },
    reset() {
      blast = undefined;
      if (failed) {
        loading = false;
        failed = false;
      }
    },
    dispose() {
      disposed = true;
      for (const d of districts.values()) {
        scene.remove(d.group);
        d.dispose();
      }
      districts.clear();
      fractures?.dispose();
      asphalt?.dispose();
      if (kit) disposeKit(kit);
    },
  };
}

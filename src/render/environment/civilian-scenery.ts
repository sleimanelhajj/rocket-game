/** Settlement rendering. See docs/specs/civilian-scenery.md. */
import { plantTrees } from './tree-strikes';
import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  LineSegments,
  LineBasicMaterial,
  Float32BufferAttribute,
  BufferGeometry,
  Vector3,
  TextureLoader,
  RepeatWrapping,
  SRGBColorSpace,
  type Scene,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { settledBuildings } from './settled-buildings';
import { NO_DAMAGE, OUTBUILDINGS, type DamageMap } from '@/sim/world/building-damage';
import { STRUCTURE_BOXES } from '@/config/civilian-sites';
import { roadMaterial } from './road-surface';
import { prepareRuralTexture } from './rural-texture';
import { loadModel } from './packed-model';
import type { IslandWorld } from '@/sim/world';
import {
  civilianPlots,
  dressVillage,
  fieldHedges,
  type Ornament,
  plotBuildings,
  plotSurfaces,
} from './civilian-plots';
import type { FocusPoint } from './types';

import type { VegetationModels } from './vegetation-models';

type PlantLibrary = () => Promise<VegetationModels>;
const gardens = new WeakMap<Scene, PlantLibrary>();
/** Borrow the island's models. Their owner handles materials, geometry and wind. */
export function registerVillagePlants(scene: Scene, models: PlantLibrary) {
  gardens.set(scene, models);
}

/** Borrow the current island library without creating a second vegetation loader. */
export function borrowVillagePlants(scene: Scene) {
  return gardens.get(scene)?.();
}

export function createCivilianScenery(scene: Scene, world: IslandWorld) {
  if (world.source !== 'authored' || !world.targets?.length)
    return { update: () => undefined, dispose: () => undefined };
  const root = new Group();
  root.name = 'Civilian scenery';
  root.visible = false;
  scene.add(root);
  const plots = civilianPlots.map((plot) => ({
    plot,
    y: world.groundHeightAt(plot.x, plot.z),
    group: new Group(),
    meadow: new Group(),
    hedges: [] as HedgeBatches[],
    distance: 0,
    trees: [] as Ornament[],
    pendingPlants: undefined as Ornament[] | undefined,
    nearGarden: false,
    treeBatches: [] as InstancedMesh[],
    plantsFrom: undefined as PlantLibrary | undefined,
    rotor: null as InstancedMesh | null,
    rotorTime: Number.NaN,
    ruins: undefined as ReturnType<typeof settledBuildings> | undefined,
  }));
  const resources = new Set<{ dispose(): void }>();
  let disposed = false,
    requested = false;
  let source: Group | undefined;
  let asphalt: ReturnType<typeof roadMaterial>;
  const walls = new MeshStandardMaterial({ vertexColors: true, roughness: 0.87 });
  const gravel = roadMaterial(scene, 'gravel');
  resources.add(walls);
  function surface(
    material: MeshStandardMaterial | ReturnType<typeof roadMaterial>,
    name: string,
    strip = false,
  ) {
    if (typeof document === 'undefined') return;
    const loader = new TextureLoader();
    function apply(channel: 'map' | 'normalMap' | 'roughnessMap', suffix: string) {
      loader.load(
        import.meta.env.BASE_URL + 'assets/textures/rural/' + name + '-' + suffix + '.webp',
        (image) =>
          void prepareRuralTexture(image, strip, (texture) => {
            if (disposed) {
              texture.dispose();
              return;
            }
            resources.add(texture);
            texture.anisotropy = 2;
            if (strip) texture.wrapT = RepeatWrapping;
            if (channel === 'map') {
              texture.colorSpace = SRGBColorSpace;
              material.color.set(0xffffff);
            }
            if (channel === 'roughnessMap') {
              material.roughness = 1;
              material.aoMap = texture;
              if (!strip) {
                material.metalness = 1;
                material.metalnessMap = texture;
              }
            }
            material[channel] = texture;
            material.needsUpdate = true;
          }),
      );
    }
    if (name !== 'lane') apply('map', 'color');
    apply('normalMap', 'normal');
    apply('roughnessMap', 'arm');
    if (strip) material.alphaTest = 0.42;
  }
  type Site = (typeof plots)[number];
  const plantMatrix = new Matrix4(),
    plantScale = new Vector3();
  const hedgeCrowns = new Map<BufferGeometry, BufferGeometry>();
  // Only the garden trees need a second set of instances when high
  // detail arrives. The island owns the source meshes, this layer owns the distant crowns.
  function plant(site: Site) {
    const getModels = gardens.get(scene);
    if (!getModels) return;
    const near = site.meadow.visible;
    if (site.plantsFrom === getModels && site.nearGarden === near) return;
    site.nearGarden = near;
    site.plantsFrom = getModels;
    void getModels()
      .then((library) => {
        if (disposed || getModels !== site.plantsFrom || near !== site.nearGarden) return;
        const ornaments = site.pendingPlants;
        site.pendingPlants = undefined;
        const all = ornaments ? [...ornaments, ...fieldHedges(site.plot, world)] : site.trees;
        for (const old of site.treeBatches) {
          old.removeFromParent();
          old.dispose();
          resources.delete(old);
        }
        site.treeBatches.length = 0;
        for (const key of new Set(all.map((o) => o.model))) {
          const group = all.filter((o) => o.model === key);
          const model = !near && key.startsWith('Garden_') ? 'Tree_Broadleaf_' + key.slice(-1) + '_Far' : key;
          const parts = library.get(model) ?? [];
          // Stable random order lets us split a prefix/suffix pair using
          // only instance counts without moving any of the actual plants.
          const foliage = key.startsWith('Bush_') ? parts.find((p) => p.material.alphaTest > 0) : undefined;
          const detail: InstancedMesh[] = [];
          if (foliage) group.sort((a, b) => a.yaw - b.yaw);
          for (const part of parts) {
            const batch = new InstancedMesh(part.geometry, part.material, group.length);
            batch.name = 'Garden ' + key;
            batch.userData.impactKind =
              key.startsWith('Garden_') || key.startsWith('Tree_') ? 'tree' : 'grass';
            if (key.startsWith('Garden_')) site.treeBatches.push(batch);
            const grass = key.startsWith('Grass');
            batch.receiveShadow = true;
            batch.castShadow = !grass;
            resources.add(batch);
            group.forEach(({ x, z, yaw, scale = 1 }, i) => {
              batch.setMatrixAt(
                i,
                plantMatrix
                  .makeRotationY(yaw)
                  .scale(plantScale.setScalar(scale))
                  .setPosition(x - site.plot.x, world.groundHeightAt(x, z) - 0.09, z - site.plot.z),
              );
            });
            (grass ? site.meadow : site.group).add(batch);
            if (batch.userData.impactKind === 'tree') plantTrees(batch);
            if (foliage) {
              batch.computeBoundingSphere();
              detail.push(batch);
            }
          }
          if (foliage) {
            let crown = hedgeCrowns.get(foliage.geometry);
            if (!crown) {
              crown = hedgeCrown(foliage.geometry);
              hedgeCrowns.set(foliage.geometry, crown);
              resources.add(crown);
            }
            const proxy = new InstancedMesh(crown, foliage.material, group.length);
            proxy.name = 'Hedge ' + key;
            proxy.userData.impactKind = 'grass';
            proxy.receiveShadow = true;
            const m = new Matrix4();
            for (let i = 0; i < group.length; i++) {
              detail[0]!.getMatrixAt(i, m);
              proxy.setMatrixAt(group.length - 1 - i, m);
            }
            proxy.computeBoundingSphere();
            site.group.add(proxy);
            resources.add(proxy);
            const hedge = { detail, proxy, total: group.length };
            site.hedges.push(hedge);
            setHedgeDistance(hedge, site.distance);
          }
        }
      })
      .catch(() => {
        /* Optional vegetation may be unavailable. */
      });
  }
  resources.add(gravel);
  async function load() {
    try {
      const models = await loadModel(import.meta.env.BASE_URL + 'assets/models/civilian-01.glb');
      source = models.scene;
      source.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        resources.add(node.geometry);
        resources.add(node.material);
      });
      if (disposed) {
        source = undefined;
        return release();
      }
      asphalt = roadMaterial(scene, 'lane');
      surface(walls, 'village');
      surface(asphalt, 'lane', true);
      surface(gravel, 'track', true);
      resources.add(asphalt);
    } catch {
      // Optional scenery must never block flight.
      source = undefined;
    }
  }

  function build(site: (typeof plots)[number]) {
    const { plot, group } = site;
    group.position.set(plot.x, 0, plot.z);
    const ruins = (site.ruins = settledBuildings(group));
    resources.add(ruins);
    root.add(group);
    group.add(site.meadow);
    const surfaces = plotSurfaces(plot, world);
    const yards = surfaces.slice(1);
    const apron = mergeGeometries(yards);
    for (const geometry of yards) geometry.dispose();
    [surfaces[0]!, apron].forEach((geometry, i) => {
      resources.add(geometry);
      const mesh = new Mesh(geometry, i ? gravel : asphalt);
      mesh.position.y = i ? 0.17 : 0.22;
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    const dressing = dressVillage(plot, world);
    site.trees = dressing.plants.filter((p) => p.model.startsWith('Garden_'));
    site.pendingPlants = dressing.plants;
    const spans = utilityLines(dressing.props, plot.x, plot.z, world);
    spans.userData.impactKind = 'wires';
    group.add(spans);
    resources.add(spans.geometry);
    resources.add(spans.material);
    const buildings: Ornament[] = [...plotBuildings(plot), ...dressing.props];
    for (const name of new Set(buildings.map((item) => item.model))) {
      const part = source?.getObjectByName(name);
      if (!(part instanceof Mesh)) continue;
      const items = buildings.filter((item) => item.model === name);
      const mesh = new InstancedMesh(part.geometry, walls, items.length);
      resources.add(mesh);
      mesh.name = name;
      const structure = STRUCTURE_BOXES[name] ?? OUTBUILDINGS[name];
      mesh.userData.impactKind = structure && name !== 'Turbine' ? 'building' : 'prop';
      if (structure) mesh.userData.box = structure;
      if (!structure && name !== 'Rotor') {
        if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
        mesh.userData.box = part.geometry.boundingBox.getSize(new Vector3()).toArray();
      }
      mesh.castShadow = mesh.receiveShadow = true;
      items.forEach(({ x, z, yaw, lift = 0, pitch, slope }, i) => {
        const matrix = new Matrix4().makeRotationY(yaw);
        if (pitch) matrix.multiply(new Matrix4().makeRotationZ(pitch));
        if (slope) matrix.multiply(new Matrix4().makeRotationX(slope));
        const rotor = name === 'Rotor';
        matrix.setPosition(
          x - plot.x,
          world.groundHeightAt(x, z) + (rotor ? 84 : lift),
          z - plot.z + (rotor ? 5 : 0),
        );
        mesh.setMatrixAt(i, matrix);
        if (mesh.userData.impactKind === 'building') {
          if (name === 'ClockTower') {
            const command = world.targets?.find((t) => t.model === 'Command' && t.x === x && t.z === z);
            if (command) {
              mesh.userData.safehouseIndex = i;
              mesh.userData.safehouseId = command.id;
            }
          }
          ruins.add(mesh, i, x, z);
        }
      });
      if (name === 'Rotor') site.rotor = mesh;
      group.add(mesh);
    }
  }
  const matrix = new Matrix4(),
    hub = new Vector3();
  function update(active: boolean, focus: FocusPoint, seconds: number, damage: DamageMap = NO_DAMAGE) {
    if (disposed) return;
    root.visible = active;
    if (!active) return;
    let nearest: Site | undefined;
    for (const site of plots) {
      const { plot, group } = site;
      const d2 = (plot.x - focus.x) ** 2 + (plot.z - focus.z) ** 2 + (site.y - focus.y) ** 2;
      site.meadow.visible = d2 < 350 ** 2;
      group.visible = d2 < 3800 ** 2;
      if (!group.visible) continue;
      if (!requested) {
        requested = true;
        void load();
      }
      site.distance = Math.sqrt(d2);
      if (!group.parent && (!nearest || site.distance < nearest.distance)) nearest = site;
    }
    if (!source) return;
    if (nearest) build(nearest);
    for (const site of plots) {
      if (!site.group.visible || !site.group.parent) continue;
      site.ruins?.update(damage);
      for (const hedge of site.hedges) setHedgeDistance(hedge, site.distance);
      plant(site);
      const rotor = site.rotor;
      if (!rotor || rotor.userData.impacted || site.rotorTime === seconds) continue;
      site.rotorTime = seconds;
      for (let i = 0; i < rotor.count; i++) {
        rotor.getMatrixAt(i, matrix);
        hub.setFromMatrixPosition(matrix);
        matrix.makeRotationZ(seconds * (0.8 + i * 0.04) + i * 1.5);
        matrix.setPosition(hub);
        rotor.setMatrixAt(i, matrix);
      }
      rotor.instanceMatrix.needsUpdate = true;
    }
  }
  function release() {
    for (const r of resources) r.dispose();
    resources.clear();
  }
  function dispose() {
    disposed = true;
    root.removeFromParent();
    release();
    source = undefined;
  }
  return { update, dispose };
}

/** Three modest spans droop between crossarms, anchored to each ground height. */
function utilityLines(props: Ornament[], ox: number, oz: number, world: IslandWorld) {
  const poles = props.filter((p) => p.model === 'Utility');
  const positions: number[] = [];
  function end(p: Ornament, d: number) {
    return new Vector3(
      p.x - ox + Math.sin(p.yaw) * d,
      world.groundHeightAt(p.x, p.z) + 7.83,
      p.z - oz + Math.cos(p.yaw) * d,
    );
  }
  for (let i = 1; i < poles.length; i++)
    for (const offset of [-1.17, 0, 1.17]) {
      const a = end(poles[i - 1]!, offset),
        b = end(poles[i]!, offset);
      let prev = a;
      for (let j = 1; j <= 12; j++) {
        const t = j / 12;
        const next = a.clone().lerp(b, t);
        next.y -= 4 * t * (1 - t) * a.distanceTo(b) * 0.025;
        positions.push(...prev.toArray(), ...next.toArray());
        prev = next;
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return new LineSegments(
    geometry,
    new LineBasicMaterial({ color: 0x262a29, transparent: true, opacity: 0.44 }),
  );
}

type HedgeBatches = { detail: InstancedMesh[]; proxy: InstancedMesh; total: number };

function setHedgeDistance({ detail, proxy, total }: HedgeBatches, distance: number) {
  const far = Math.round(total * Math.max(0, Math.min(1, (distance - 460) / 180)));
  proxy.count = far;
  proxy.visible = far > 0;
  for (const batch of detail) {
    batch.count = total - far;
    batch.visible = far < total;
  }
}

/** Twelve broad sprays sample the same leaf atlas and retain the shape,
 * height and off-centre growth of each species at small screen sizes. */
function hedgeCrown(source: BufferGeometry) {
  const tex = source.getAttribute('uv');
  const colorSize = source.getAttribute('color').itemSize;
  const box = source.boundingBox!;
  const centre = box.getCenter(new Vector3());
  const half = box.getSize(new Vector3()).multiplyScalar(0.5);
  const pos: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  let left = 1,
    right = 0,
    top = 1,
    bottom = 0;
  for (let i = 0; i < tex.count; i++) {
    left = Math.min(left, tex.getX(i));
    right = Math.max(right, tex.getX(i));
    top = Math.min(top, tex.getY(i));
    bottom = Math.max(bottom, tex.getY(i));
  }
  const n = new Vector3();
  for (let i = 0; i < 12; i++) {
    const a = i * 2.39996,
      c = Math.cos(a),
      s = Math.sin(a);
    const overhead = i >= 9;
    const start = pos.length / 3;
    for (const t of [0, 1])
      for (const k of [-1, 1]) {
        const radius = overhead ? (t - 0.5) * 1.58 : 0.08 + t * 0.69;
        const y = overhead ? 0.45 - 0.23 * t : (2 - 0.13 * (i % 3)) * t - 1;
        const x = radius * c - k * s * 0.62,
          z = radius * s + k * c * 0.62;
        pos.push(centre.x + x * half.x, centre.y + y * half.y, centre.z + z * half.z);
        n.set(x, y * 0.5 + 0.68, z).normalize();
        normals.push(n.x, n.y, n.z);
        colors.push(0.26 * t, 0.8 * t, 0.46 + 0.22 * t);
        if (colorSize === 4) colors.push(1);
        uv.push(k < 0 ? left : right, t ? top : bottom);
      }
    index.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(colors, colorSize));
  g.setIndex(index);
  return g;
}

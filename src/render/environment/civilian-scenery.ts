/** Visual-only settlements. See docs/specs/civilian-scenery.md. */
import { Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3, type Scene } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { SandboxWorld } from '@/sim/world';
import { civilianPlots, plotBuildings, plotSurfaces } from './civilian-plots';
import { roadTexture } from './road-surface';
import type { FocusPoint } from './types';

export function createCivilianScenery(scene: Scene, world: SandboxWorld) {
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
    rotor: null as InstancedMesh | null,
  }));
  const resources = new Set<{ dispose(): void }>();
  let disposed = false,
    requested = false;
  let source: Group | undefined;
  let asphalt: MeshStandardMaterial;
  const gravel = new MeshStandardMaterial({ color: 0xb5a385, roughness: 1 });
  resources.add(gravel);
  async function load() {
    try {
      const models = await new GLTFLoader().loadAsync(
        import.meta.env.BASE_URL + 'assets/models/civilian-01.glb',
      );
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
      const map = roadTexture();
      asphalt = new MeshStandardMaterial({ map, roughness: 1 });
      resources.add(asphalt);
      resources.add(map);
    } catch {
      // Optional scenery must never block flight.
      source = undefined;
    }
  }

  function build(site: (typeof plots)[number]) {
    const { plot, group } = site;
    group.position.set(plot.x, 0, plot.z);
    root.add(group);
    const surfaces = plotSurfaces(plot, world);
    const yards = surfaces.slice(1);
    const apron = mergeGeometries(yards);
    for (const geometry of yards) geometry.dispose();
    [surfaces[0]!, apron].forEach((geometry, i) => {
      resources.add(geometry);
      const mesh = new Mesh(geometry, i ? gravel : asphalt);
      mesh.position.y = i ? 0.1 : 0.14;
      mesh.receiveShadow = true;
      group.add(mesh);
    });
    const buildings = plotBuildings(plot);
    for (const name of new Set(buildings.map((item) => item.model))) {
      const part = source?.getObjectByName(name);
      if (!(part instanceof Mesh)) continue;
      const items = buildings.filter((item) => item.model === name);
      const mesh = new InstancedMesh(part.geometry, part.material, items.length);
      resources.add(mesh);
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      items.forEach(({ x, z, yaw }, i) => {
        const matrix = new Matrix4().makeRotationY(yaw);
        const rotor = name === 'Rotor';
        matrix.setPosition(
          x - plot.x,
          world.groundHeightAt(x, z) + (rotor ? 84 : 0),
          z - plot.z + (rotor ? 5 : 0),
        );
        mesh.setMatrixAt(i, matrix);
      });
      if (name === 'Rotor') site.rotor = mesh;
      group.add(mesh);
    }
  }
  const matrix = new Matrix4(),
    hub = new Vector3();
  function update(active: boolean, focus: FocusPoint, seconds: number) {
    if (disposed) return;
    root.visible = active;
    if (!active) return;
    for (const site of plots) {
      const { plot, group } = site;
      const d2 = (plot.x - focus.x) ** 2 + (plot.z - focus.z) ** 2 + (site.y - focus.y) ** 2;
      group.visible = d2 < 3800 ** 2;
      if (!group.visible) continue;
      if (!requested) {
        requested = true;
        void load();
      }
      if (!source) continue;
      if (!group.parent) build(site);
      const rotor = site.rotor;
      if (!rotor) continue;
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

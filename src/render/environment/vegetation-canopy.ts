/** The two canopy textures are stands assembled from Blender crown bakes.
 * Only seen from high flight, when individual tree thinning leaves large gaps.
 */
import {
  Color, Group, InstancedMesh, Matrix4, MeshLambertMaterial, PlaneGeometry, Quaternion, SRGBColorSpace,
  TextureLoader, Vector3,
} from 'three/webgpu';
import type { IslandWorld } from '@/sim/world/island-world';
import { onCourseSite } from '@/sim/world/target-course';
import { onCivilianSite } from './civilian-plots';
import { hash01, surfaceNormalY } from './scatter-placement';
import { woodlandCover } from './terrain-countryside';
import type { FocusPoint } from './types';

const STRIDE = 32;
const RADIUS = 4350;
const ramp = (x: number) => Math.min(1, Math.max(0, x));

/** Fade each clump independently into the terrain colour at high flight. */
export function canopyScale(distanceM: number, heightM: number) {
  return ramp((heightM - 180) / 520) * ramp((RADIUS - distanceM) / 980) * ramp((6500 - heightM) / 1800);
}

export function createDistantCanopy(group: Group) {
  const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const meshes = ['upland', 'lowland'].map((name) => {
    const map = new TextureLoader().load('/assets/textures/woodland/' + name + '.png');
    map.colorSpace = SRGBColorSpace;
    const material = new MeshLambertMaterial({ map, alphaTest: 0.36 });
    const mesh = new InstancedMesh(plane, material, Math.ceil((2 * RADIUS / STRIDE + 3) ** 2));
    mesh.name = 'highland-canopy-' + name;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  });
  const matrix = new Matrix4();
  const position = new Vector3();
  const scale = new Vector3();
  const tilt = new Quaternion();
  const yaw = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const normal = new Vector3();
  const colour = new Color();
  let last: FocusPoint | null = null;
  return {
    reset() {
      last = null;
      for (const mesh of meshes) mesh.count = 0;
    },
    update(world: IslandWorld, focus: FocusPoint) {
      if (last && Math.hypot(last.x - focus.x, last.z - focus.z, last.y - focus.y) < 125) return;
      last = { ...focus };
      for (const mesh of meshes) mesh.count = 0;
      const hf = world.heightfield;
      const ground = world.groundHeightAt;
      const i0 = Math.floor((focus.x - RADIUS) / STRIDE);
      const j0 = Math.floor((focus.z - RADIUS) / STRIDE);
      const side = Math.ceil(2 * RADIUS / STRIDE) + 1;
      for (let i = i0; i < i0 + side; i++) {
        for (let j = j0; j < j0 + side; j++) {
          const x = (i + hash01(i, j, 1701)) * STRIDE;
          const z = (j + hash01(i, j, 1702)) * STRIDE;
          if (Math.max(Math.abs(x), Math.abs(z)) >= world.halfExtent - 40) continue;
          const forest = woodlandCover(x, z);
          if (forest < 0.54 || hash01(i, j, 1703) > forest) continue;
          const distance = Math.hypot(x - focus.x, z - focus.z);
          if (distance >= RADIUS) continue;
          const y = ground(x, z);
          const elevation = y - world.seaLevel;
          if (elevation < 7 || elevation > 420 || surfaceNormalY(hf, x, z) < 0.86) continue;
          const blend = canopyScale(distance, focus.y - y);
          if (blend < 0.08) continue;
          if (Math.hypot(x - world.launchPad.x, z - world.launchPad.z) < world.launchPad.flatRadiusM + 55) continue;
          if (onCourseSite(world.targets ?? [], x, z) || onCivilianSite(x, z) || world.roadClearance?.(x, z)) continue;
          const mesh = meshes[hash01(i, j, 1704) < 0.21 + elevation / 420 ? 0 : 1]!;
          // Pull the footprint back from cropped parcels on all four sides of the stand.
          const margin = Math.min(woodlandCover(x - 14, z), woodlandCover(x + 14, z),
            woodlandCover(x, z - 14), woodlandCover(x, z + 14));
          const span = (34 + 22 * hash01(i, j, 1705)) * blend * (0.53 + 0.47 * ramp(margin / 0.42));
          normal.set(ground(x - 14, z) - ground(x + 14, z), 28, ground(x, z - 14) - ground(x, z + 14)).normalize();
          tilt.setFromUnitVectors(up, normal);
          yaw.setFromAxisAngle(up, hash01(i, j, 1706) * Math.PI * 2);
          matrix.compose(position.set(x, y + 8, z), tilt.multiply(yaw), scale.set(span, 1, span * (0.68 + hash01(i, j, 1708) * 0.41)));
          mesh.setMatrixAt(mesh.count, matrix);
          mesh.setColorAt(mesh.count, colour.setScalar(0.88 + 0.47 * hash01(i, j, 1707)));
          mesh.count++;
        }
      }
      for (const mesh of meshes) {
        mesh.computeBoundingSphere();
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.material.map?.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
      plane.dispose();
    },
  };
}

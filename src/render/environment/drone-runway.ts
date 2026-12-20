/** Chapter 2 takeoff site. See docs/specs/drone-departures.md. */
import {
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Group,
  type Material,
  type BufferGeometry,
} from 'three/webgpu';
import { droneAirframe } from '@/config/drone-airframes';
import { ENVIRONMENT_CONFIG } from '@/config/environment';
import type { IslandEnvironment } from './island-environment';

export function launchSurface(drone: boolean, vehicle: number) {
  return drone ? droneAirframe(vehicle).departure : 'rail';
}

export function rocketPlume(drone: boolean, vehicle: number, age: number, released: boolean) {
  return !drone || released || (launchSurface(drone, vehicle) === 'rail' && age < 0.35);
}

export function onStrip(dx: number, dz: number) {
  return Math.abs(dx) < 18.5 && dz >= -77.5 && dz <= 65.5;
}

export function createDroneRunway(root: Group, pad: { x: number; z: number; heightM: number }) {
  root.visible = false;
  root.position.set(pad.x, pad.heightM + ENVIRONMENT_CONFIG.launchPad.markerLiftM, pad.z);
  const resources = new Set<BufferGeometry | Material>();
  root.traverse((part) => {
    if (!(part instanceof Mesh)) return;
    resources.add(part.geometry);
    for (const material of [part.material].flat()) resources.add(material);
    part.receiveShadow = true;
    if (
      part.name !== 'Runway' ||
      !(part.material instanceof MeshStandardMaterial) ||
      typeof document === 'undefined'
    )
      return;
    const loader = new TextureLoader();
    const pavement = part.material;
    for (const name of ['aggregate', 'relief'] as const) {
      const tile = loader.load(import.meta.env.BASE_URL + 'assets/textures/apron/' + name + '.webp');
      tile.wrapS = tile.wrapT = RepeatWrapping;
      tile.anisotropy = 4;
      if (name === 'aggregate') {
        tile.colorSpace = SRGBColorSpace;
        pavement.map = tile;
        pavement.color.multiplyScalar(2.25);
      } else {
        pavement.normalMap = tile;
        pavement.normalScale.setScalar(0.45);
      }
      pavement.addEventListener('dispose', () => tile.dispose());
    }
  });
  return {
    object: root,
    show(active: boolean, env: Pick<IslandEnvironment, 'setRunway'>) {
      if (active === root.visible) return;
      root.visible = active;
      env.setRunway(active);
    },
    dispose() {
      root.removeFromParent();
      for (const item of resources) item.dispose();
    },
  };
}

/** Chapter 2 artwork in the campaign pose and camera. See docs/specs/desert-chase.md. */
import {
  Box3,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  DoubleSide,
  BufferAttribute,
  Euler,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three/webgpu';
import { droneAirframe } from '@/config/drone-airframes';
import { loadModel } from '../environment/packed-model';
import { createExhaustFlame } from './exhaust-flame';
import type { MissileView } from './missile-view';

// Workshop close-up allowance is separate from physical model scale.
const aircraft = [
  { name: 'FPV', margin: 1.65 },
  { name: 'Shahed', margin: 1.55 },
  { name: 'Reaper', margin: 1.12 },
  { name: 'Kizilelma', margin: 1.45 },
  { name: 'X47B', margin: 1.45 },
  { name: 'Okhotnik', margin: 1.65 },
];
export function droneLength(vehicle: number, portraitAspect = 0): number {
  const { length, span } = droneAirframe(vehicle);
  const margin = (aircraft[vehicle] ?? aircraft[0]!).margin;
  return Math.max(length, span) * margin * Math.max(1, portraitAspect / 0.54);
}

// Blender outlet centre and radii in metres, in the exported -Z nose coordinates.
const outlets: Record<string, readonly [number, number, number, number]> = {
  Kizilelma: [0, 7.25, 0.36, 0.37],
  X47B: [0.25, 5.815, 0.68, 0.18],
  Okhotnik: [0.1, 6.47, 0.51, 0.5],
};

function featheredRing(alpha: number[], blades = 0) {
  const segments = 48;
  const disk = new RingGeometry(0.18, 1, segments, alpha.length - 1);
  const colors = new BufferAttribute(new Float32Array(disk.getAttribute('position').count * 4), 4);
  for (let i = 0; i < colors.count; i++) {
    const radiusIndex = Math.floor(i / (segments + 1));
    const angle = ((i % (segments + 1)) * Math.PI * 2) / segments;
    const streak = 0.65 + 0.35 * Math.cos(blades * angle);
    colors.setXYZW(i, 1, 1, 1, alpha[radiusIndex]! * streak);
  }
  disk.setAttribute('color', colors);
  return disk;
}

function rotorBlur(model: Object3D) {
  const disk = featheredRing([0, 0.7, 1, 0.65, 0.45, 0], 3);
  disk.rotateX(-Math.PI / 2);
  const material = new MeshBasicMaterial({
    color: 0x494543,
    side: DoubleSide,
    transparent: true,
    vertexColors: true,
    depthWrite: false,
  });
  material.forceSinglePass = true;
  for (let i = 0; i < 4; i++) {
    const rotor = model.getObjectByName('Rotor' + i)!;
    const blur = new Mesh(disk, material);
    blur.name = rotor.name + ' blur';
    blur.scale.setScalar(0.0635);
    rotor.add(blur);
  }
  return material;
}

function jetGlow(model: Object3D) {
  const outlet = outlets[model.name];
  if (!outlet) return;
  const [y, z, width, height] = outlet;
  // Feather the heat at both boundaries, leaving the dark engine core exposed.
  const disk = featheredRing([0, 0.08, 0.36, 0.82, 1, 0.78, 0.35, 0.1, 0]);
  const glow = new Mesh(
    disk,
    new MeshBasicMaterial({
      color: 0xf29a62,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  glow.name = model.name + ' glow';
  glow.position.set(0, y, z + 0.01);
  glow.scale.set(width * 0.8, height * 0.8, 1);
  glow.visible = false;
  model.add(glow);
  return glow;
}

function landingGear(model: Object3D) {
  const gear = model.getObjectByName('Gear' + model.name);
  if (!gear) return;
  const hinges = (['Nose', 'Port', 'Starboard'] as const).map((side) => {
    const leg = gear.getObjectByName(side + 'Leg' + model.name);
    const wheel = leg?.getObjectByName(side + 'Wheel' + model.name);
    if (!leg || !wheel) throw Error('Missing ' + side + ' landing gear on ' + model.name);
    const bounds = new Box3().setFromObject(wheel, true);
    const radius = (bounds.max.y - bounds.min.y) / 2;
    // Reaper's narrow-track gear folds outward. The wider jet gear folds inward.
    const sign = (side === 'Port' ? 1 : -1) * (model.name === 'Reaper' ? -1 : 1);
    return { leg, wheel, radius, side, sign };
  });
  return (fold: number, runwayZ: number) => {
    gear.visible = fold < 1;
    const angle = (fold * Math.PI) / 2;
    for (const { leg, wheel, radius, side, sign } of hinges) {
      if (side === 'Nose') leg.rotation.x = -angle;
      else leg.rotation.z = sign * angle;
      // The runway is aligned with world -Z. Ground position fixes wheel phase even on replay seeks.
      wheel.rotation.x = runwayZ / radius;
    }
  };
}
export async function createDroneFleet(): Promise<MissileView> {
  const packs = await Promise.all(
    ['desert-fleet', 'desert-stealth'].map((name) =>
      loadModel(import.meta.env.BASE_URL + 'assets/models/' + name + '.glb'),
    ),
  );
  const object = new Group();
  object.name = 'missile';
  const take = (name: string) => {
    const model = packs[0]!.scene.getObjectByName(name) ?? packs[1]!.scene.getObjectByName(name);
    if (!model) throw new Error('Missing aircraft asset ' + name);
    model.rotation.y = Math.PI;
    model.visible = false;
    object.add(model);
    return model;
  };
  const fleet = aircraft.map(({ name }, index) => {
    const model = take(name);
    const config = droneAirframe(index);
    const gear = landingGear(model);
    const glow = jetGlow(model);
    const railY =
      config.departure === 'rail'
        ? -config.groundHeight -
          new Box3().setFromObject(model.getObjectByName('Shahed_1') ?? model, true).min.y
        : 0;
    return { model, config, gear, glow, railY };
  });
  const projectile = take('Missile');
  // The projectile asset is one metre long. Use the same two-metre store throughout.
  projectile.scale.setScalar(2);
  const mounted = projectile.clone();
  mounted.name = 'Mounted payload';
  mounted.rotation.y = 0;
  mounted.position.set(2.23, -0.54, 0);
  mounted.visible = true;
  const reaper = fleet[2]!;
  reaper.model.add(mounted);
  const hardpoint = mounted.position.clone().applyQuaternion(reaper.model.quaternion);

  const blurMaterial = rotorBlur(fleet[0]!.model);
  const hubs: Object3D[] = [];
  const geometry = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  object.traverse((part) => {
    if (/^(Rotor[0-3]|PropShahed|PropReaper)$/.test(part.name)) hubs.push(part);
    if (part instanceof Mesh) {
      part.castShadow = !part.name.endsWith(' glow') && part.material !== blurMaterial;
      geometry.add(part.geometry);
      for (const material of [part.material].flat()) materials.add(material);
    }
  });
  const debris = new Group();
  const flame = createExhaustFlame();
  const attitude = new Euler(0, 0, 0, 'YXZ');
  object.add(flame.object);
  return {
    object,
    debris,
    update({
      snapshot,
      visible,
      vehicle = 0,
      timeS,
      engineOn,
      throttle,
      preview,
      steering,
      payloadReleased,
      payloadAgeS = 1,
    }) {
      const selected = fleet[vehicle] ?? fleet[0]!;
      const { config, model, gear, glow, railY } = selected;
      const age = preview ? 0 : (snapshot.ageS ?? 0);
      const airborne = config.rollSeconds + config.rotationSeconds;
      const released = selected === reaper && !!payloadReleased && !preview;
      object.visible = visible;
      object.position.copy(snapshot.position);
      object.quaternion.copy(snapshot.orientation);
      for (const item of fleet) item.model.visible = item === selected;
      model.position.set(0, railY && !preview ? railY * (1 - MathUtils.smootherstep(age, 0, 1.6)) : 0, 0);
      if (config.departure === 'pad') {
        // The flight path points upward, while quad thrust comes from banking the disk forward.
        attitude.setFromQuaternion(snapshot.orientation);
        const pitch = MathUtils.clamp(steering?.pitch ?? 0, -1, 1);
        attitude.x = (0.32 - 0.24 * pitch) * MathUtils.smootherstep(age, config.rollSeconds, airborne);
        object.quaternion.setFromEuler(attitude);
      }
      gear?.(MathUtils.smootherstep(age, airborne, airborne + 1.5), preview ? 0 : snapshot.position.z);
      mounted.visible = !released;
      projectile.visible = released;
      if (released) {
        const blend = MathUtils.smootherstep(payloadAgeS, 0, 0.42);
        const departure = MathUtils.clamp(payloadAgeS / 0.75, 0, 1);
        const lift = departure * departure;
        model.visible = departure < 1;
        model.position.set(12 * lift, 23 * lift, -10 * lift);
        projectile.position.copy(hardpoint).multiplyScalar(1 - blend);
      }
      blurMaterial.visible = engineOn && !preview;
      blurMaterial.opacity = 0.18 * MathUtils.smootherstep(age, 0, 0.18);
      const spinning = engineOn || preview || age > 0;
      const clock = spinning ? (preview?.time ?? age) : 0;
      for (const hub of hubs) {
        if (hub.name.startsWith('Rotor'))
          hub.rotation.y = (Number(hub.name.at(-1)) % 2 ? -1 : 1) * clock * 47;
        else hub.rotation.z = clock * 40;
      }
      if (glow) {
        glow.visible = engineOn;
        glow.material.opacity = 0.05 + 0.09 * throttle;
      }
      if (released) flame.object.position.copy(projectile.position).z -= 1;
      else if (glow) flame.object.position.copy(glow.position).applyQuaternion(model.quaternion);
      else {
        flame.object.position.copy(model.position);
        flame.object.position.z -= config.length / 2;
      }
      const boost = config.departure === 'rail' && age < 0.35;
      flame.object.scale.setScalar(released ? 0.35 : 0.45);
      flame.update(throttle, engineOn && (released || boost), timeS);
      object.updateMatrixWorld();
    },
    exhaust(p, d) {
      flame.object.getWorldPosition(p);
      d.set(0, 0, -1).applyQuaternion(object.quaternion);
    },
    setEffectsTier(tier) {
      flame.setTier(tier);
    },
    reset() {
      mounted.visible = true;
      if (projectile.visible) reaper.model.visible = true;
      reaper.model.position.set(0, 0, 0);
      projectile.visible = false;
      for (const { gear } of fleet) gear?.(0, 0);
    },
    dispose() {
      object.removeFromParent();
      debris.removeFromParent();
      flame.dispose();
      for (const g of geometry) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

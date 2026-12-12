/**
 * Launcher views: the Blender GLB model (normal case) and the code-built placeholder (fallback when the GLB
 * fails to load). Spec: docs/specs/missile-view.md
 */
import { BoxGeometry, Group, Mesh, type Object3D } from 'three/webgpu';
import type { Pose } from '@/core';
import { LAUNCHER_VISUALS, VEHICLE_MODELS } from '@/config/missile-visuals';
import { createFlatMaterial } from '@/render/materials';
import { computeLauncherPlacement, socketPositionInModel } from './vehicle-placement';

export interface LauncherView {
  readonly object: Group;
  dispose(): void;
}

/**
 * Launcher from the loaded GLB template, turned to the launch heading and moved so `socket_rail` sits on the
 * launch pose (the missile rests on the rail). Template resources are shared, so dispose() frees nothing.
 */
export function createGlbLauncherView(template: Object3D, launchPose: Pose): LauncherView {
  const object = new Group();
  object.name = 'launcher';
  const model = template.clone(true);
  model.position.set(0, 0, 0);
  model.quaternion.identity();
  model.traverse((o) => {
    if (o instanceof Mesh) o.castShadow = o.receiveShadow = true;
  });
  object.add(model);
  const socket = socketPositionInModel(template, VEHICLE_MODELS.launcher.railSocket);
  const { position, quaternion } = computeLauncherPlacement(socket, launchPose);
  object.position.copy(position);
  object.quaternion.copy(quaternion);
  return { object, dispose: () => undefined };
}

/** Code-built truck-bed launcher, used only when the GLB cannot be loaded. */
export function createPlaceholderLauncherView(launchPose: Pose, groundY: number, v = LAUNCHER_VISUALS): LauncherView {
  const object = new Group();
  object.name = 'launcher';
  const bodyMat = createFlatMaterial('militaryGreen', { flatShading: true });
  const railMat = createFlatMaterial('metalGrey', { metalness: 0.4 });

  const baseGeo = new BoxGeometry(v.baseSizeM.x, v.baseSizeM.y, v.baseSizeM.z);
  const base = new Mesh(baseGeo, bodyMat);
  base.position.set(launchPose.position.x, groundY + v.baseSizeM.y / 2, launchPose.position.z);
  base.castShadow = base.receiveShadow = true;

  const railGeo = new BoxGeometry(v.railWidthM, v.railWidthM, v.railLengthM);
  const rail = new Mesh(railGeo, railMat);
  rail.quaternion.copy(launchPose.orientation);
  rail.position.copy(launchPose.position);
  rail.translateY(-0.3); // sit just under the missile body
  rail.castShadow = true;

  object.add(base, rail);
  return {
    object,
    dispose() {
      baseGeo.dispose();
      railGeo.dispose();
      bodyMat.dispose();
      railMat.dispose();
    },
  };
}

/** Shared fixtures for missile tests (not shipped in the barrel). */
import { Quaternion, Vector3 } from 'three';
import type { ControlState, Pose } from '@/core/contracts';
import type { WorldQuery } from '@/sim/world/types';

export const DT = 1 / 60;

export function flatWorld(groundY = 0, seaLevel = -1000, halfExtent = 100_000): WorldQuery {
  return { groundHeightAt: () => groundY, seaLevel, halfExtent };
}

export function worldFrom(ground: (x: number, z: number) => number, seaLevel: number, halfExtent = 100_000): WorldQuery {
  return { groundHeightAt: ground, seaLevel, halfExtent };
}

export function controls(overrides: Partial<ControlState> = {}): ControlState {
  return { pitch: 0, yaw: 0, roll: 0, throttle: 1, launch: false, boost: false, ...overrides };
}

/** Pose at `position` facing `forward` (level up-vector where possible). */
export function poseFacing(position: Vector3, forward: Vector3): Pose {
  const orientation = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), forward.clone().normalize());
  return { position: position.clone(), orientation };
}

export const levelPose = (x: number, y: number, z: number): Pose => poseFacing(new Vector3(x, y, z), new Vector3(0, 0, 1));

export const forwardOf = (q: Quaternion): Vector3 => new Vector3(0, 0, 1).applyQuaternion(q);

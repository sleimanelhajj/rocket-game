/**
 * Headless run session: owns the missile sim for one launch, turns phase changes into events.
 * Spec: docs/specs/game-composition.md §3
 */
import { Euler, Quaternion, Vector3 } from 'three';
import type { ControlState, Pose } from '@/core';
import { DEG2RAD } from '@/core';
import type { MissileParams } from '@/config/missiles';
import type { LauncherConfig } from '@/config/launcher';
import type { WorldQuery } from '@/sim/world/types';
import { createMissileState, getMissileHud, stepMissile, type CrashInfo, type MissileHud, type MissileState } from '@/sim';

export type SessionEvent = { type: 'launched' } | { type: 'boosterSeparated' } | { type: 'crashed'; crash: CrashInfo };

export interface LaunchPad {
  readonly x: number;
  readonly z: number;
  readonly heightM: number;
}

export interface FlightSessionOptions {
  readonly world: WorldQuery;
  readonly pad: LaunchPad;
  readonly params: MissileParams;
  readonly launcher: LauncherConfig;
}

export interface FlightSession {
  readonly missile: MissileState;
  readonly launcherPose: Pose;
  /** Advance one fixed sim tick; returns events raised this tick. */
  step(controls: ControlState, dt: number): SessionEvent[];
  reset(): void;
  hud(): MissileHud;
}

export function computeLauncherPose(pad: LaunchPad, launcher: LauncherConfig): Pose {
  const orientation = new Quaternion().setFromEuler(
    new Euler(-launcher.elevationDeg * DEG2RAD, launcher.headingDeg * DEG2RAD, 0, 'YXZ'),
  );
  return { position: new Vector3(pad.x, pad.heightM + launcher.railHeightM, pad.z), orientation };
}

export function createFlightSession(opts: FlightSessionOptions): FlightSession {
  const launcherPose = computeLauncherPose(opts.pad, opts.launcher);
  let missile = createMissileState(opts.params, launcherPose);
  const NO_EVENTS: SessionEvent[] = [];

  return {
    get missile() {
      return missile;
    },
    launcherPose,
    step(controls, dt) {
      const before = missile.phase;
      if (before === 'crashed') return NO_EVENTS.slice();
      stepMissile(missile, controls, opts.params, opts.world, dt);
      const events: SessionEvent[] = [];
      if (before === 'onLauncher' && missile.phase !== 'onLauncher') events.push({ type: 'launched' });
      if (before === 'boost' && missile.phase === 'flight') events.push({ type: 'boosterSeparated' });
      if (missile.phase === 'crashed' && missile.crash) events.push({ type: 'crashed', crash: missile.crash });
      return events;
    },
    reset() {
      missile = createMissileState(opts.params, launcherPose);
    },
    hud() {
      return getMissileHud(missile, opts.params, opts.world);
    },
  };
}

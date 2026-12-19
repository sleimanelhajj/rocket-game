/** Presentation-only reconstruction of one recorded impact. Spec: replay-impact.md. */
import { Vector3 } from 'three';
import { impactStyle } from '@/config/effects';
import type { RocketEffects } from '@/render/effects/rocket-effects';
import type { ArcRun } from '@/sim/arc-run';

type Contact = Pick<
  ArcRun,
  'position' | 'velocity' | 'hit' | 'directHit' | 'cause' | 'levels' | 'nuclear' | 'ageS' | 'wonFinale'
>;

export function directImpact(run: Contact) {
  return run.cause === 'ground' && run.directHit && !run.wonFinale ? run.hit : null;
}

interface District {
  impact(position: Vector3, reach: number, seconds: number): void;
  reset(): void;
}

export function aftermathDuration(cause: Contact['cause']): number {
  return cause === 'outOfBounds' ? 0 : cause === 'ground' ? 6 : 3;
}

export function createReplayImpact(fx: RocketEffects, districts: readonly District[]) {
  let previous: number | null = null;
  let propBurst = false;
  const off = {
    engineOn: false,
    throttle: 0,
    nozzle: new Vector3(),
    exhaustDir: new Vector3(0, -1, 0),
    velocity: new Vector3(),
  };

  function reset() {
    previous = null;
    propBurst = false;
    fx.reset();
    for (const district of districts) district.reset();
  }

  function ignite(run: Contact, seed?: number) {
    const target = directImpact(run);
    if (run.cause === 'ground') {
      const reach = impactStyle(run.levels, run.nuclear).reach;
      for (const district of districts) district.impact(run.position, reach, run.ageS);
    }
    fx.crashed(
      run.cause === 'shield' || run.cause === 'defence' ? 'intercept' : run.cause,
      run.position,
      run.wonFinale ? null : run.hit,
      run.levels,
      run.nuclear,
      { velocity: run.velocity, seed, directHQ: target?.briefing === 'CityHQ' ? target.id : undefined },
    );
    return fx.impactSeed;
  }

  return {
    reset,
    get propBurst() {
      return propBurst;
    },
    live: (run: Contact) => ignite(run),
    update(
      age: number | null,
      run: Contact,
      seed: number,
      eye: Vector3,
      drawSites: (seconds: number, struck: boolean) => void,
    ) {
      if (previous !== null && (age === null || age < previous)) reset();
      // Restore the intact instances before finding the pieces to fracture, including on direct seeks.
      if (previous === null) drawSites(0, false);
      if (age === null) return false;
      const first = previous === null;
      if (first) ignite(run, seed);
      const dt = age - (previous ?? 0);
      previous = age;
      propBurst = fx.update(off, dt, eye);
      drawSites(dt, true);
      return first;
    },
  };
}

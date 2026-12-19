/** Sandbox scenery has the lifetime of one layout. See docs/specs/sandbox-site.md. */
import type { Scene } from 'three/webgpu';
import type { SandboxPiece } from '@/config/sandbox-layout';
import type { CourseTarget } from '@/config/target-course';
import type { WorldQuery } from '@/sim/world/types';
import type { DamageMap } from '@/sim/world/building-damage';
import { sandboxSite } from '@/sim/world/sandbox-site';
import { createCityView } from './city-view';
import { createCourseView } from './course-view';
import type { FocusPoint } from './types';

export function createSandboxView(scene: Scene, world: WorldQuery) {
  let current: readonly SandboxPiece[] | undefined;
  let city: ReturnType<typeof createCityView> | undefined;
  let course: ReturnType<typeof createCourseView> | undefined;
  let disposed = false;

  function release() {
    city?.dispose();
    course?.dispose();
    city = undefined;
    course = undefined;
    current = undefined;
  }

  return {
    update(
      active: boolean,
      focus: FocusPoint,
      seconds: number,
      hit: CourseTarget | null,
      completedIds: readonly number[],
      fxDt: number,
      damageRadius: number,
      power: number,
      damage: DamageMap | undefined,
      layout: readonly SandboxPiece[],
    ) {
      if (disposed) return;
      if (!active || !layout.length) {
        if (current) release();
        return;
      }
      if (current !== layout) {
        release();
        current = layout;
        const { cities, targets } = sandboxSite(layout, world);
        if (cities.length) city = createCityView(scene, cities);
        if (targets.length) course = createCourseView(scene, targets);
      }
      city?.update(true, focus, seconds, fxDt, completedIds, damage);
      course?.update(true, focus, seconds, hit, completedIds, fxDt, damageRadius, power, damage);
    },
    impact(at: FocusPoint, reach: number, time: number) {
      city?.impact(at, reach, time);
    },
    reset() {
      city?.reset();
    },
    dispose() {
      disposed = true;
      release();
    },
  };
}

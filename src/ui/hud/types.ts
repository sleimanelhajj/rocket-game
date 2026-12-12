/** Read-only HUD data the HUD renders. Implemented by game/stores hudStore. Spec: docs/specs/hud.md */
import type { ReadonlySignal } from '@preact/signals';

export interface HudView {
  readonly speedMps: ReadonlySignal<number>;
  readonly altitudeM: ReadonlySignal<number>;
  /** 0..1 */
  readonly fuelFraction: ReadonlySignal<number>;
  /** 0..1 */
  readonly throttle: ReadonlySignal<number>;
  readonly gLoad: ReadonlySignal<number>;
  /** Flight phase id, e.g. 'prelaunch' | 'launch' | 'boost' | 'cruise' | 'coast' | 'crashed'. */
  readonly phase: ReadonlySignal<string>;
  readonly fps: ReadonlySignal<number>;
}

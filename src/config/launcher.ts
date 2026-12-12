/** Launcher placement & rail. Spec: docs/specs/game-composition.md §3 */
export interface LauncherConfig {
  /** Rail elevation above horizon. 45° = ground-launched Tomahawk; the heavy missile needs it to clear the hills while the booster burns. */
  readonly elevationDeg: number;
  /** Heading: 0 = world +Z, positive = towards +X. */
  readonly headingDeg: number;
  /**
   * Missile centre height above the pad surface while on the rail. The launcher GLB is modelled for
   * 45° / 3.6 m (socket_rail, missile-view.md §3): re-export it if either value changes.
   */
  readonly railHeightM: number;
}

export const LAUNCHER_CONFIG: LauncherConfig = Object.freeze({
  elevationDeg: 45,
  headingDeg: 180,
  railHeightM: 3.6,
});

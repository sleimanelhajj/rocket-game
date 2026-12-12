/**
 * Device-level input contracts. Spec: docs/specs/controls.md §2.1
 */

/** What one device contributes for one sample. Axes already dead-zoned/curved, in [-1, 1]. */
export interface DeviceFrame {
  readonly pitch: number;
  readonly yaw: number;
  readonly roll: number;
  /** -1 (throttle down) .. +1 (throttle up); integrated over dt by the manager. */
  readonly throttleRate: number;
  /** Optional event-driven throttle edges, including quick taps between simulation samples. */
  readonly throttleStep?: number;
  /** Absolute throttle request 0..1 (touch slider held), or null. Beats throttleRate. */
  readonly throttleSet: number | null;
  /** Rising edge already consumed: true at most once per physical press. */
  readonly launch: boolean;
  readonly boost: boolean;
}

/** A device adapter. DOM-backed adapters also release their listeners in dispose(). */
export interface InputSource {
  readonly id: string;
  /** Sample the device. Consumes latched edges (launch). */
  read(dtS: number): DeviceFrame;
  dispose?(): void;
}

export const emptyFrame = (): DeviceFrame => ({
  pitch: 0,
  yaw: 0,
  roll: 0,
  throttleRate: 0,
  throttleSet: null,
  launch: false,
  boost: false,
});

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

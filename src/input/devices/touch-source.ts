import { CONTROLS_CONFIG, type ControlsConfig } from '@/config/controls';
import { PressLatch } from '../mapping/edge';
import { hitTestTouchZone, stickFromDrag, throttleFromSlider, type TouchZone } from '../mapping/touch-mapping';
import type { DeviceFrame, InputSource } from '../types';

export interface ViewportRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface TouchSourceOptions {
  /** Disable the legacy launch hit area when the UI provides a native button. */
  readonly launchEnabled?: boolean;
  readonly config?: ControlsConfig['touch'];
  /** Rect the normalized zones refer to. Defaults to the target's bounding rect, else the window. */
  readonly getViewport?: () => ViewportRect;
  /** Pointer types handled. Default touch + pen; add 'mouse' to test touch controls on desktop. */
  readonly pointerTypes?: readonly string[];
}

/** What the UI needs to draw the on-screen controls (client px). */
export interface TouchVisualState {
  readonly stick: { originX: number; originY: number; knobX: number; knobY: number } | null;
  readonly throttleActive: boolean;
  readonly launchPressed: boolean;
}

interface PointerLike {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly pointerType?: string;
  preventDefault(): void;
}

interface TrackedPointer {
  readonly zone: TouchZone;
  readonly originX: number;
  readonly originY: number;
  x: number;
  y: number;
}

const POINTER_EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'] as const;

/** Custom multi-touch controls: floating stick, absolute throttle slider, launch button. */
export class TouchSource implements InputSource {
  readonly id = 'touch';
  private readonly config: ControlsConfig['touch'];
  private readonly getViewport: () => ViewportRect;
  private readonly pointerTypes: readonly string[];
  private readonly launchEnabled: boolean;
  private readonly pointers = new Map<number, TrackedPointer>();
  private readonly launchLatch = new PressLatch();

  constructor(
    private readonly target: EventTarget,
    opts: TouchSourceOptions = {},
  ) {
    this.config = opts.config ?? CONTROLS_CONFIG.touch;
    this.getViewport = opts.getViewport ?? (() => defaultViewport(target));
    this.pointerTypes = opts.pointerTypes ?? ['touch', 'pen'];
    this.launchEnabled = opts.launchEnabled ?? true;
    POINTER_EVENTS.forEach((t) => target.addEventListener(t, this.onPointer));
  }

  read(): DeviceFrame {
    let pitch = 0;
    let yaw = 0;
    let throttleSet: number | null = null;
    for (const p of this.pointers.values()) {
      if (p.zone === 'stick') ({ pitch, yaw } = stickFromDrag(p.x - p.originX, p.y - p.originY, this.config));
      if (p.zone === 'throttle') throttleSet = throttleFromSlider(this.normY(p.y), this.config.zones.throttle);
    }
    return { pitch, yaw, roll: 0, throttleRate: 0, throttleSet, launch: this.launchLatch.consume(), boost: false };
  }

  getVisual(): TouchVisualState {
    const all = [...this.pointers.values()];
    const s = all.find((p) => p.zone === 'stick');
    return {
      stick: s ? { originX: s.originX, originY: s.originY, knobX: s.x, knobY: s.y } : null,
      throttleActive: all.some((p) => p.zone === 'throttle'),
      launchPressed: all.some((p) => p.zone === 'launch'),
    };
  }

  dispose(): void {
    POINTER_EVENTS.forEach((t) => this.target.removeEventListener(t, this.onPointer));
    this.pointers.clear();
    this.launchLatch.reset();
  }

  private normY(clientY: number): number {
    const v = this.getViewport();
    return (clientY - v.top) / v.height;
  }

  private readonly onPointer = (e: Event): void => {
    const p = e as unknown as PointerLike;
    if (p.pointerType !== undefined && !this.pointerTypes.includes(p.pointerType)) return;
    if (e.type === 'pointerdown') this.down(p);
    else if (e.type === 'pointermove') this.move(p);
    else this.up(p);
  };

  private down(p: PointerLike): void {
    const v = this.getViewport();
    const zone = hitTestTouchZone((p.clientX - v.left) / v.width, (p.clientY - v.top) / v.height, this.config.zones);
    if (!zone || (zone === 'launch' && !this.launchEnabled)) return;
    p.preventDefault();
    // One stick at a time: a second finger in the stick zone is ignored.
    if (zone === 'stick' && [...this.pointers.values()].some((t) => t.zone === 'stick')) return;
    this.pointers.set(p.pointerId, { zone, originX: p.clientX, originY: p.clientY, x: p.clientX, y: p.clientY });
    if (zone === 'launch') this.launchLatch.press();
  }

  private move(p: PointerLike): void {
    const t = this.pointers.get(p.pointerId);
    if (!t) return;
    t.x = p.clientX;
    t.y = p.clientY;
  }

  private up(p: PointerLike): void {
    const t = this.pointers.get(p.pointerId);
    if (!t) return;
    this.pointers.delete(p.pointerId);
    if (t.zone === 'launch' && ![...this.pointers.values()].some((o) => o.zone === 'launch')) this.launchLatch.release();
  }
}

const defaultViewport = (target: EventTarget): ViewportRect => {
  const el = target as Partial<Pick<Element, 'getBoundingClientRect'>>;
  if (typeof el.getBoundingClientRect === 'function') return el.getBoundingClientRect();
  const w = typeof window !== 'undefined' ? window : undefined;
  return { left: 0, top: 0, width: w?.innerWidth ?? 1, height: w?.innerHeight ?? 1 };
};

import { CONTROLS_CONFIG, type ControlsConfig } from '@/config/controls';
import { stickFromDrag } from '../mapping/touch-mapping';
import { emptyFrame, type DeviceFrame, type InputSource } from '../types';
export interface ViewportRect {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface TouchSourceOptions {
  readonly config?: ControlsConfig['touch'];
  readonly getViewport?: () => ViewportRect;
  readonly pointerTypes?: readonly string[];
  readonly onPad?: () => boolean;
}
const events = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const;

/** One drag on the flight canvas. HUD elements are outside this event path. */
export class TouchSource implements InputSource {
  readonly id = 'touch';
  private drag?: { id: number; x: number; y: number; scale: number };
  private axes = { pitch: 0, yaw: 0 };
  private readonly config: ControlsConfig['touch'];
  constructor(
    private readonly target: EventTarget,
    private readonly opts: TouchSourceOptions = {},
  ) {
    this.config = opts.config ?? CONTROLS_CONFIG.touch;
    for (const event of events) target.addEventListener(event, this.pointer);
  }
  private readonly pointer = (event: Event) => {
    const p = event as PointerEvent;
    if (event.type === 'pointerdown') {
      if (
        this.drag ||
        event.target !== this.target ||
        this.opts.onPad?.() ||
        !(this.opts.pointerTypes ?? ['touch', 'pen']).includes(p.pointerType)
      )
        return;
      const el = this.target as Partial<Element>;
      const rect = this.opts.getViewport?.() ?? el.getBoundingClientRect?.();
      const max = this.config.stickRadiusPx;
      const radius = rect ? Math.min(max, Math.max(36, Math.min(rect.width, rect.height) / 8)) : max;
      p.preventDefault();
      this.drag = { id: p.pointerId, x: p.clientX, y: p.clientY, scale: max / radius };
      try {
        el.setPointerCapture?.(p.pointerId);
      } catch {
        /* Contact already ended. */
      }
      return;
    }
    const drag = this.drag;
    if (!drag || p.pointerId !== drag.id) return;
    if (event.type === 'pointermove') {
      this.axes = stickFromDrag(
        (p.clientX - drag.x) * drag.scale,
        (p.clientY - drag.y) * drag.scale,
        this.config,
      );
    } else this.reset();
  };
  private reset() {
    delete this.drag;
    this.axes = { pitch: 0, yaw: 0 };
  }
  read(): DeviceFrame {
    return { ...emptyFrame(), ...this.axes };
  }
  dispose() {
    for (const event of events) this.target.removeEventListener(event, this.pointer);
    this.reset();
  }
}

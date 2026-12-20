/** Canvas-only virtual stick. HUD actions never feed steering or thrust. */
import { emptyFrame, type DeviceFrame, type InputSource } from '../types';
import { mouseAim, stepMouseStick } from '../mapping/mouse-mapping';

export interface MouseSourceOptions {
  readonly onPad: () => boolean;
  readonly sensitivity: number;
  readonly steer?: boolean;
  readonly wheelRoll: boolean;
}
const events = ['pointermove', 'pointercancel', 'pointerleave', 'lostpointercapture'] as const;
export class MouseSource implements InputSource {
  readonly id = 'mouse';
  private aim = { x: 0, y: 0 };
  private stick = { x: 0, y: 0 };
  private rollSeconds = 0;
  private padRelease?: { x: number; y: number };
  get steering() {
    return Math.max(Math.abs(this.stick.x), Math.abs(this.stick.y)) >= 0.0001;
  }
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: MouseSourceOptions,
  ) {
    for (const event of events) canvas.addEventListener(event, this.pointer);
    canvas.addEventListener('contextmenu', this.blockMenu);
    if (options.wheelRoll) canvas.addEventListener('wheel', this.wheel, { passive: false });
    window.addEventListener('blur', this.reset);
    window.addEventListener('pointerup', this.rememberRelease, true);
  }
  // Launch is a HUD click. Its release happens outside the canvas, before the launch tick.
  private readonly rememberRelease = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button === 0 && this.options.onPad())
      this.padRelease = { x: e.clientX, y: e.clientY };
  };
  private readonly blockMenu = (event: Event) => event.preventDefault();
  private readonly wheel = (event: WheelEvent) => {
    if (this.options.onPad() || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const mode = event.deltaMode;
    const dy = event.deltaY;
    if (!dy || !Number.isFinite(dy)) return;
    event.preventDefault();
    // Three lines or 100 CSS pixels approximate one detent. Accumulate fine trackpad travel.
    const ticks = -dy / (mode === 1 ? 3 : mode === 2 ? 1 : 100);
    if (ticks * this.rollSeconds < 0) this.rollSeconds = 0;
    this.rollSeconds = Math.max(-0.35, Math.min(0.35, this.rollSeconds + ticks * 0.16));
  };
  private readonly reset = () => {
    this.aim = { x: 0, y: 0 };
    this.stick = { x: 0, y: 0 };
    this.rollSeconds = 0;
  };
  private readonly pointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (e.type !== 'pointermove') {
      this.reset();
      return;
    }
    if (this.options.steer === false || this.options.onPad()) return;
    if (this.padRelease) {
      if (Math.hypot(e.clientX - this.padRelease.x, e.clientY - this.padRelease.y) <= 4) return;
      this.padRelease = undefined;
    }
    this.aim = mouseAim(e.clientX, e.clientY, this.canvas.getBoundingClientRect(), this.options.sensitivity);
  };
  read(dt: number): DeviceFrame {
    if (this.options.onPad()) {
      this.aim = { x: 0, y: 0 };
      this.rollSeconds = 0;
    }
    const roll = dt > 0 ? Math.max(-1, Math.min(1, this.rollSeconds / dt)) : 0;
    this.rollSeconds -= roll * dt;
    this.stick = stepMouseStick(this.stick, this.aim, dt);
    const { x, y } = this.stick;
    return {
      ...emptyFrame(),
      pitch: Math.abs(y) < 0.0001 ? 0 : y,
      yaw: Math.abs(x) < 0.0001 ? 0 : x,
      roll,
    };
  }
  dispose() {
    for (const event of events) this.canvas.removeEventListener(event, this.pointer);
    this.canvas.removeEventListener('contextmenu', this.blockMenu);
    this.canvas.removeEventListener('wheel', this.wheel);
    window.removeEventListener('blur', this.reset);
    window.removeEventListener('pointerup', this.rememberRelease, true);
  }
}

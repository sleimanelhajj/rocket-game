/** Canvas-only virtual stick. HUD actions never feed steering or thrust. */
import { CONTROLS_CONFIG } from '@/config/controls';
import { emptyFrame, type DeviceFrame, type InputSource } from '../types';
import { mouseAim, stepMouseStick } from '../mapping/mouse-mapping';

export interface MouseSourceOptions {
  readonly onPad: () => boolean;
  readonly sensitivity: number;
  readonly steer?: boolean;
  readonly repeat: boolean;
  readonly wheelRoll: boolean;
}
const REPEAT_S = CONTROLS_CONFIG.throttleStep / CONTROLS_CONFIG.throttleRatePerS;
const events = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'pointerleave',
  'lostpointercapture',
] as const;
export class MouseSource implements InputSource {
  readonly id = 'mouse';
  private aim = { x: 0, y: 0 };
  private stick = { x: 0, y: 0 };
  private held = 0;
  private elapsed = 0;
  private steps = 0;
  private rollSeconds = 0;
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
  }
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
    this.elapsed = this.held = this.steps = 0;
    this.rollSeconds = 0;
  };
  private readonly pointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (e.type === 'pointerup') {
      this.held = 0;
      return;
    }
    if (e.type === 'pointerdown') {
      if (e.button !== 0 && e.button !== 2) return;
      e.preventDefault();
      this.held = e.button === 0 ? 1 : -1;
      this.elapsed = 0;
      this.steps += this.held;
      return;
    }
    if (e.type !== 'pointermove') {
      this.reset();
      return;
    }
    // A chorded button change comes through as pointermove, without a new press.
    if (e.button !== -1 && this.held && e.buttons !== (this.held === 1 ? 1 : 2)) this.held = 0;
    if (this.options.steer === false || this.options.onPad()) return;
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
    if (this.held && this.options.repeat) {
      this.elapsed += dt;
      const repeats = Math.floor((this.elapsed + 1e-10) / REPEAT_S);
      this.steps += repeats * this.held;
      this.elapsed -= repeats * REPEAT_S;
    }
    const throttleStep = this.steps;
    this.steps = 0;
    const { x, y } = this.stick;
    return {
      ...emptyFrame(),
      pitch: Math.abs(y) < 0.0001 ? 0 : y,
      yaw: Math.abs(x) < 0.0001 ? 0 : x,
      roll,
      throttleStep,
    };
  }
  dispose() {
    for (const event of events) this.canvas.removeEventListener(event, this.pointer);
    this.canvas.removeEventListener('contextmenu', this.blockMenu);
    this.canvas.removeEventListener('wheel', this.wheel);
    window.removeEventListener('blur', this.reset);
  }
}

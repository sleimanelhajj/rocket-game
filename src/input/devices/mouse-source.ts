import { CONTROLS_CONFIG, type ControlsConfig } from '@/config/controls';
import { stepMouseStick } from '../mapping/mouse-mapping';
import { emptyFrame, type DeviceFrame, type InputSource, type Vec2 } from '../types';

export interface MouseSourceOptions {
  readonly config?: ControlsConfig['mouse'];
  /** True while pointer lock is held. Defaults to `document.pointerLockElement !== null`. */
  readonly isLocked?: () => boolean;
}

interface MoveLike {
  readonly movementX: number;
  readonly movementY: number;
}

/**
 * Optional pointer-lock steering (off by default). Relative mouse motion drives a virtual stick that recentres.
 * Requesting pointer lock (on a user gesture) is the caller's job: `canvas.requestPointerLock()`.
 */
export class MouseSource implements InputSource {
  readonly id = 'mouse';
  private readonly config: ControlsConfig['mouse'];
  private readonly isLocked: () => boolean;
  private stick: Vec2 = { x: 0, y: 0 };
  private dx = 0;
  private dy = 0;

  constructor(
    private readonly target: EventTarget,
    opts: MouseSourceOptions = {},
  ) {
    this.config = opts.config ?? CONTROLS_CONFIG.mouse;
    this.isLocked = opts.isLocked ?? (() => typeof document !== 'undefined' && document.pointerLockElement !== null);
    target.addEventListener('mousemove', this.onMove);
  }

  read(dtS: number): DeviceFrame {
    if (!this.config.enabled || !this.isLocked()) {
      this.stick = { x: 0, y: 0 };
      this.dx = this.dy = 0;
      return emptyFrame();
    }
    this.stick = stepMouseStick(this.stick, this.dx, this.dy, dtS, this.config);
    this.dx = this.dy = 0;
    return { ...emptyFrame(), pitch: this.stick.y, yaw: this.stick.x };
  }

  dispose(): void {
    this.target.removeEventListener('mousemove', this.onMove);
  }

  private readonly onMove = (e: Event): void => {
    const m = e as unknown as MoveLike;
    this.dx += m.movementX;
    this.dy += m.movementY;
  };
}

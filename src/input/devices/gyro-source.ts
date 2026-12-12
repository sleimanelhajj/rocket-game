import { CONTROLS_CONFIG, type ControlsConfig } from '@/config/controls';
import { mapGyro, type GyroNeutral } from '../mapping/gyro-mapping';
import { emptyFrame, type DeviceFrame, type InputSource } from '../types';

interface OrientationLike {
  readonly beta: number | null;
  readonly gamma: number | null;
}

/** Optional tilt steering (off by default). Pass `window` as target. */
export class GyroSource implements InputSource {
  readonly id = 'gyro';
  private readonly config: ControlsConfig['gyro'];
  private latest: GyroNeutral | null = null;
  private neutral: GyroNeutral | null = null;

  constructor(
    private readonly target: EventTarget,
    config: ControlsConfig['gyro'] = CONTROLS_CONFIG.gyro,
  ) {
    this.config = config;
    target.addEventListener('deviceorientation', this.onOrientation);
  }

  /** iOS 13+ requires permission from a user gesture. Resolves true when allowed or not needed. */
  static async requestPermission(): Promise<boolean> {
    const ctor = (globalThis as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } })
      .DeviceOrientationEvent;
    if (!ctor?.requestPermission) return true;
    return (await ctor.requestPermission()) === 'granted';
  }

  /** Use the current orientation as neutral. Also happens automatically on the first reading. */
  calibrate(): void {
    this.neutral = this.latest;
  }

  read(): DeviceFrame {
    if (!this.config.enabled || !this.latest) return emptyFrame();
    this.neutral ??= this.latest;
    const g = mapGyro(this.latest.beta, this.latest.gamma, this.neutral, this.config);
    return { ...emptyFrame(), pitch: g.pitch, yaw: g.yaw };
  }

  dispose(): void {
    this.target.removeEventListener('deviceorientation', this.onOrientation);
  }

  private readonly onOrientation = (e: Event): void => {
    const o = e as unknown as OrientationLike;
    if (o.beta === null || o.gamma === null) return;
    this.latest = { beta: o.beta, gamma: o.gamma };
  };
}

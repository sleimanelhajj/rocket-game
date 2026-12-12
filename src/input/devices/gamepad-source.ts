import { CONTROLS_CONFIG, type ControlsConfig } from '@/config/controls';
import { EdgeDetector } from '../mapping/edge';
import { gamepadLaunchHeld, mapGamepad, type GamepadLike } from '../mapping/gamepad-mapping';
import { emptyFrame, type DeviceFrame, type InputSource } from '../types';

export interface GamepadSourceOptions {
  /** Defaults to navigator.getGamepads(). Injected for tests. */
  readonly getGamepads?: () => readonly (GamepadLike | null)[];
  readonly config?: ControlsConfig['gamepad'];
}

const defaultProvider = (): readonly (GamepadLike | null)[] =>
  typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];

/** Polled Gamepad API adapter (first connected pad, standard mapping). */
export class GamepadSource implements InputSource {
  readonly id = 'gamepad';
  private readonly launchEdge = new EdgeDetector();
  private readonly upEdge = new EdgeDetector();
  private readonly downEdge = new EdgeDetector();
  private readonly getGamepads: () => readonly (GamepadLike | null)[];
  private readonly config: ControlsConfig['gamepad'];

  constructor(opts: GamepadSourceOptions = {}) {
    this.getGamepads = opts.getGamepads ?? defaultProvider;
    this.config = opts.config ?? CONTROLS_CONFIG.gamepad;
  }

  read(): DeviceFrame {
    const pad = this.getGamepads().find((p): p is GamepadLike => p !== null);
    const { buttons, triggerDeadZone } = this.config;
    const up = this.upEdge.update((pad?.buttons[buttons.throttleUp]?.value ?? 0) > triggerDeadZone);
    const down = this.downEdge.update((pad?.buttons[buttons.throttleDown]?.value ?? 0) > triggerDeadZone);
    if (!pad) {
      this.launchEdge.update(false);
      return emptyFrame();
    }
    return {
      ...mapGamepad(pad, this.config),
      launch: this.launchEdge.update(gamepadLaunchHeld(pad, this.config)),
      throttleStep: Number(up) - Number(down),
    };
  }

  dispose(): void {
    // Polled: nothing to detach.
  }
}

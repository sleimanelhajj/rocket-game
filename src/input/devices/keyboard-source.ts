import { CONTROLS_CONFIG, type KeyBindings } from '@/config/controls';
import { PressLatch } from '../mapping/edge';
import { boundCodes, mapKeyboard } from '../mapping/keyboard-mapping';
import type { DeviceFrame, InputSource } from '../types';

interface KeyLike {
  readonly code: string;
  readonly repeat?: boolean;
  preventDefault(): void;
}

/** Keyboard adapter. Pass `window` (or any EventTarget receiving keydown/keyup/blur). */
export class KeyboardSource implements InputSource {
  readonly id = 'keyboard';
  private readonly pressed = new Set<string>();
  private readonly launchLatch = new PressLatch();
  private readonly bound: ReadonlySet<string>;

  constructor(
    private readonly target: EventTarget,
    private readonly bindings: KeyBindings = CONTROLS_CONFIG.keyboard,
  ) {
    this.bound = boundCodes(bindings);
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
  }

  read(): DeviceFrame {
    return { ...mapKeyboard(this.pressed, this.bindings), launch: this.launchLatch.consume() };
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.onBlur();
  }

  private readonly onKeyDown = (e: Event): void => {
    const k = e as unknown as KeyLike;
    if (!this.bound.has(k.code)) return;
    k.preventDefault();
    this.pressed.add(k.code);
    if (!k.repeat && this.bindings.launch.includes(k.code)) this.launchLatch.press();
  };

  private readonly onKeyUp = (e: Event): void => {
    const k = e as unknown as KeyLike;
    this.pressed.delete(k.code);
    if (this.bindings.launch.includes(k.code)) this.launchLatch.release();
  };

  private readonly onBlur = (): void => {
    this.pressed.clear();
    this.launchLatch.release();
  };
}

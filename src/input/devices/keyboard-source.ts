import { CONTROLS_CONFIG, type KeyBindings } from '@/config/controls';
import { PressLatch } from '../mapping/edge';
import { boundCodes, mapKeyboard } from '../mapping/keyboard-mapping';
import type { DeviceFrame, InputSource } from '../types';

interface KeyLike {
  readonly code: string;
  readonly repeat?: boolean;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
  preventDefault(): void;
}

/** Keyboard adapter. Pass `window` (or any EventTarget receiving keydown/keyup/blur). */
export class KeyboardSource implements InputSource {
  readonly id = 'keyboard';
  private readonly pressed = new Set<string>();
  private readonly launchLatch = new PressLatch();
  private throttleStep = 0;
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
    const throttleStep = this.throttleStep;
    this.throttleStep = 0;
    return { ...mapKeyboard(this.pressed, this.bindings), launch: this.launchLatch.consume(), throttleStep };
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.onBlur();
  }

  private readonly onKeyDown = (e: Event): void => {
    const k = e as unknown as KeyLike;
    if (k.ctrlKey || k.altKey || k.metaKey || e.defaultPrevented || !this.bound.has(k.code)) return;
    k.preventDefault();
    if (k.repeat || this.pressed.has(k.code)) return;
    this.pressed.add(k.code);
    if (this.bindings.launch.includes(k.code)) this.launchLatch.press();
    if (this.bindings.throttleUp.includes(k.code)) this.throttleStep++;
    if (this.bindings.throttleDown.includes(k.code)) this.throttleStep--;
  };

  private readonly onKeyUp = (e: Event): void => {
    const k = e as unknown as KeyLike;
    this.pressed.delete(k.code);
    if (this.bindings.launch.includes(k.code)) this.launchLatch.release();
  };

  private readonly onBlur = (): void => {
    this.pressed.clear();
    this.launchLatch.reset();
    this.throttleStep = 0;
  };
}

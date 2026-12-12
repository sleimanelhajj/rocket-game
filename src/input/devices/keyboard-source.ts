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

const BUTTON_KEYS = new Set(['Tab', 'Space', 'Enter', 'NumpadEnter']);

export function isButtonNavigation(target: EventTarget | null, code: string): boolean {
  return (
    BUTTON_KEYS.has(code) && typeof HTMLButtonElement !== 'undefined' && target instanceof HTMLButtonElement
  );
}

const RANGE_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

/** Share native range key handling between capture-phase UI edges and gameplay listeners. */
export function isRangeAdjustment(target: EventTarget | null, code: string): boolean {
  return (
    RANGE_KEYS.has(code) &&
    typeof HTMLInputElement !== 'undefined' &&
    target instanceof HTMLInputElement &&
    target.type === 'range'
  );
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
    private readonly options: { readonly preserveRangeKeys?: boolean } = {},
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
    if (isButtonNavigation(e.target, k.code)) return;
    if (this.options.preserveRangeKeys && isRangeAdjustment(e.target, k.code)) return;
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

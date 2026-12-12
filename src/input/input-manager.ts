import { clamp, type ControlState } from '@/core';
import { CONTROLS_CONFIG, type ControlSettings, type ControlsConfig } from '@/config/controls';
import { mergeControls } from './mapping/merge';
import type { DeviceFrame, InputSource } from './types';

export interface InputManagerOptions {
  readonly config?: ControlsConfig;
  readonly settings?: Partial<ControlSettings>;
}

/**
 * Owns all input sources and the throttle state; produces one ControlState per sim tick.
 * Spec: docs/specs/controls.md §2.1–2.2
 */
export class InputManager {
  private readonly sources: InputSource[] = [];
  private readonly config: ControlsConfig;
  private settings: ControlSettings;
  private throttle: number;

  constructor(sources: readonly InputSource[] = [], opts: InputManagerOptions = {}) {
    this.config = opts.config ?? CONTROLS_CONFIG;
    this.settings = this.sanitize({ ...this.config.defaultSettings, ...opts.settings });
    this.throttle = this.config.initialThrottle;
    sources.forEach((s) => this.add(s));
  }

  add(source: InputSource): void {
    if (!this.sources.includes(source)) this.sources.push(source);
  }

  /** Detach a source without disposing it. */
  remove(source: InputSource): void {
    const i = this.sources.indexOf(source);
    if (i >= 0) this.sources.splice(i, 1);
  }

  /** Call exactly once per sim tick. */
  sample(dtS: number): ControlState {
    const frames: DeviceFrame[] = this.sources.map((s) => s.read(dtS));
    const state = mergeControls(frames, this.throttle, this.settings, this.config.throttleRatePerS, dtS);
    this.throttle = state.throttle;
    return state;
  }

  setSettings(partial: Partial<ControlSettings>): void {
    this.settings = this.sanitize({ ...this.settings, ...partial });
  }

  getSettings(): ControlSettings {
    return this.settings;
  }

  /** On run restart. */
  resetThrottle(value: number = this.config.initialThrottle): void {
    this.throttle = clamp(value, 0, 1);
  }

  /** Disposes all registered sources. */
  dispose(): void {
    this.sources.forEach((s) => s.dispose?.());
    this.sources.length = 0;
  }

  private sanitize(s: ControlSettings): ControlSettings {
    const { min, max } = this.config.sensitivityRange;
    return Object.freeze({ invertY: s.invertY, sensitivity: clamp(s.sensitivity, min, max) });
  }
}

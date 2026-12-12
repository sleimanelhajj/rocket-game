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
  private readonly heldDirections = new Map<InputSource, number>();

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
    this.heldDirections.delete(source);
  }

  /** Call exactly once per sim tick. */
  sample(dtS: number): ControlState {
    const frames: DeviceFrame[] = this.sources.map((s) => {
      const frame = s.read(dtS);
      if (frame.throttleStep !== undefined) return frame;
      // A custom source may only report a level. Track it even if touch owns the throttle.
      const direction = Math.sign(frame.throttleRate);
      if (!direction && !this.heldDirections.has(s)) return frame;
      const held = this.heldDirections.get(s);
      this.heldDirections.set(s, direction);
      return direction ? { ...frame, throttleStep: held === direction ? 0 : direction } : frame;
    });
    const state = mergeControls(
      frames,
      this.throttle,
      this.settings,
      this.config.throttleRatePerS,
      dtS,
      this.config.throttleStep,
    );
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
    this.heldDirections.clear();
  }

  private sanitize(s: ControlSettings): ControlSettings {
    const { min, max } = this.config.sensitivityRange;
    const gain = (value: number) => clamp(Number.isFinite(value) ? value : 1, min, max);
    return Object.freeze({
      invertY: s.invertY,
      pitchSensitivity: gain(s.pitchSensitivity),
      yawSensitivity: gain(s.yawSensitivity),
      rollSensitivity: gain(s.rollSensitivity),
      throttleMode: s.throttleMode,
    });
  }
}

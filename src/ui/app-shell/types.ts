/**
 * Contracts the UI reads/calls. ui/ must not import game/, so game/stores implement these structurally.
 * Spec: docs/specs/screens.md
 */
import type { ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import type { Career, Track } from '@/config/career';

export interface CareerView {
  readonly active: ReadonlySignal<boolean>;
  openGarage(): void;
  readonly career: ReadonlySignal<Career>;
  readonly distance: ReadonlySignal<number>;
  readonly earned: ReadonlySignal<number>;
  readonly persistent: ReadonlySignal<boolean>;
  readonly canUndoReset: ReadonlySignal<boolean>;
  resetProgress(): boolean;
  undoReset(): boolean;
  readonly angle: ReadonlySignal<number>;
  setAngle(deg: number): void;
  launch(): void;
  buy(track: Track): boolean;
}

export type ScreenId = 'garage' | 'menu' | 'flight' | 'paused' | 'crashed' | 'settings';

/** Known causes get dedicated text; any other string shows a generic message. */
export type CrashCause = 'terrain' | 'water' | 'fuel' | 'bounds' | (string & {});

export interface UiStateView {
  readonly screen: ReadonlySignal<ScreenId>;
  readonly crashCause: ReadonlySignal<CrashCause | null>;
  /** Screen to return to when settings close. */
  readonly settingsReturn: ReadonlySignal<ScreenId>;
}

export interface UiActions {
  play(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  openSettings(): void;
  closeSettings(): void;
  toMenu(): void;
}

export interface SettingsView {
  readonly requestGyro?: () => Promise<boolean>;
  readonly settings: ReadonlySignal<Settings>;
  update(patch: Partial<Settings>): void;
  reset(): void;
}

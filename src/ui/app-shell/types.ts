import type { SandboxPiece } from '@/config/sandbox-layout';
/**
 * Contracts the UI reads/calls. ui/ must not import game/, so game/stores implement these structurally.
 * Spec: docs/specs/screens.md
 */
import type { ReadonlySignal } from '@preact/signals';
import type { DefencePhase } from '@/sim/base-defence';
import type { Settings } from '@/config/settings-defaults';
import type { Career, Track } from '@/config/career';
import type { PlayMode } from '@/config/scenarios';
import type { CourseTarget, TargetMarker } from '@/config/target-course';
import type { FlightReport } from '@/core/flight-history';
import type { FlightOptionsState, CameraChoice } from '@/config/flight-options';

export interface PresentationView {
  readonly options: ReadonlySignal<FlightOptionsState>;
  update(patch: Partial<FlightOptionsState>): void;
  readonly replayAvailable: ReadonlySignal<boolean>;
  readonly replaying: ReadonlySignal<boolean>;
  readonly replayCamera: ReadonlySignal<CameraChoice>;
  readonly paused: ReadonlySignal<boolean>;
  readonly cursor: ReadonlySignal<number>;
  readonly duration: ReadonlySignal<number>;
  changeAngle(camera: CameraChoice): void;
  startReplay(): void;
  stopReplay(): void;
  togglePause(): void;
  seek(seconds: number): void;
}

export interface CareerView extends Pick<PresentationView, 'replayAvailable' | 'startReplay'> {
  readonly targets: readonly CourseTarget[];
  readonly cityNames?: readonly string[];
  previewCity?(index: number | null): void;
  readonly selected: ReadonlySignal<number>;
  selectTarget(index: number): void;
  readonly marker: ReadonlySignal<TargetMarker | null>;
  readonly hit: ReadonlySignal<CourseTarget | null>;
  readonly previewMission?: ReadonlySignal<number | null>;
  readonly outcome?: ReadonlySignal<string | null>;
  readonly landmarkMarker?: ReadonlySignal<TargetMarker | null>;
  readonly protecting?: ReadonlySignal<boolean>;
  readonly mode?: ReadonlySignal<PlayMode>;
  readonly sandboxUnlocked?: ReadonlySignal<boolean>;
  readonly droneUnlocked?: ReadonlySignal<boolean>;
  readonly drone?: ReadonlySignal<boolean>;
  readonly droneCompleted?: ReadonlySignal<number>;
  readonly payloadReleased?: ReadonlySignal<boolean>;
  readonly canReleasePayload?: ReadonlySignal<boolean>;
  releasePayload?(): boolean;
  readonly layout?: ReadonlySignal<readonly SandboxPiece[]>;
  setLayout?(pieces: readonly SandboxPiece[]): boolean;
  startSandbox?(): boolean;
  exitMode?(): boolean;
  readonly interception?: ReadonlySignal<boolean>;
  readonly defence?: ReadonlySignal<DefencePhase>;
  readonly reviewTools?: boolean;
  skipTo?(id: number): boolean;
  exitPreview?(): boolean;
  buyNuclear?(): boolean;
  readonly baseIntegrity?: ReadonlySignal<number>;
  readonly waitingForSarmat?: ReadonlySignal<boolean>;
  readonly distanceDelta?: ReadonlySignal<number | null>;
  readonly rewardBonus?: ReadonlySignal<number>;
  readonly rewardAvailable?: ReadonlySignal<boolean>;
  requestReward?(kind: 'distance' | 'upgrade', track?: Track): Promise<boolean>;
  buyVehicle(): boolean;
  previewUpgrade?(track: Track | 'vehicle' | null): void;
  readonly targetBonus: ReadonlySignal<number>;
  readonly ringBonus?: ReadonlySignal<number>;
  readonly report: ReadonlySignal<FlightReport | null>;
  openGarage(): void;
  /** Effective equipment for the next run. The wallet always retains the owned levels. */
  readonly career: ReadonlySignal<Career>;
  readonly testUpgrades: ReadonlySignal<boolean>;
  readonly nuclear?: ReadonlySignal<boolean>;
  readonly intercepted?: ReadonlySignal<boolean>;
  setNuclear?(enabled: boolean): boolean;
  readonly unlimitedFuel: ReadonlySignal<boolean>;
  readonly practice: ReadonlySignal<boolean>;
  /** Latched on Play or Retry so the previous result cannot be reclassified. */
  readonly runPractice: ReadonlySignal<boolean>;
  setTestUpgrades(enabled: boolean): boolean;
  setPracticeVehicle(vehicle: number): boolean;
  setPracticeLevel(track: Track, level: number): boolean;
  setUnlimitedFuel(enabled: boolean): boolean;
  readonly distance: ReadonlySignal<number>;
  readonly earned: ReadonlySignal<number>;
  readonly persistent: ReadonlySignal<boolean>;
  readonly canReset: ReadonlySignal<boolean>;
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
export type CrashCause = 'terrain' | 'water' | 'fuel' | 'bounds' | 'defence' | (string & {});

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

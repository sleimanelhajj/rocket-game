/** Screen state machine for the UI overlay. Spec: docs/specs/screens.md §2 */
import { computed, signal, type ReadonlySignal } from '@preact/signals';
import type { CrashCause, ScreenId, UiActions, UiStateView } from '@/ui/app-shell/types';

export type { CrashCause, ScreenId } from '@/ui/app-shell/types';

export interface UiState {
  readonly screen: ScreenId;
  readonly distanceMode: boolean;
  readonly crashCause: CrashCause | null;
  /** Incremented whenever a new run must start (play / restart). */
  readonly runId: number;
  readonly settingsReturn: ScreenId;
}

export type UiAction =
  | { readonly type: 'drive' }
  | { readonly type: 'openGarage' }
  | { readonly type: 'play' }
  | { readonly type: 'pause' }
  | { readonly type: 'resume' }
  | { readonly type: 'restart' }
  | { readonly type: 'crash'; readonly cause: CrashCause }
  | { readonly type: 'openSettings' }
  | { readonly type: 'closeSettings' }
  | { readonly type: 'toMenu' };

export const INITIAL_UI_STATE: UiState = Object.freeze({
  screen: 'menu',
  distanceMode: false,
  crashCause: null,
  runId: 0,
  settingsReturn: 'menu',
});

const newRun = (s: UiState): UiState => ({ ...s, screen: 'flight', crashCause: null, runId: s.runId + 1 });

/** Pure transition function. Invalid actions return the same state object. */
export function transition(s: UiState, a: UiAction): UiState {
  switch (a.type) {
    case 'drive':
      return s.screen === 'menu' ? { ...s, screen: 'drive' } : s;
    case 'openGarage':
      return s.screen === 'menu' ? { ...s, screen: 'garage', distanceMode: true } : s;
    case 'play':
      return s.screen === 'menu' || s.screen === 'garage' ? newRun(s) : s;
    case 'pause':
      return s.screen === 'flight' ? { ...s, screen: 'paused' } : s;
    case 'resume':
      return s.screen === 'paused' ? { ...s, screen: 'flight' } : s;
    case 'restart':
      return s.screen === 'paused' || s.screen === 'crashed' ? newRun(s) : s;
    case 'crash':
      return s.screen === 'flight' ? { ...s, screen: 'crashed', crashCause: a.cause } : s;
    case 'openSettings':
      return s.screen === 'menu' || s.screen === 'paused'
        ? { ...s, screen: 'settings', settingsReturn: s.screen }
        : s;
    case 'closeSettings':
      return s.screen === 'settings' ? { ...s, screen: s.settingsReturn } : s;
    case 'toMenu':
      return s.screen === 'drive' ||
        s.screen === 'paused' ||
        s.screen === 'crashed' ||
        s.screen === 'settings' ||
        s.screen === 'garage'
        ? { ...s, screen: 'menu', distanceMode: false, crashCause: null }
        : s;
  }
}

export interface UiStore extends UiStateView, UiActions {
  readonly state: ReadonlySignal<UiState>;
  readonly distanceMode: ReadonlySignal<boolean>;
  drive(): void;
  openGarage(): void;
  readonly runId: ReadonlySignal<number>;
  dispatch(action: UiAction): void;
  crash(cause: CrashCause): void;
}

export function createUiStateStore(initial: UiState = INITIAL_UI_STATE): UiStore {
  const state = signal<UiState>(initial);
  const dispatch = (action: UiAction): void => {
    state.value = transition(state.value, action);
  };
  return {
    state,
    distanceMode: computed(() => state.value.distanceMode),
    drive: () => dispatch({ type: 'drive' }),
    openGarage: () => dispatch({ type: 'openGarage' }),
    screen: computed(() => state.value.screen),
    crashCause: computed(() => state.value.crashCause),
    runId: computed(() => state.value.runId),
    settingsReturn: computed(() => state.value.settingsReturn),
    dispatch,
    play: () => dispatch({ type: 'play' }),
    pause: () => dispatch({ type: 'pause' }),
    resume: () => dispatch({ type: 'resume' }),
    restart: () => dispatch({ type: 'restart' }),
    crash: (cause) => dispatch({ type: 'crash', cause }),
    openSettings: () => dispatch({ type: 'openSettings' }),
    closeSettings: () => dispatch({ type: 'closeSettings' }),
    toMenu: () => dispatch({ type: 'toMenu' }),
  };
}

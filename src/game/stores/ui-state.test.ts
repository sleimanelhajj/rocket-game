import { describe, expect, it } from 'vitest';
import { createUiStateStore, INITIAL_UI_STATE, transition, type UiState } from './ui-state';

const at = (screen: UiState['screen'], extra: Partial<UiState> = {}): UiState => ({
  ...INITIAL_UI_STATE,
  screen,
  ...extra,
});

describe('transition', () => {
  it('starts on the menu', () => {
    expect(INITIAL_UI_STATE.screen).toBe('menu');
  });

  it('play from garage enters flight and bumps runId', () => {
    const s = transition(at('garage'), { type: 'play' });
    expect(s.screen).toBe('flight');
    expect(s.runId).toBe(INITIAL_UI_STATE.runId + 1);
  });

  it('pause / resume between flight and paused', () => {
    expect(transition(at('flight'), { type: 'pause' }).screen).toBe('paused');
    expect(transition(at('paused'), { type: 'resume' }).screen).toBe('flight');
  });

  it('crash records the cause', () => {
    const s = transition(at('flight'), { type: 'crash', cause: 'water' });
    expect(s.screen).toBe('crashed');
    expect(s.crashCause).toBe('water');
  });

  it('restart from crashed clears cause and bumps runId', () => {
    const s = transition(at('crashed', { crashCause: 'terrain', runId: 3 }), { type: 'restart' });
    expect(s).toMatchObject({ screen: 'flight', crashCause: null, runId: 4 });
  });

  it('settings returns to the screen it was opened from', () => {
    const fromPause = transition(at('paused'), { type: 'openSettings' });
    expect(fromPause.screen).toBe('settings');
    expect(transition(fromPause, { type: 'closeSettings' }).screen).toBe('paused');
    const fromMenu = transition(at('menu'), { type: 'openSettings' });
    expect(transition(fromMenu, { type: 'closeSettings' }).screen).toBe('menu');
  });

  it('ignores invalid actions (returns the same state)', () => {
    const menu = at('menu');
    expect(transition(menu, { type: 'pause' })).toBe(menu);
    expect(transition(menu, { type: 'crash', cause: 'terrain' })).toBe(menu);
    const flight = at('flight');
    expect(transition(flight, { type: 'openSettings' })).toBe(flight);
    expect(transition(flight, { type: 'toMenu' })).toBe(flight);
  });
});

describe('createUiStateStore', () => {
  it('exposes signals that follow actions', () => {
    const ui = createUiStateStore();
    expect(ui.screen.value).toBe('menu');
    ui.openGarage();
    ui.play();
    expect(ui.screen.value).toBe('flight');
    expect(ui.runId.value).toBe(1);
    ui.crash('fuel');
    expect(ui.crashCause.value).toBe('fuel');
    ui.toMenu();
    expect(ui.screen.value).toBe('menu');
  });
});

it('reserves the garage for distance runs across restart and pause', () => {
  const ui = createUiStateStore();
  ui.openGarage();
  expect(ui.screen.value).toBe('garage');
  ui.play();
  ui.pause();
  ui.openSettings();
  ui.closeSettings();
  ui.restart();
  expect(ui.inSession.value).toBe(true);
  ui.crash('structure');
  ui.toMenu();
  ui.play();
  expect(ui.inSession.value).toBe(false);
  expect(ui.screen.value).toBe('menu');
});

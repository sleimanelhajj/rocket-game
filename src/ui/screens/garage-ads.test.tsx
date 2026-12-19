// @vitest-environment jsdom
import { signal, type ReadonlySignal } from '@preact/signals';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { NEUTRAL_CONTROLS } from '@/core';
import { createArcSession } from '@/game/arc-session';
import { connectPortal } from '@/game/portal';
import { createUiStateStore } from '@/game/stores';
import { Garage } from './garage';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function paidRun(ad?: () => Promise<boolean>, ready?: ReadonlySignal<boolean>) {
  const ui = createUiStateStore();
  const world = {
    groundHeightAt: () => 0,
    seaLevel: -1,
    halfExtent: 100000,
    launchPad: { x: 0, z: 0, heightM: 0 },
  };
  const session = createArcSession(world, ui, undefined, undefined, ad, ready);
  onTestFinished(session.dispose);
  ui.openGarage();
  ui.play();
  session.view.launch();
  for (let i = 0; i < 900 && session.run.phase !== 'crashed'; i++) session.step(NEUTRAL_CONTROLS, 1 / 60);
  for (let i = 0; i < 70; i++) session.presentationDelta(0.05, true);
  expect(ui.screen.value).toBe('crashed');
  render(<Garage view={session.view} actions={ui} units="metric" results overloaded={false} />);
  return session.view;
}

it('offers an immediate matching decline when the reward cooldown ends', async () => {
  const ready = signal(false);
  const ad = vi.fn(async () => true);
  const view = paidRun(ad, ready);
  expect(screen.queryByText(/watch an ad/i)).toBeNull();
  expect(await view.requestReward!('distance')).toBe(false);
  act(() => {
    ready.value = true;
  });
  const decline = screen.getByRole('button', { name: 'No thanks' });
  expect(decline.className).toBe(screen.getByRole('button', { name: '2.5× distance pay' }).className);
  fireEvent.click(decline);
  expect(screen.queryByText(/watch an ad/i)).toBeNull();
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  expect(ad).not.toHaveBeenCalled();
});

it.each(['basic', 'full'])('applies the %s SDK policy to paid career results', async (mode) => {
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  const requestAd = vi.fn((_, callbacks) => callbacks.adError());
  const SDK = { init: vi.fn(), environment: 'local', game: {}, ad: { requestAd } };
  vi.stubGlobal('CrazyGames', { SDK });
  const portal = await connectPortal();
  onTestFinished(portal.dispose);
  const view = paidRun(portal.rewarded, portal.rewardReady);
  expect(requestAd).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  if (mode === 'basic') {
    expect(screen.queryByText(/watch an ad/i)).toBeNull();
    return;
  }
  const balance = view.career.value.cash;
  const distance = view.earned.value - view.targetBonus.value;
  const claim = () => fireEvent.click(screen.getByRole('button', { name: '2.5× distance pay' }));
  claim();
  await screen.findByText(/bonus unavailable/i);
  expect(view.career.value.cash).toBe(balance);
  requestAd.mockImplementationOnce((_, callbacks) => {
    callbacks.adStarted();
    callbacks.adFinished();
    callbacks.adFinished();
  });
  await act(async () => {
    claim();
  });
  expect(view.career.value.cash).toBe(balance + Math.floor(1.5 * distance));
  expect(screen.queryByText(/watch an ad/i)).toBeNull();
  expect(requestAd).toHaveBeenCalledTimes(2);
});

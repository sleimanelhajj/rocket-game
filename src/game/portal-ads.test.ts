// @vitest-environment jsdom
import { connectPortal } from './portal';

async function connect(mode = 'full', ad: object = {}) {
  vi.useFakeTimers();
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  const SDK = { init: vi.fn(), environment: 'local', game: {}, ad };
  vi.stubGlobal('CrazyGames', { SDK });
  document.body.innerHTML = '<main id="app"></main>';
  const portal = await connectPortal();
  onTestFinished(portal.dispose);
  return portal;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it.each(['basic', 'off'])('never requests a video after a long %s session', async (mode) => {
  const requestAd = vi.fn();
  const portal = await connect(mode, { requestAd });
  vi.advanceTimersByTime(360_000);
  expect(portal.rewarded).toBeUndefined();
  await portal.between();
  expect(requestAd).not.toHaveBeenCalled();
});

it('omits offers when the SDK ad module has no request method', async () => {
  expect((await connect()).rewarded).toBeUndefined();
});

it('skips both placements while hidden without consuming a natural break', async () => {
  const requestAd = vi.fn((_, callbacks) => callbacks.adError());
  const portal = await connect('full', { requestAd });
  vi.advanceTimersByTime(180_000);
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  await portal.between();
  expect(await portal.rewarded!()).toBe(false);
  expect(requestAd).not.toHaveBeenCalled();
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(requestAd).not.toHaveBeenCalled();
  await portal.between();
  expect(requestAd).toHaveBeenCalledWith('midgame', expect.any(Object));
  expect(document.getElementById('app')!.inert).toBe(false);
});

it.each(['midgame', 'rewarded'])('spaces reward offers after a completed %s video', async (type) => {
  const requestAd = vi.fn((_, callbacks) => callbacks.adFinished());
  const portal = await connect('full', { requestAd });
  vi.advanceTimersByTime(180_000);
  if (type === 'midgame') await portal.between();
  else expect(await portal.rewarded!()).toBe(true);
  vi.advanceTimersByTime(59_999);
  expect(portal.rewardReady?.value).toBe(false);
  expect(await portal.rewarded!()).toBe(false);
  expect(requestAd).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1);
  expect(portal.rewardReady?.value).toBe(true);
  expect(await portal.rewarded!()).toBe(true);
});

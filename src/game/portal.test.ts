// @vitest-environment jsdom
import { connectPortal, loadPortalCareer, savePortalCareer } from './portal';
import { createCareerStore } from './career';

const key = 'missile-launcher:career:v1';
const career = JSON.stringify({ version: 3, vehicle: 1, levels: {}, best: 2, cash: 20 });
function sdk(mode = 'full') {
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  const game = {
    loadingStart: vi.fn(),
    loadingStop: vi.fn(),
    gameplayStart: vi.fn(),
    gameplayStop: vi.fn(),
    settings: { muteAudio: true },
    addSettingsChangeListener: vi.fn(),
    removeSettingsChangeListener: vi.fn(),
  };
  const SDK = {
    init: vi.fn(),
    environment: 'local',
    game,
    ad: { requestAd: vi.fn() },
    data: { getItem: vi.fn(), setItem: vi.fn() },
  };
  vi.stubGlobal('CrazyGames', { SDK });
  return SDK;
}
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<main id="app"></main>';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

it('leaves standalone offline and basic builds without ads or cloud writes', async () => {
  const api = sdk('off');
  (await connectPortal()).dispose();
  expect(api.init).not.toHaveBeenCalled();
  vi.stubEnv('VITE_CRAZYGAMES', 'basic');
  const p = await connectPortal();
  p.loadingDone();
  p.gameplay(true);
  p.gameplay(true);
  p.gameplay(false);
  expect(api.game.gameplayStart).toHaveBeenCalledOnce();
  expect(api.game.gameplayStop).toHaveBeenCalledOnce();
  expect(api.game.loadingStop).toHaveBeenCalledOnce();
  expect(p.rewarded).toBeUndefined();
  savePortalCareer(career);
  expect(api.data.setItem).not.toHaveBeenCalled();
  p.dispose();
});
it('blocks pending ads, honors platform mute, grants only finished rewards and recovers after errors', async () => {
  const api = sdk();
  const p = await connectPortal();
  expect(p.muted.value).toBe(true);
  api.game.addSettingsChangeListener.mock.calls[0]![0]({ muteAudio: false });
  const result = p.rewarded!();
  expect(document.getElementById('app')!.inert).toBe(true);
  expect(p.muted.value).toBe(false);
  const callbacks = api.ad.requestAd.mock.calls[0]![1];
  callbacks.adStarted();
  expect(p.muted.value).toBe(true);
  callbacks.adError();
  callbacks.adFinished();
  expect(await result).toBe(false);
  expect(p.muted.value).toBe(false);
  expect(document.getElementById('app')!.inert).toBe(false);
  const success = p.rewarded!();
  api.ad.requestAd.mock.calls[1]![1].adFinished();
  expect(await success).toBe(true);
  p.dispose();
});
it('throttles between runs and prevents requests during gameplay', async () => {
  const api = sdk();
  const p = await connectPortal();
  await p.between();
  vi.advanceTimersByTime(180000);
  p.gameplay(true);
  await p.between();
  expect(api.ad.requestAd).not.toHaveBeenCalled();
  p.gameplay(false);
  const ad = p.between();
  expect(api.ad.requestAd.mock.calls[0]![0]).toBe('midgame');
  p.dispose();
  await ad;
});
it('keeps both campaigns in one Full save through reset, reconnect and undo', async () => {
  const api = sdk();
  const strike = { x: 12, y: 2, z: 13, radius: 20, power: 1 };
  const desert = {
    drone: true,
    vehicle: 5,
    levels: { fuel: 35, propulsion: 34, controls: 33, structure: 2, income: 37, warhead: 40, radius: 38 },
    cash: 213,
    best: 650,
    completedIds: [4],
    damage: [['target:4', { ...strike, full: true }]],
    treeStrikes: [strike],
    nuclearOwned: true,
  };
  const root = { version: 4, vehicle: 1, cash: 20, best: 500, completedIds: [30] };
  let raw = JSON.stringify({ ...root, mapRevision: 6, levels: {}, desert });
  api.data.getItem.mockImplementation(() => raw);
  api.data.setItem.mockImplementation((_key, value) => {
    raw = value;
  });
  const portal = await connectPortal();
  expect(createCareerStore().resetProgress()).toBe(true);
  expect(api.data.setItem).toHaveBeenCalledExactlyOnceWith(key, expect.any(String));
  const envelope = JSON.parse(raw);
  expect(envelope).toEqual({ career: expect.any(String), time: Date.now() });
  expect(JSON.parse(envelope.career).beforeReset.desert).toEqual(desert);
  portal.dispose();

  const reset = await connectPortal();
  expect(createCareerStore().undoReset()).toBe(true);
  expect(api.data.setItem).toHaveBeenCalledTimes(2);
  expect(api.data.setItem).toHaveBeenLastCalledWith(key, raw);
  reset.dispose();

  const restored = await connectPortal();
  const saved = JSON.parse(loadPortalCareer()!);
  expect(saved).toMatchObject({ ...root, desert });
  expect(saved.beforeReset).toBeUndefined();
  expect(localStorage.length).toBe(0);
  restored.dispose();
});

it('restores a valid cloud save and retries an interrupted write', async () => {
  const api = sdk();
  api.data.getItem.mockReturnValue(career);
  const p = await connectPortal();
  expect(loadPortalCareer()).toBe(career);
  expect(localStorage.getItem(key)).toBeNull();
  api.data.setItem.mockImplementationOnce(() => {
    throw Error();
  });
  const updated = career.replace('"version":3', '"version":4').replace('"cash":20', '"cash":50');
  expect(() => savePortalCareer(updated)).toThrow();
  expect(loadPortalCareer()).toBe(career);
  savePortalCareer(updated);
  expect(loadPortalCareer()).toBe(updated);
  expect(api.data.setItem).toHaveBeenCalledTimes(2);
  p.dispose();
});

it('restores input on a missing ad callback and ignores stale callbacks', async () => {
  const api = sdk();
  const p = await connectPortal();
  const ad = p.rewarded!();
  vi.advanceTimersByTime(30_000);
  expect(await ad).toBe(false);
  expect(document.getElementById('app')!.inert).toBe(false);
  api.ad.requestAd.mock.calls[0]![1].adStarted();
  api.game.addSettingsChangeListener.mock.calls[0]![0]({ muteAudio: false });
  expect(p.muted.value).toBe(false);
  p.dispose();
});
it('preserves progress on malformed cloud data or disabled SDK', async () => {
  const api = sdk();
  localStorage.setItem(key, career);
  api.data.getItem.mockReturnValue(career.replace('"cash":20', '"cash":-1'));
  const p = await connectPortal();
  expect(localStorage.getItem(key)).toBe(career);
  p.dispose();
  api.environment = 'disabled';
  expect((await connectPortal()).rewarded).toBeUndefined();
});

it('reports only visible play and preserves platform mute across tab changes', async () => {
  const api = sdk('basic');
  api.environment = 'crazygames';
  api.game.settings.muteAudio = false;
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const p = await connectPortal();
  p.loadingDone();
  p.gameplay(true);
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(p.muted.value).toBe(true);
  expect(api.game.gameplayStop).toHaveBeenCalledOnce();
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(api.game.gameplayStart).toHaveBeenCalledTimes(2);
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  p.gameplay(false);
  api.game.addSettingsChangeListener.mock.calls[0]![0]({ muteAudio: true });
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(p.muted.value).toBe(true);
  expect(api.game.gameplayStart).toHaveBeenCalledTimes(2);
  p.dispose();
  hidden.mockRestore();
});

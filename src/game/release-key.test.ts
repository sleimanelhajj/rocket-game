// @vitest-environment jsdom
import { DEFAULT_CAREER } from '@/config/career';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.resetModules();
});

const key = 'missile-launcher:career:v1';
async function load(release: string) {
  vi.resetModules();
  vi.stubEnv('CAREER_RELEASE', release);
  const { createCareerStore } = await import('./career');
  return createCareerStore();
}

it('isolates the entire wallet and undo history while keeping progress on reload', async () => {
  localStorage.setItem(key, JSON.stringify({ cash: 100 }));
  const first = await load('a');
  expect(first.career.value).toEqual(DEFAULT_CAREER);
  first.begin();
  first.advance(200);
  first.finish({ targetId: 1 });
  expect(first.resetProgress()).toBe(true);
  expect((await load('a')).canUndoReset.value).toBe(true);

  const second = await load('b');
  expect(second.career.value).toEqual(DEFAULT_CAREER);
  expect(second.canUndoReset.value).toBe(false);
  expect(second.daily.value).not.toEqual(first.daily.value);
  second.begin();
  second.advance(50);
  second.finish();
  expect((await load('b')).career.value.best).toBe(50);
});

it('syncs only the active release and scopes both mirror metadata keys', async () => {
  await load('b');
  vi.stubEnv('VITE_CRAZYGAMES', 'full');
  const raw = JSON.stringify({ version: 4, vehicle: 0, levels: {}, cash: 25, best: 250 });
  const other = raw.replace('"cash":25', '"cash":50');
  localStorage.setItem(key + ':b', other);
  localStorage.setItem(key + ':a:saved-at', '9999999');
  const data = { getItem: vi.fn(() => raw), setItem: vi.fn() };
  vi.stubGlobal('CrazyGames', { SDK: { init() {}, environment: 'local', game: {}, data } });
  const { connectPortal, savePortalCareer } = await import('./portal');
  const portal = await connectPortal();
  expect(data.getItem).toHaveBeenCalledWith(key + ':b');
  expect(localStorage.getItem(key + ':b')).toBe(raw);
  expect(localStorage.getItem(key + ':b:before-cloud')).toBe(other);
  savePortalCareer(raw);
  expect(data.setItem).toHaveBeenCalledWith(key + ':b', expect.any(String));
  expect(localStorage.getItem(key + ':b:saved-at')).toBeTruthy();
  portal.dispose();
});

it('requires the opening once per deployed commit, regardless of older markers', async () => {
  const marker = 'missile-launcher:broadcast:v6';
  localStorage.setItem(marker, '1');
  localStorage.setItem(marker + ':a', '1');
  await load('a');
  expect((await import('./intro')).needsBriefing()).toBe(false);
  await load('b');
  expect((await import('./intro')).needsBriefing()).toBe(true);
  localStorage.setItem(marker + ':b', '1');
  expect((await import('./intro')).needsBriefing()).toBe(false);
});

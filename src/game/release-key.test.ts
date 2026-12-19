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
  second.begin();
  second.advance(50);
  second.finish();
  expect((await load('b')).career.value.best).toBe(50);
});

it('shares progress across Basic and Full upgrades and scopes both mirror metadata keys', async () => {
  vi.stubEnv('VITE_CRAZYGAMES', 'basic');
  const first = await load('a');
  first.begin();
  first.advance(125);
  first.finish();
  expect((await load('b')).career.value.best).toBe(125);
  vi.stubEnv('VITE_CRAZYGAMES', 'full');
  expect((await load('c')).career.value.best).toBe(125);
  const raw = JSON.stringify({ version: 4, vehicle: 0, levels: {}, cash: 25, best: 250 });
  const other = raw.replace('"cash":25', '"cash":50');
  localStorage.setItem(key + ':crazygames', other);
  localStorage.setItem(key + ':a:saved-at', '9999999');
  const data = { getItem: vi.fn(() => raw), setItem: vi.fn() };
  vi.stubGlobal('CrazyGames', { SDK: { init() {}, environment: 'local', game: {}, data } });
  const { connectPortal, savePortalCareer } = await import('./portal');
  const portal = await connectPortal();
  expect(data.getItem).toHaveBeenCalledWith(key + ':crazygames');
  expect(localStorage.getItem(key + ':crazygames')).toBe(raw);
  expect(localStorage.getItem(key + ':crazygames:before-cloud')).toBe(other);
  savePortalCareer(raw);
  expect(data.setItem).toHaveBeenCalledWith(key + ':crazygames', expect.any(String));
  expect(localStorage.getItem(key + ':crazygames:saved-at')).toBeTruthy();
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

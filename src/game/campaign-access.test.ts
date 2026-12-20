// @vitest-environment jsdom
import { webcrypto } from 'node:crypto';
import { dronePreview } from './campaign-access';

const pass = 'a'.repeat(64);
const digest = 'ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb';

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  history.replaceState({}, '', '/?test=1#drone=' + pass);
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('removes the private fragment, retains the query and rechecks browser access on reload', async () => {
  expect(await dronePreview(digest)).toBe(true);
  expect(location.hash).toBe('');
  expect(location.search).toBe('?test=1');
  expect(await dronePreview(digest)).toBe(true);
  expect(await dronePreview()).toBe(false);
});

it('ignores public shortcuts and never persists an invalid pass', async () => {
  expect(await dronePreview()).toBe(false);
  expect(location.hash).toBe('');
  expect(localStorage.length).toBe(0);
  history.replaceState({}, '', '/?drone=1#chapter2');
  expect(await dronePreview(digest)).toBe(false);
  expect(location.hash).toBe('#chapter2');
});

it.each(['basic', 'full'])('never overrides the %s portal gate', async (mode) => {
  vi.stubEnv('VITE_CRAZYGAMES', mode);
  expect(await dronePreview(digest)).toBe(false);
  expect(localStorage.length).toBe(0);
});

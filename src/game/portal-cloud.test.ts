// @vitest-environment jsdom
import { createCareerStore } from './career';
import { STORAGE_KEY as key } from './campaign-save';
import { connectPortal } from './portal';

const career = JSON.stringify({ version: 3, vehicle: 1, levels: {}, cash: 300, best: 100 });

function sdk(raw: string | null = null) {
  vi.stubEnv('VITE_CRAZYGAMES', 'full');
  const data = {
    getItem: vi.fn(() => raw),
    setItem: vi.fn((_key: string, value: string) => {
      raw = value;
    }),
  };
  const user = { addAuthListener: vi.fn(), removeAuthListener: vi.fn() };
  vi.stubGlobal('CrazyGames', { SDK: { init() {}, environment: 'crazygames', game: {}, data, user } });
  return { data, user };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  localStorage.clear();
});

it('imports Basic once, restores reset history on another device and isolates a new account', async () => {
  localStorage.setItem(key, career);
  const { data } = sdk();
  const guest = await connectPortal();
  expect(data.getItem).toHaveBeenCalledBefore(data.setItem);
  expect(JSON.parse(data.getItem()!).career).toBe(career);
  const store = createCareerStore();
  expect(store.resetProgress()).toBe(true);
  guest.dispose();

  sdk();
  const other = await connectPortal();
  expect(createCareerStore().canUndoReset.value).toBe(false);
  expect(createCareerStore().career.value.cash).toBe(0);
  other.dispose();

  localStorage.clear();
  sdk(data.getItem());
  const second = await connectPortal();
  const restored = createCareerStore();
  expect(restored.undoReset()).toBe(true);
  expect(restored.career.value.cash).toBe(300);
  second.dispose();
});

it('ignores a newer browser mirror even when the current SDK slot is empty', async () => {
  localStorage.setItem(key, career);
  localStorage.setItem(key + ':saved-at', '99999');
  const { data } = sdk();
  const portal = await connectPortal();
  expect(createCareerStore().career.value.cash).toBe(0);
  expect(data.setItem).not.toHaveBeenCalled();
  portal.dispose();
});

it('keeps the Basic original available for another attempt after a failed import', async () => {
  localStorage.setItem(key, career);
  const { data } = sdk();
  data.setItem.mockImplementationOnce(() => {
    throw Error('dataLimitExcedeed');
  });
  const failed = await connectPortal();
  expect(createCareerStore().persistent.value).toBe(false);
  expect(localStorage.getItem(key)).toBe(career);
  expect(data.getItem()).toBeNull();
  failed.dispose();
  const retry = await connectPortal();
  expect(createCareerStore().career.value.cash).toBe(300);
  expect(JSON.parse(data.getItem()!).career).toBe(career);
  retry.dispose();
});

it('does not replace an older signed-in save with a newer local wallet', async () => {
  localStorage.setItem(key, career);
  localStorage.setItem(key + ':saved-at', '99999');
  const { data } = sdk(JSON.stringify({ career: career.replace('300', '10'), time: 1 }));
  const portal = await connectPortal();
  expect(createCareerStore().career.value.cash).toBe(10);
  expect(data.setItem).not.toHaveBeenCalled();
  portal.dispose();
});

it('uses account progress even if local storage is blocked', async () => {
  const { data } = sdk(career);
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw Error();
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw Error();
  });
  const portal = await connectPortal();
  const store = createCareerStore();
  expect(store.career.value.cash).toBe(300);
  expect(store.resetProgress()).toBe(true);
  expect(data.setItem).toHaveBeenCalledOnce();
  portal.dispose();
});

it('stops guest writes on login and detaches the listener on disposal', async () => {
  const { user, data } = sdk(career);
  const portal = await connectPortal();
  const store = createCareerStore();
  const listener = user.addAuthListener.mock.calls[0]![0];
  vi.stubGlobal('location', { reload: vi.fn() });
  listener({});
  store.resetProgress();
  expect(location.reload).toHaveBeenCalledOnce();
  expect(data.setItem).not.toHaveBeenCalled();
  portal.dispose();
  expect(user.removeAuthListener).toHaveBeenCalledWith(listener);
});

it.each(['disabled', 'malformed', 'changed'])('protects a %s SDK slot from writes', async (mode) => {
  const { data } = sdk(mode === 'malformed' ? '{' : null);
  if (mode === 'disabled')
    data.getItem.mockImplementation(() => {
      throw Error('dataModuleDisabled');
    });
  const portal = await connectPortal();
  const store = createCareerStore();
  if (mode === 'changed') data.getItem.mockReturnValue(career);
  store.begin();
  store.advance(20);
  store.finish();
  expect(store.persistent.value).toBe(false);
  expect(data.setItem).not.toHaveBeenCalled();
  portal.dispose();
});

import { starterSurface } from './starter-surface';
afterEach(() => vi.useRealTimers());
it('provides resident starters before compilation and defers late upgrades until warmup finishes', async () => {
  vi.useFakeTimers();
  const map = { name: 'starter' };
  const starter = Promise.resolve(map);
  expect(await starterSurface(starter, Promise.resolve())).toBe(map);
  let unlock!: () => void, arrive!: (v: typeof map) => void;
  const slow = new Promise<typeof map>((resolve) => {
    arrive = resolve;
  });
  const warm = new Promise<void>((resolve) => {
    unlock = resolve;
  });
  const pending = starterSurface(slow, warm);
  await vi.advanceTimersByTimeAsync(650);
  const late = await pending;
  if (typeof late !== 'function') throw Error('Expected deferred map');
  const swap = vi.fn();
  const ready = late().then(swap);
  arrive(map);
  await vi.advanceTimersByTimeAsync(1);
  expect(swap).not.toHaveBeenCalled();
  unlock();
  await ready;
  expect(swap).toHaveBeenCalledWith(map);
});

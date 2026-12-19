// @vitest-environment jsdom
const start = vi.hoisted(() => vi.fn());
vi.mock('@/game/app', () => ({ startGame: start }));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="loading" class="compact"><output></output></div><div id="app"></div>';
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('offers retry during stalled startup and lets a late frame finish loading', async () => {
  let finish!: () => void;
  start.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  await import('./main');
  await vi.dynamicImportSettled();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(document.querySelector('#loading button')?.textContent).toBe('Retry');
  expect(document.querySelector('#loading.compact')).toBeNull();
  finish();
  await vi.advanceTimersByTimeAsync(500);
  expect(document.querySelector('#loading')).toBeNull();
});

it('shows a single retry for a graphics failure', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  start.mockRejectedValueOnce(Error('graphics'));
  await import('./main');
  await vi.dynamicImportSettled();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(document.querySelectorAll('#loading button')).toHaveLength(1);
  expect(document.querySelector('output')?.textContent).toContain('graphics');
});

// @vitest-environment jsdom
import { createChapterLoader } from './chapter-loader';
it('cancels a pending entry without leaving input disabled or reviving a stale scene', async () => {
  const root = document.createElement('div'),
    menu = document.createElement('div');
  let resolve!: (value: { dispose(): void }) => void;
  const late = {
    promise: new Promise<{ dispose(): void }>((r) => {
      resolve = r;
    }),
  };
  const loader = createChapterLoader(root, menu);
  const loading = loader.open(() => late.promise);
  expect(loader.pending).toBe(true);
  expect(menu.inert).toBe(true);
  root.querySelector('button')!.click();
  expect(loader.pending).toBe(false);
  expect(menu.inert).toBe(false);
  const dispose = vi.fn();
  resolve({ dispose });
  await loading;
  expect(dispose).toHaveBeenCalledOnce();
  expect(loader.active).toBeUndefined();
  expect(root.childElementCount).toBe(0);
});
it('lets a failed load return to the menu and disposes only once on exit', async () => {
  const root = document.createElement('div'),
    menu = document.createElement('div');
  const loader = createChapterLoader(root, menu);
  await loader.open(async () => {
    throw Error('offline');
  });
  expect(root.textContent).toContain('unavailable');
  root.querySelector('button')!.click();
  expect(menu.inert).toBe(false);
  const dispose = vi.fn();
  await loader.open(async () => ({ dispose }));
  expect(menu.hidden).toBe(false);
  expect(menu.inert).toBe(false);
  loader.close();
  loader.close();
  expect(dispose).toHaveBeenCalledOnce();
  expect(menu.hidden).toBe(false);
});
it('reuses the shared UI layer after loading and enters only once', async () => {
  const root = document.createElement('div'),
    menu = document.createElement('div');
  const loader = createChapterLoader(root, menu);
  const dispose = vi.fn(),
    enter = vi.fn();
  await loader.open(async () => ({ dispose }), enter);
  expect(loader.pending).toBe(false);
  expect(enter).toHaveBeenCalledOnce();
  expect(menu.hidden).toBe(false);
  expect(menu.inert).toBe(false);
  expect(root.childElementCount).toBe(0);
  expect(loader.active).toBeDefined();
  loader.close();
  expect(dispose).toHaveBeenCalledOnce();
});

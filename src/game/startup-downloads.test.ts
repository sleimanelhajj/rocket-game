import { createStartupDownloads } from './startup-downloads';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('reports actual streamed bytes and hands off the complete binary payload', async () => {
  const report = vi.fn();
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(Uint8Array.of(3, 4));
      controller.enqueue(Uint8Array.of(9));
      controller.close();
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(stream, { headers: { 'Content-Length': '3' } })),
  );
  const loader = createStartupDownloads(report);
  const file = await loader.request('/test.glb');
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(Uint8Array.of(3, 4, 9));
  expect(report).toHaveBeenCalledWith(2, expect.any(Number));
  expect(report).toHaveBeenLastCalledWith(3, expect.any(Number));
  loader.finish();
});

it('cancels hung downloads and releases the loader instead of waiting forever', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    (_: string, { signal }: RequestInit) =>
      new Promise((_, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('cancelled')));
      }),
  );
  const loader = createStartupDownloads(vi.fn());
  const result = expect(loader.request('/stalled.glb')).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(46_000);
  await result;
  loader.finish();
  expect(vi.getTimerCount()).toBe(0);
});

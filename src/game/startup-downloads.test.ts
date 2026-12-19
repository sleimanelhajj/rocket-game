import { createStartupDownloads } from './startup-downloads';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each(['idle', 'batch'])(
  'feeds bytes before EOF and handles %s cancellation during decode',
  async (reason) => {
    vi.useFakeTimers();
    const report = vi.fn();
    let abort!: AbortSignal;
    vi.stubGlobal('fetch', async (_: string, { signal }: RequestInit) => {
      abort = signal!;
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(Uint8Array.of(31, 139));
            abort.addEventListener('abort', () => controller.error(abort.reason));
          },
        }),
      );
    });
    const loader = createStartupDownloads(report);
    const first = vi.fn();
    const result = loader.stream('/contact.gzbin', async (response) => {
      const reader = response.body!.getReader();
      first((await reader.read()).value);
      return reader.read();
    });
    const failure = expect(result).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(1);
    expect(first).toHaveBeenCalledWith(Uint8Array.of(31, 139));
    expect(report).toHaveBeenLastCalledWith(2, 0);
    expect(abort.aborted).toBe(false);
    if (reason === 'batch') loader.finish();
    else await vi.advanceTimersByTimeAsync(15_000);
    await failure;
    loader.finish();
    expect(vi.getTimerCount()).toBe(0);
  },
);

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

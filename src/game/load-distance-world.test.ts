import { ENVIRONMENT_CONFIG } from '@/config/environment';
import { createDistanceWorld } from '@/sim/world/distance-world';
import { createIslandWorld } from '@/sim/world/island-world';
import { loadDistanceWorld } from './load-distance-world';

const base = createIslandWorld({ ...ENVIRONMENT_CONFIG, cellsPerSide: 32 });
const { heights, verticesPerSide } = base.heightfield;
const masks = {
  verticesPerSide,
  flow: new Float32Array(heights.length).fill(0.4),
  deposit: new Float32Array(heights.length),
};

class WorkerDouble {
  onmessage?: (event: { data: unknown }) => void;
  onmessageerror?: () => void;
  onerror?: (event: { preventDefault(): void }) => void;
  postMessage = vi.fn((data: unknown, options?: StructuredSerializeOptions) =>
    structuredClone(data, options),
  );
  terminate = vi.fn();
}

let worker: WorkerDouble;
beforeEach(() => {
  vi.useFakeTimers();
  worker = new WorkerDouble();
  vi.stubGlobal(
    'Worker',
    vi.fn(function () {
      return worker;
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('runs the worker entry point, transfers the exact result and leaves Play usable', async () => {
  const scope = {
    onmessage: undefined as ((event: { data: unknown }) => void) | undefined,
    postMessage: vi.fn((data: Float32Array, options: StructuredSerializeOptions) =>
      structuredClone(data, options),
    ),
  };
  vi.stubGlobal('self', scope);
  await import('./distance-relief.worker');
  const expectedHeights = heights.slice();
  const expectedFlow = masks.flow.slice();
  for (const world of [base, { ...base, masks }]) {
    worker = new WorkerDouble();
    const expected = createDistanceWorld(world);
    const loading = loadDistanceWorld(world);
    expect(Worker).toHaveBeenLastCalledWith(expect.any(URL), expect.objectContaining({ type: 'module' }));
    const request = worker.postMessage.mock.results[0]!.value;
    expect(request.masks).toEqual(world.masks ? { flow: masks.flow } : null);
    expect(heights).toEqual(expectedHeights);
    expect(masks.flow).toEqual(expectedFlow);
    scope.onmessage!({ data: request });
    const reply = scope.postMessage.mock.results.at(-1)!.value;
    expect(scope.postMessage.mock.lastCall![0].byteLength).toBe(0);
    worker.onmessage!({ data: reply });
    const wide = await loading;
    expect(wide.halfExtent).toBe(world.halfExtent * 6.75);
    expect(wide.heightfield.cellSizeM).toBe(world.heightfield.cellSizeM * 6.75);
    expect(wide.heightfield.heights).toBe(reply);
    expect(wide.heightfield).toEqual(expected.heightfield);
    expect(wide.masks).toBe(world.masks);
    expect(wide.groundHeightAt(3000, -500)).toBe(expected.groundHeightAt(3000, -500));
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  }
});

it('uses the same relief when worker construction is blocked', async () => {
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        throw new Error('blocked');
      }
    },
  );
  expect((await loadDistanceWorld(base)).heightfield).toEqual(createDistanceWorld(base).heightfield);
  expect(vi.getTimerCount()).toBe(0);
});

it.each(['send', 'error', 'messageerror', 'length', 'type', 'timeout'])(
  'terminates and falls back to identical terrain on %s failure',
  async (failure) => {
    if (failure === 'send')
      worker.postMessage.mockImplementation(() => {
        throw new Error('clone failed');
      });
    const loading = loadDistanceWorld(base);
    if (failure === 'error') worker.onerror!({ preventDefault: vi.fn() });
    if (failure === 'messageerror') worker.onmessageerror!();
    if (failure === 'length') worker.onmessage!({ data: new Float32Array(1) });
    if (failure === 'type') worker.onmessage!({ data: new Uint32Array(heights.length) });
    if (failure === 'timeout') await vi.advanceTimersByTimeAsync(5000);
    expect((await loading).heightfield).toEqual(createDistanceWorld(base).heightfield);
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  },
);

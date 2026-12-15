// @vitest-environment jsdom
import { getGraphicsSettings } from '@/config/graphics';
import { createRenderContext } from './render-context';

const init = vi.fn<() => Promise<void>>();
const instances: { forceWebGL: boolean; antialias: boolean; powerPreference?: string; dispose: () => void }[] = [];
vi.mock('three/webgpu', async (importOriginal) => ({
  ...(await importOriginal<typeof import('three/webgpu')>()),
  WebGPURenderer: class {
    shadowMap = {};
    domElement = document.createElement('canvas');
    backend;
    init = init;
    dispose = vi.fn();
    setAnimationLoop = vi.fn();
    setDrawingBufferSize = vi.fn();
    constructor(options: (typeof instances)[number]) {
      this.backend = { isWebGPUBackend: !options.forceWebGL };
      instances.push({ ...options, dispose: this.dispose });
    }
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  });
  instances.length = 0;
  init.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const graphics = getGraphicsSettings('high');
const stall = () => new Promise<void>(() => {});

it('keeps a successful WebGPU renderer and clears its deadline', async () => {
  const ctx = await createRenderContext(document.createElement('div'), graphics);
  expect(ctx.backend).toBe('webgpu');
  expect(vi.getTimerCount()).toBe(0);
  expect(instances).toHaveLength(1);
  ctx.dispose();
});

it('retries a stalled renderer on WebGL2 and releases late results without attaching a second canvas', async () => {
  let finish!: () => void;
  init.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
  const parent = document.createElement('div');
  const startup = createRenderContext(parent, graphics, { powerPreference: 'low-power' });
  await vi.advanceTimersByTimeAsync(5000);
  expect(instances).toHaveLength(2);
  expect(instances[1]).toMatchObject({ forceWebGL: true, antialias: graphics.antialias, powerPreference: 'low-power' });
  const ctx = await startup;
  expect(ctx.backend).toBe('webgl2');
  expect(instances[0]!.dispose).not.toHaveBeenCalled();
  finish();
  await vi.advanceTimersByTimeAsync(0);
  expect(instances[0]!.dispose).toHaveBeenCalledOnce();
  expect(instances[1]!.dispose).not.toHaveBeenCalled();
  expect(parent.childElementCount).toBe(1);
  expect(parent.firstElementChild).toBe(ctx.renderer.domElement);
  ctx.dispose();
});

it.each([true, false])('reports a bounded WebGL2 timeout with forceWebGL=%s', async (forceWebGL) => {
  init.mockImplementation(stall);
  const parent = document.createElement('div');
  const failed = expect(createRenderContext(parent, graphics, { forceWebGL })).rejects.toThrow(/WebGL2.*timed out/);
  await vi.advanceTimersByTimeAsync(10000);
  expect(instances).toHaveLength(forceWebGL ? 1 : 2);
  expect(vi.getTimerCount()).toBe(0);
  expect(parent.childElementCount).toBe(0);
  await failed;
});

// @vitest-environment jsdom
import { getGraphicsSettings } from '@/config/graphics';
import { createRenderContext } from './render-context';

vi.mock('three/webgpu', async (importOriginal) => ({
  ...(await importOriginal<typeof import('three/webgpu')>()),
  WebGPURenderer: class {
    backend = { isWebGPUBackend: true };
    shadowMap = {};
    domElement = document.createElement('canvas');
    ratio = 1;
    init = vi.fn();
    dispose = vi.fn();
    setAnimationLoop = vi.fn();
    getPixelRatio = () => this.ratio;
    setPixelRatio = (ratio: number) => (this.ratio = ratio);
    setDrawingBufferSize = vi.fn((_width: number, _height: number, ratio: number) => this.setPixelRatio(ratio));
  },
}));

afterEach(() => vi.unstubAllGlobals());

async function setup() {
  vi.stubGlobal('devicePixelRatio', 1.5);
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  });
  const parent = document.createElement('div');
  Object.defineProperties(parent, { clientWidth: { value: 1280 }, clientHeight: { value: 720 } });
  return createRenderContext(parent, getGraphicsSettings('high'));
}

it('does not overwrite the benchmark pixel ratio on a duplicate resize event', async () => {
  const ctx = await setup();
  try {
    expect(ctx.renderer.getPixelRatio()).toBe(1.5);
    ctx.renderer.setPixelRatio(1);
    window.dispatchEvent(new Event('resize'));
    expect(ctx.renderer.getPixelRatio()).toBe(1);
    expect(ctx.renderer.setDrawingBufferSize).toHaveBeenCalledOnce();
  } finally {
    ctx.dispose();
  }
});

it('resizes only the buffer under load and immediately honors a fixed-resolution override', async () => {
  const ctx = await setup();
  try {
    const resized = vi.fn();
    ctx.onResize(resized);
    const slow = () => {
      for (let i = 0; i < 36; i++) ctx.updateResolution(1 / 30, true);
    };
    slow();
    expect(ctx.renderer.getPixelRatio()).toBeCloseTo(1.35);
    expect(ctx.renderer.setDrawingBufferSize).toHaveBeenCalledTimes(2);
    expect(ctx.renderer.domElement.style.width).toBe('100%');
    expect(resized).toHaveBeenCalledOnce();
    ctx.setQuality(getGraphicsSettings('high', { adaptiveResolution: false }));
    expect(ctx.renderer.getPixelRatio()).toBe(1.5);
    slow();
    expect(ctx.renderer.getPixelRatio()).toBe(1.5);
    vi.stubGlobal('devicePixelRatio', 1.25);
    window.dispatchEvent(new Event('resize'));
    expect(ctx.renderer.getPixelRatio()).toBe(1.25);
  } finally {
    ctx.dispose();
  }
});

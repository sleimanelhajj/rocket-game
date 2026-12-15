import {
  ACESFilmicToneMapping,
  Material,
  Mesh,
  PCFShadowMap,
  SRGBColorSpace,
  Scene,
  WebGPURenderer,
} from 'three/webgpu';
import { bufferRatio, type GraphicsQualitySettings } from '@/config/graphics';
import { shouldForceWebGL } from './backend-flags';
import { AdaptiveResolution } from './adaptive-resolution';

/** Renderer bootstrap. Spec: docs/specs/renderer.md */

export type RenderBackend = 'webgpu' | 'webgl2';
export type ResizeListener = (widthPx: number, heightPx: number) => void;

export interface RenderContextOptions {
  /** Force the WebGL2 backend. Defaults to the `?webgl=1` URL flag. */
  readonly forceWebGL?: boolean;
  readonly powerPreference?: 'low-power';
}

export interface RenderContext {
  readonly renderer: WebGPURenderer;
  readonly scene: Scene;
  readonly backend: RenderBackend;
  /** Applies pixel ratio and shadow-map toggle. `antialias` needs a new context. */
  setQuality(settings: GraphicsQualitySettings): void;
  updateResolution(frameS: number, flying: boolean): void;
  /** Called immediately with the current size, then on every resize. Returns an unsubscribe function. */
  onResize(listener: ResizeListener): () => void;
  size(): { readonly width: number; readonly height: number };
  dispose(): void;
}

function detectBackend(renderer: WebGPURenderer): RenderBackend {
  const backend = renderer.backend as { isWebGPUBackend?: boolean };
  return backend.isWebGPUBackend === true ? 'webgpu' : 'webgl2';
}

/** Forces materials to rebuild their pipelines (needed after toggling the shadow map). */
function invalidateMaterials(scene: Scene): void {
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    const mats: Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) m.needsUpdate = true;
  });
}

const INIT_TIMEOUT_MS = 5000;

async function initRenderer(
  antialias: boolean,
  forceWebGL: boolean,
  powerPreference?: RenderContextOptions['powerPreference'],
): Promise<WebGPURenderer> {
  const renderer = new WebGPURenderer({ antialias, forceWebGL, powerPreference });
  const ready = Promise.resolve(renderer.init()).then(() => renderer);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), INIT_TIMEOUT_MS);
    });
    if (await Promise.race([ready, timeout])) return renderer;
  } finally {
    clearTimeout(timer);
  }

  // Three handles backend rejection itself. A pending adapter request cannot be cancelled.
  void ready.then(() => renderer.dispose()).catch(() => {});
  if (forceWebGL) throw new Error('WebGL2 initialization timed out. Please retry or check hardware acceleration.');
  return initRenderer(antialias, true, powerPreference);
}

export async function createRenderContext(
  canvasParent: HTMLElement,
  graphics: GraphicsQualitySettings,
  options: RenderContextOptions = {},
): Promise<RenderContext> {
  const forceWebGL = options.forceWebGL ?? shouldForceWebGL(window.location.search);
  const renderer = await initRenderer(graphics.antialias, forceWebGL, options.powerPreference);

  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.enabled = graphics.shadows;
  const adaptive = new AdaptiveResolution();
  let maxRatio = 1;
  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.touchAction = 'none';
  canvasParent.appendChild(canvas);

  const scene = new Scene();
  const listeners = new Set<ResizeListener>();
  let current = graphics;
  let width = 0;
  let height = 0;

  const applySize = (): void => {
    const w = Math.max(1, canvasParent.clientWidth);
    const h = Math.max(1, canvasParent.clientHeight);
    const cap = bufferRatio(window.devicePixelRatio, current, w, h);
    // The observer also reports the initial size after the first render.
    if (width === w && height === h && maxRatio === cap) return;
    width = w;
    height = h;
    maxRatio = cap;
    adaptive.reset();
    renderer.setDrawingBufferSize(width, height, maxRatio);
    for (const l of listeners) l(width, height);
  };
  const observer = new ResizeObserver(applySize);
  observer.observe(canvasParent);
  window.addEventListener('resize', applySize);
  applySize();

  return {
    renderer,
    scene,
    backend: detectBackend(renderer),
    setQuality(settings) {
      if (settings.shadows !== current.shadows) {
        renderer.shadowMap.enabled = settings.shadows;
        invalidateMaterials(scene);
      }
      current = settings;
      adaptive.reset();
      applySize();
      if (renderer.getPixelRatio() !== maxRatio) renderer.setDrawingBufferSize(width, height, maxRatio);
    },
    updateResolution(frameS, flying) {
      // Keep the previous budget across an impact, replay or retry. Menus can recover
      // the native cap, but never feed deliberately paced frames into the controller.
      const scale = adaptive.update(frameS, flying && current.adaptiveResolution);
      const ratio = maxRatio * Math.max(current.tier === 'low' ? 0.9 : 0.8, scale);
      if (ratio !== renderer.getPixelRatio()) renderer.setDrawingBufferSize(width, height, ratio);
    },
    onResize(listener) {
      listeners.add(listener);
      listener(width, height);
      return () => listeners.delete(listener);
    },
    size: () => ({ width, height }),
    dispose() {
      void renderer.setAnimationLoop(null);
      observer.disconnect();
      window.removeEventListener('resize', applySize);
      listeners.clear();
      canvas.remove();
      renderer.dispose();
    },
  };
}

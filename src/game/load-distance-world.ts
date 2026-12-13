import { createDistanceWorld } from '@/sim/world/distance-world';
import type { DistanceReliefSource } from '@/sim/world/distance-relief';
import type { SandboxWorld } from '@/sim/world/sandbox-world';

const TIMEOUT_MS = 5000;

async function loadHeights({ heightfield, launchPad, seaLevel, seed, masks }: SandboxWorld) {
  const worker = new Worker(new URL('./distance-relief.worker.ts', import.meta.url), { type: 'module' });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<Float32Array>((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Terrain worker timed out')), TIMEOUT_MS);
      worker.onerror = (event) => {
        event.preventDefault();
        reject(event.error);
      };
      worker.onmessageerror = reject;
      worker.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (data instanceof Float32Array && data.length === heightfield.heights.length) resolve(data);
        else reject(new Error('Invalid terrain worker result'));
      };
      // Keep Play's buffers attached. The deposit mask and ground query stay on this thread.
      const source: DistanceReliefSource = {
        heightfield,
        launchPad,
        seaLevel,
        seed,
        masks: masks && { flow: masks.flow },
      };
      worker.postMessage(source);
    });
  } finally {
    clearTimeout(timeout);
    worker.terminate();
  }
}

/** Missing or failed worker jobs use the synchronous generator. Spec: terrain-authoring.md §2.1. */
export async function loadDistanceWorld(world: SandboxWorld): Promise<SandboxWorld> {
  const heights = await loadHeights(world).catch(() => undefined);
  return createDistanceWorld(world, heights);
}

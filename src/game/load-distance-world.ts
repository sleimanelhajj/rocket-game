import { createDistanceWorld } from '@/sim/world/distance-world';
import type { DistanceReliefSource } from '@/sim/world/distance-relief';
import type { IslandWorld } from '@/sim/world/island-world';

const TIMEOUT_MS = 5000;

type Terrain = IslandWorld | Promise<IslandWorld>;

async function loadHeights(terrain: Terrain) {
  const worker = new Worker(new URL('./distance-relief.worker.ts', import.meta.url), { type: 'module' });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    // Fetch the worker module while the contact stream is still decoding.
    let failed = false;
    worker.onerror = (event) => {
      event.preventDefault();
      failed = true;
    };
    const { heightfield, launchPad, seaLevel, seed, masks } =
      terrain instanceof Promise ? await terrain : terrain;
    if (failed) return undefined;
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
      // Keep the base buffers attached. The deposit mask and ground query stay on this thread.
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
export async function loadDistanceWorld(world: Terrain): Promise<IslandWorld> {
  const heights = await loadHeights(world).catch(() => undefined);
  return createDistanceWorld(await world, heights);
}

import { createWorldFromHeightmap, parseHeightmapAsset, type HeightmapMeta, type IslandWorld } from '@/sim';
import { loadTerrainWorld } from './load-terrain';
import { assetUrl } from '@/core/runtime-assets';
import type { createStartupDownloads } from './startup-downloads';

const island = '/assets/terrain/island-01-';
const radii = [-1, 80, 220, 420, Infinity] as const;

// Deposit is visual only. Flow and every height sample are required for exact Distance Run contacts.
export function applySurface(world: IslandWorld, bytes: Uint8Array, band: number) {
  const { masks, launchPad, heightfield } = world;
  if (!masks) return;
  const { verticesPerSide: n, cellSizeM, halfExtentM } = heightfield;
  const x = Math.round((launchPad.x + halfExtentM) / cellSizeM);
  const z = Math.round((launchPad.z + halfExtentM) / cellSizeM);
  const min = radii[band]!,
    max = radii[band + 1]!;
  const side = (p: number, radius: number) =>
    radius < 0 ? 0 : Math.min(n - 1, p + radius) - Math.max(0, p - radius) + 1;
  const area = (r: number) => side(x, r) * side(z, r);
  if (bytes.length !== area(max) - area(min)) throw new Error('Invalid island surface patch');
  let offset = 0;
  for (let j = Math.max(0, z - max); j <= Math.min(n - 1, z + max); j++) {
    for (let i = Math.max(0, x - max); i <= Math.min(n - 1, x + max); i++) {
      if (Math.max(Math.abs(i - x), Math.abs(j - z)) > min) masks.deposit[j * n + i] = bytes[offset++]! / 255;
    }
  }
}

export function unpackContact(data: Uint8Array) {
  const header = 4 + new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(data.subarray(4, header))) as HeightmapMeta;
  const n = meta.verticesPerSide,
    count = n * n;
  if (header + count * 3 > data.length) throw new Error('Incomplete contact data');
  const samples = new Uint16Array(count);
  const flow = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const zig = data[header + k]! | (data[header + count + k]! << 8);
    samples[k] =
      ((zig >>> 1) ^ -(zig & 1)) + (samples[k - 1] ?? 0) + (samples[k - n] ?? 0) - (samples[k - n - 1] ?? 0);
    flow[k] = data[header + count * 2 + k]! / 255;
  }
  const world = createWorldFromHeightmap(meta, parseHeightmapAsset(meta, samples.buffer), {
    verticesPerSide: n,
    flow,
    deposit: new Float32Array(count),
  });
  applySurface(world, data.subarray(header + count * 3), 0);
  return world;
}

async function inflate(file: Response) {
  if (!file.ok || !file.body) throw new Error('Island data unavailable');
  const raw = file.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(raw).arrayBuffer());
}

export async function loadIsland({ request, stream }: ReturnType<typeof createStartupDownloads>) {
  if (typeof DecompressionStream !== 'undefined') {
    try {
      const world = unpackContact(await stream(island + 'contact.gzbin', inflate));
      return { world, streamed: true };
    } catch (error) {
      console.warn('Using original island files', error);
    }
  }
  return { world: await loadTerrainWorld(request), streamed: false };
}

// Request the next annulus only after the previous one. Failed outer layers leave the
// current material and every physical contact intact. Never hold a frame on network IO.
export async function loadOuterSurfaces(world: IslandWorld, signal: AbortSignal) {
  const queue = [1, 2, 3];
  for (let i = 0; i < queue.length; i++) {
    if (signal.aborted) return;
    const band = queue[i]!;
    try {
      const timeout = AbortSignal.timeout(i < 3 ? 12000 : 45000);
      const response = await fetch(assetUrl(island + 'surface-' + band + '.gzbin'), {
        signal: AbortSignal.any([signal, timeout]),
        priority: 'low',
      });
      if (response.status === 404) continue;
      const bytes = await inflate(response);
      if (!signal.aborted) applySurface(world, bytes, band);
    } catch {
      // A slow first request must not starve the other bands. Retry once after them.
      if (i < 3 && !signal.aborted) queue.push(band);
    }
  }
}

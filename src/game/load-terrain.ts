/**
 * Loads the Blender-authored island (terrain-authoring.md); falls back to the procedural island on any failure.
 */
import { packedResponse } from '@/core/packed-asset';
import { assetUrl } from '@/core/runtime-assets';
import {
  createIslandWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
  type IslandWorld,
  type TerrainMasks,
  type TerrainMasksMeta,
} from '@/sim';

export const TERRAIN_ASSET = Object.freeze({
  metaUrl: '/assets/terrain/island-01.json',
  dataUrl: '/assets/terrain/island-01.u16',
});

interface FetchResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
}
export type FetchFn = (url: string) => Promise<FetchResponse>;

async function get(fetchFn: FetchFn, url: string): Promise<FetchResponse> {
  const r = await fetchFn(url);
  if (!r.ok) throw new Error(`terrain: ${url} → HTTP ${r.status}`);
  return r;
}

export async function loadTerrainWorld(
  fetchFn: FetchFn = async (url) => {
    if (import.meta.env.PROD && (url.endsWith('.u16') || url.endsWith('.u8'))) {
      const response = await packedResponse(url);
      if (response) return response;
    }
    return fetch(assetUrl(url));
  },
  onFallback: (err: unknown) => void = (err) => console.warn('Using procedural terrain:', err),
): Promise<IslandWorld> {
  try {
    const metadata = get(fetchFn, TERRAIN_ASSET.metaUrl).then((r) => r.json() as Promise<HeightmapMeta>);
    const [meta, bytes, masks] = await Promise.all([
      metadata,
      get(fetchFn, TERRAIN_ASSET.dataUrl).then((r) => r.arrayBuffer()),
      metadata.then((m) => (m.masks ? loadMasks(fetchFn, m.masks, m.verticesPerSide) : null)),
    ]);
    const heightfield = parseHeightmapAsset(meta, bytes);
    return createWorldFromHeightmap(meta, heightfield, masks);
  } catch (err) {
    onFallback(err);
    return createIslandWorld();
  }
}

/** Erosion masks are optional shading data: failure only disables them (terrain-erosion.md §2). */
async function loadMasks(fetchFn: FetchFn, meta: TerrainMasksMeta, verticesPerSide: number): Promise<TerrainMasks | null> {
  const url = TERRAIN_ASSET.metaUrl.slice(0, TERRAIN_ASSET.metaUrl.lastIndexOf('/') + 1) + meta.file;
  try {
    return parseTerrainMasks(meta, verticesPerSide, await (await get(fetchFn, url)).arrayBuffer());
  } catch (err) {
    console.warn('Terrain erosion masks unavailable:', err);
    return null;
  }
}

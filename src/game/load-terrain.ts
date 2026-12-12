/**
 * Loads the Blender-authored island (terrain-authoring.md); falls back to the procedural island on any failure.
 */
import {
  createSandboxWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
  type SandboxWorld,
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
  fetchFn: FetchFn = (url) => fetch(url),
  onFallback: (err: unknown) => void = (err) => console.warn('Using procedural terrain:', err),
): Promise<SandboxWorld> {
  try {
    const [metaRes, dataRes] = await Promise.all([get(fetchFn, TERRAIN_ASSET.metaUrl), get(fetchFn, TERRAIN_ASSET.dataUrl)]);
    const meta = (await metaRes.json()) as HeightmapMeta;
    const heightfield = parseHeightmapAsset(meta, await dataRes.arrayBuffer());
    const masks = meta.masks ? await loadMasks(fetchFn, meta.masks, heightfield.verticesPerSide) : null;
    return createWorldFromHeightmap(meta, heightfield, masks);
  } catch (err) {
    onFallback(err);
    return createSandboxWorld();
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

import type { QualityTier } from '@/config/graphics';

// Vite supplies the actual per-file URLs, including optional development variants.
export type AssetManifest = Record<string, { original: string; high?: string; medium?: string }>;
declare const __RUNTIME_ASSETS__: AssetManifest;
const manifest = typeof __RUNTIME_ASSETS__ === 'undefined' ? {} : __RUNTIME_ASSETS__;
let tier: QualityTier = 'high';

export function setAssetTier(value: QualityTier) {
  tier = value;
}

export function resolveAsset(url: string, base: string, assets: AssetManifest, quality: QualityTier) {
  const prefix = base + 'assets/';
  const file = url.startsWith(prefix)
    ? url.slice(prefix.length)
    : url.startsWith('/assets/')
      ? url.slice(8)
      : '';
  const entry = assets[file];
  // Embedded glTF images use blob: URLs. Previously resolved URLs also pass straight through.
  if (!entry) {
    // A failed pack has already been retried. Let the caller use its placeholder
    // instead of requesting a nonexistent raw copy at the host root.
    if (assets[file + '.pack']) throw Error('Unavailable packed asset: ' + file);
    return url;
  }
  const variant =
    quality === 'ultra' ? undefined : quality === 'high' ? entry.high : (entry.medium ?? entry.high);
  return prefix + (variant ?? entry.original);
}

export function assetUrl(url: string) {
  return resolveAsset(url, import.meta.env.BASE_URL, manifest, tier);
}

// Cached responses may all finish on the same task. Give the last batch a paint
// and a short upload window before admitting another optional decode. The queue
// advances independently of request completion so one failed server cannot block it.
export function detailQueue(schedule: (next: () => void) => void) {
  const waiting: { priority: number; heavy: boolean; terrain: boolean; run: () => void }[] = [];
  let open = false;
  let pending = false;
  let flying = false;
  let starterOnly = false;
  const eligible = (job: (typeof waiting)[number]) =>
    (!flying || !job.heavy) && (!starterOnly || !job.terrain);
  function dispatch() {
    if (!open || pending || !waiting.some(eligible)) return;
    pending = true;
    schedule(() => {
      pending = false;
      waiting.sort((a, b) => a.priority - b.priority);
      const next = waiting.findIndex(eligible);
      if (next !== -1) waiting.splice(next, 1)[0]!.run();
      dispatch();
    });
  }
  return {
    release(holdTerrain = false) {
      starterOnly = holdTerrain;
      open = true;
      dispatch();
    },
    inFlight(active: boolean) {
      if (active === flying) return;
      flying = active;
      dispatch();
    },
    request(priority: number, heavy = false, terrain = false) {
      return new Promise<void>((run) => {
        waiting.push({ priority, heavy, terrain, run });
        dispatch();
      });
    },
  };
}

const details = detailQueue((next) => {
  requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(next), 80));
});
export const assetDetailsReady = (priority = 2, heavy = false) =>
  import.meta.env.PROD ? details.request(priority, heavy) : Promise.resolve();
export const terrainDetailReady = () =>
  import.meta.env.PROD ? details.request(3, false, true) : Promise.resolve();
export const releaseAssetDetails = (holdTerrain = false) => details.release(holdTerrain);

export const setStreamingFlight = details.inFlight;

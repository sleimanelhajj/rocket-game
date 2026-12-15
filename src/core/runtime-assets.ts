import type { QualityTier } from '@/config/graphics';

// Vite supplies the actual per-file URLs, including raw fallbacks and compressed variants.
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
  if (!entry) return url;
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
  const waiting: { priority: number; run: () => void }[] = [];
  let open = false;
  let pending = false;
  function dispatch() {
    if (!open || pending || !waiting.length) return;
    pending = true;
    schedule(() => {
      pending = false;
      waiting.sort((a,b) => a.priority - b.priority);
      waiting.shift()!.run();
      dispatch();
    });
  }
  return {
    release() {
      open = true;
      dispatch();
    },
    request(priority: number) {
      return new Promise<void>((run) => {
        waiting.push({ priority, run });
        dispatch();
      });
    },
  };
}

const details = detailQueue((next) => {
  requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(next), 80));
});
export const assetDetailsReady = (priority = 2) => import.meta.env.PROD
  ? details.request(priority)
  : Promise.resolve();
export const releaseAssetDetails = () => details.release();

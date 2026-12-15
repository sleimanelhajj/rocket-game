/** Playback for the local volume bake in assets-src/textures/impact/bake.mjs. */
import { DataTexture, LinearFilter, Texture } from 'three/webgpu';
import { uniform, uniformTexture } from 'three/tsl';
import { assetDetailsReady, assetUrl } from '@/core/runtime-assets';

export const PLUME_COLUMNS = 16;
const CLIP_FRAMES = 64;
const CLIPS = 4;

/** Rush through early rolls and let the last folds linger through the end of the shot. */
export function plumeFrame(t: number, seed: number) {
  const clip = Math.min(CLIPS - 1, Math.floor(seed * CLIPS));
  const phase = (seed * 37) % 1;
  const rate = 0.69 + ((seed * 79) % 1) * 0.45;
  const local = 8 * phase + 55 * (1 - Math.exp(-Math.max(0, t) * rate));
  return clip * CLIP_FRAMES + Math.min(CLIP_FRAMES - 1, local);
}

export function createPlumeAtlas() {
  const active = uniform(0);
  // Both frame samples share one binding. WebGPU can't resize an uploaded texture.
  const pixel = new DataTexture(new Uint8Array(4), 1, 1);
  pixel.needsUpdate = true;
  const sheet = uniformTexture(pixel);
  let disposed = false;

  async function load() {
    if (typeof document === 'undefined') return;
    try {
      if (import.meta.env.PROD) await assetDetailsReady();
      if (disposed) return;
      const url = import.meta.env.BASE_URL + 'assets/textures/impact/plumes.webp';
      const file = await fetch(assetUrl(url), { priority: 'low' });
      if (!file.ok || disposed) return;
      const image = await createImageBitmap(await file.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      if (disposed) return image.close();
      const atlas = new Texture(image);
      atlas.addEventListener('dispose', () => image.close());
      atlas.name = 'plume-density-light-fire';
      // Packed linear data. The first cell occupies the top left of the image.
      atlas.flipY = false;
      // Keep adjacent flipbook cells out of the footprint at small sizes.
      atlas.generateMipmaps = false;
      atlas.minFilter = LinearFilter;
      atlas.needsUpdate = true;
      sheet.value = atlas;
    } catch {
      // A failed request or decode leaves the seeded procedural fallback available.
    }
  }

  return {
    sheet,
    active,
    ready: load(),
    start() {
      // A late decode or missing file must never swap art midway through a paused effect.
      active.value = sheet.value === pixel ? 0 : 1;
    },
    dispose() {
      disposed = true;
      if (sheet.value !== pixel) sheet.value.dispose();
      pixel.dispose();
    },
  };
}

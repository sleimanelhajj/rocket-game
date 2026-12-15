/** Playback for the local volume bake in assets-src/textures/impact/bake.mjs. */
import { ImageLoader, Texture } from 'three/webgpu';
import { uniform } from 'three/tsl';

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
  const sheet = new Texture();
  const ready =
    typeof document === 'undefined'
      ? Promise.resolve()
      : new ImageLoader().loadAsync(import.meta.env.BASE_URL + 'assets/textures/impact/plumes.png').then(
          (image) => {
            sheet.image = image;
            sheet.needsUpdate = true;
          },
          () => {
            // On failure the shader keeps using its seeded procedural fallback.
          },
        );
  sheet.name = 'plume-density-light-fire';
  // Packed linear data. The first cell occupies the top left of the image.
  sheet.flipY = false;
  return {
    sheet,
    active,
    ready,
    start() {
      // A late decode or missing file must never swap art midway through a paused effect.
      active.value = sheet.image ? 1 : 0;
    },
  };
}

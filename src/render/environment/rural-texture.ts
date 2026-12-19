import type { Texture } from 'three/webgpu';
import { assetDetailsReady } from '@/core/runtime-assets';

/** A loaded HTML image may still require a synchronous WebP decode on the first draw. */
export async function prepareRuralTexture(
  texture: Texture<HTMLImageElement | ImageBitmap>,
  strip: boolean,
  apply: (texture: Texture) => void,
  slot = () => assetDetailsReady(3, true),
) {
  texture.flipY = strip;
  if (typeof createImageBitmap === 'function') {
    // Bitmap uploads ignore UNPACK_FLIP_Y on WebGL. Bake the same orientation for both backends.
    await slot();
    try {
      const image = await createImageBitmap(texture.image, {
        imageOrientation: strip ? 'flipY' : 'none',
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      });
      texture.image = image;
      texture.flipY = false;
      texture.addEventListener('dispose', () => image.close());
    } catch {
      // Image loading has already succeeded. Keep the standard Three.js upload.
    }
  }
  apply(texture);
}

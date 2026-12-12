/**
 * Mean luma of RGBA8 pixels (pure). Used once per terrain colour texture at load time so the shader's
 * macro variation can be normalised by a constant instead of an extra lowest-mip sample per pixel.
 * Spec: docs/specs/terrain-material.md §2.5.
 */
const FALLBACK_LUMA = 0.5;

export function meanLuma(rgba: ArrayLike<number>): number {
  const n = Math.floor(rgba.length / 4);
  if (n === 0) return FALLBACK_LUMA;
  let sum = 0;
  for (let k = 0; k < n; k++) sum += ((rgba[k * 4] ?? 0) + (rgba[k * 4 + 1] ?? 0) + (rgba[k * 4 + 2] ?? 0)) / 3;
  return sum / n / 255;
}

const SAMPLE_PX = 64;

/** Average luma of a loaded image (browser only); FALLBACK_LUMA if it can't be read. */
export function imageMeanLuma(image: unknown): number {
  try {
    if (typeof OffscreenCanvas === 'undefined' || !image) return FALLBACK_LUMA;
    const c = new OffscreenCanvas(SAMPLE_PX, SAMPLE_PX).getContext('2d');
    if (!c) return FALLBACK_LUMA;
    c.drawImage(image as CanvasImageSource, 0, 0, SAMPLE_PX, SAMPLE_PX);
    return meanLuma(c.getImageData(0, 0, SAMPLE_PX, SAMPLE_PX).data);
  } catch {
    return FALLBACK_LUMA;
  }
}

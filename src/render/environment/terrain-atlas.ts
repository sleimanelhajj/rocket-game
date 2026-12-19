import { assetDetailsReady, assetUrl, terrainDetailReady } from '@/core/runtime-assets';

/** Each data channel is stored in a separate opaque monochrome WebP panel.
 * This avoids losing normals and heights to chroma subsampling and alpha
 * premultiplication. The RGB albedo panel is already in sRGB. */
export async function imagePanels(
  url: string,
  width: number,
  height: number,
  signal?: AbortSignal,
  scale = 1,
) {
  const detail = !url.endsWith('starter.webp');
  if (detail) await (url.includes('cirques') ? assetDetailsReady(1) : terrainDetailReady());
  const response = await fetch(assetUrl(url), { signal, priority: detail ? 'low' : 'auto' });
  if (!response.ok) throw Error('Missing terrain scan: ' + url);
  const blob = await response.blob();
  // Several downloads can finish together. Budget canvas readbacks separately.
  if (detail) await assetDetailsReady(1, true);
  signal?.throwIfAborted();
  const image = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
  try {
    if (image.width !== width || image.height !== height) throw Error('Invalid terrain atlas: ' + url);
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw Error('Unable to decode terrain atlas');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    canvas.width = canvas.height = 1;
    return data;
  } finally {
    image.close();
  }
}

/** Destination layers keep the same dimensions throughout streaming. */
export function unpackScan(
  bytes: Uint8ClampedArray,
  tint: Uint8Array,
  detail: Uint8Array,
  targetSide: number,
  layer: number,
  starter = false,
) {
  const n = starter ? 128 : targetSide;
  const step = targetSide / n;
  const row = n * 3 * 4;
  const tile = n * row;
  const start = starter ? layer * tile * 2 : 0;
  let out = layer * targetSide * targetSide * 4;
  for (let y = 0; y < n; y++) {
    let pixel = start + y * row;
    const first = out;
    for (let x = 0; x < n; x++, pixel += 4) {
      const bottom = pixel + tile;
      for (let i = 0; i < step; i++) {
        tint[out] = bytes[pixel]!;
        tint[out + 1] = bytes[pixel + 1]!;
        tint[out + 2] = bytes[pixel + 2]!;
        tint[out + 3] = bytes[pixel + n * 4]!;
        detail[out] = bytes[pixel + n * 8]!;
        detail[out + 1] = bytes[bottom]!;
        detail[out + 2] = bytes[bottom + n * 4]!;
        detail[out + 3] = bytes[bottom + n * 8]!;
        out += 4;
      }
    }
    for (let j = 1; j < step; j++) {
      tint.copyWithin(out, first, first + targetSide * 4);
      detail.copyWithin(out, first, first + targetSide * 4);
      out += targetSide * 4;
    }
  }
}

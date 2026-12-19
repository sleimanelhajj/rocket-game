import { Texture } from 'three/webgpu';
import { prepareRuralTexture } from './rural-texture';
import { assetDetailsReady } from '@/core/runtime-assets';

vi.mock('@/core/runtime-assets', () => ({ assetDetailsReady: vi.fn().mockResolvedValue(undefined) }));

it('uses the queue that holds heavy texture work through flight', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ close: vi.fn() }));
  const image = new Texture({} as HTMLImageElement);
  await prepareRuralTexture(image, false, () => image.dispose());
  expect(assetDetailsReady).toHaveBeenCalledWith(3, true);
});

afterEach(() => vi.unstubAllGlobals());

it.each([true, false])('decodes outside the draw and bakes the correct road flip (%s)', async (road) => {
  const bitmap = { close: vi.fn() };
  const decode = vi.fn().mockResolvedValue(bitmap);
  vi.stubGlobal('createImageBitmap', decode);
  const source = {} as HTMLImageElement;
  const immediate = new Texture(source);
  const deliver = vi.fn();
  let next!: () => void;
  const slot = new Promise<void>((resolve) => {
    next = resolve;
  });
  const ready = prepareRuralTexture(immediate, road, deliver, () => slot);
  await Promise.resolve();
  expect(deliver).not.toHaveBeenCalled();
  next();
  await ready;
  expect(decode).toHaveBeenCalledWith(
    source,
    expect.objectContaining({
      imageOrientation: road ? 'flipY' : 'none',
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    }),
  );
  expect(immediate.image).toBe(bitmap);
  expect(immediate.flipY).toBe(false);
  expect(deliver).toHaveBeenCalledWith(immediate);
  immediate.dispose();
  expect(bitmap.close).toHaveBeenCalledOnce();
});

it('retains a working road scan if bitmap decoding fails', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('decode failed')));
  const image = {} as HTMLImageElement;
  const tex = new Texture(image);
  const deliver = vi.fn();
  await prepareRuralTexture(tex, true, deliver);
  expect(deliver).toHaveBeenCalledWith(tex);
  expect(tex.image).toBe(image);
  expect(tex.flipY).toBe(true);
});

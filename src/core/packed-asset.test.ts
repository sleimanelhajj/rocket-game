import { gzipSync } from 'node:zlib';
import { packedResponse } from './packed-asset';
it('streams a compressed response and falls back on failure or unsupported browsers', async () => {
  const response = await packedResponse('/map', async (url) => {
    expect(url).toBe('/map.pack');
    return new Response(new Uint8Array(gzipSync('terrain')));
  });
  expect(await response?.text()).toBe('terrain');
  expect(await packedResponse('/missing', async () => new Response(null, { status: 404 }))).toBeNull();
  expect(await packedResponse('/bad', async () => new Response('not gzip'))).toBeNull();
});

import { assetUrl } from './runtime-assets';

import { gunzipSync } from 'three/addons/libs/fflate.module.js';

/** Retry the same fingerprinted pack once, including incomplete and corrupt transfers. */
export async function packedResponse(url: string, request: (path: string) => Promise<Response> = fetch) {
  const path = assetUrl(url + '.pack');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const file = await request(path);
      if (!file.ok || !file.body) continue;
      if (typeof DecompressionStream === 'undefined') {
        const bytes = gunzipSync(new Uint8Array(await file.arrayBuffer()));
        return new Response(new Uint8Array(bytes));
      }
      const stream = file.body.pipeThrough(new DecompressionStream('gzip'));
      return new Response(await new Response(stream).arrayBuffer());
    } catch {
      // Network interruption or invalid compressed data.
    }
  }
  return null;
}

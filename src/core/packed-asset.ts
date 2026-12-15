import { assetUrl } from './runtime-assets';

/** Use native gzip for hosts that serve binary assets uncompressed. Raw files remain available. */
export async function packedResponse(url: string, request: (path: string) => Promise<Response> = fetch) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const file = await request(assetUrl(url + '.pack'));
    if (!file.ok || !file.body) return null;
    // Consume here so corrupt streams, partial downloads and HTML fallbacks all retry the raw URL.
    const bytes = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return new Response(bytes);
  } catch {
    return null;
  }
}

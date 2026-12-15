import { packedResponse } from '@/core/packed-asset';
import { assetUrl } from '@/core/runtime-assets';

// The contact field and two animated models share a deadline, including fallback requests.
// Give stalled transfers a short grace period and cap the whole batch, including GLB decode.
const IDLE_MS = 15_000;
const MAX_MS = 45_000;

export function createStartupDownloads(report: (bytes: number, completed: number) => void) {
  const batch = new AbortController();
  const limit = setTimeout(() => batch.abort(), MAX_MS);
  let bytes = 0;
  let completed = 0;
  let closed = false;

  async function request(path: string) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    batch.signal.throwIfAborted();
    batch.signal.addEventListener('abort', cancel);
    let idle: ReturnType<typeof setTimeout>;
    function activity() {
      clearTimeout(idle);
      idle = setTimeout(() => controller.abort(), IDLE_MS);
    }
    async function download(url: string) {
      activity();
      const response = await fetch(url, { signal: controller.signal, priority: 'high' });
      if (!response.ok || !response.body) return response;
      const length = Number(response.headers.get('content-length'));
      let offset = 0;
      const body = response.body.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, sink) {
            activity();
            offset += chunk.byteLength;
            bytes += chunk.byteLength;
            if (!closed) report(bytes, completed + (length ? Math.min(1, offset / length) : 0));
            sink.enqueue(chunk);
          },
        }),
      );
      // Keep the compressed stream live so native inflation overlaps the remaining network transfer.
      return new Response(body);
    }
    try {
      let response =
        import.meta.env.PROD && !path.endsWith('.json') && !path.endsWith('.gzbin')
          ? await packedResponse(path, download)
          : null;
      controller.signal.throwIfAborted();
      if (!response) {
        const raw = await download(assetUrl(path));
        response = raw.ok && raw.body ? new Response(await raw.arrayBuffer()) : raw;
      }
      completed++;
      if (!closed) report(bytes, completed);
      return response;
    } finally {
      clearTimeout(idle!);
      batch.signal.removeEventListener('abort', cancel);
    }
  }

  return {
    request,
    signal: batch.signal,
    finish() {
      closed = true;
      clearTimeout(limit);
      batch.abort();
    },
  };
}

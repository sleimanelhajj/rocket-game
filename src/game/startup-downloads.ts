import { packedResponse } from '@/core/packed-asset';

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

  async function transfer(path: string, controller: AbortController) {
    let idle: ReturnType<typeof setTimeout>;
    function activity() {
      clearTimeout(idle);
      idle = setTimeout(() => controller.abort(), IDLE_MS);
    }
    activity();
    try {
      const response = await fetch(path, { signal: controller.signal });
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
      return new Response(await new Response(body).arrayBuffer());
    } finally {
      clearTimeout(idle!);
    }
  }

  async function request(path: string) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    batch.signal.throwIfAborted();
    batch.signal.addEventListener('abort', cancel);
    const download = (url: string) => transfer(url, controller);
    try {
      const packed =
        import.meta.env.PROD && !path.endsWith('.json') && !path.endsWith('.gzbin') ? await packedResponse(path, download) : null;
      controller.signal.throwIfAborted();
      const response = packed ?? (await download(path));
      completed++;
      if (!closed) report(bytes, completed);
      return response;
    } finally {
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

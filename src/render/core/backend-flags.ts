/** URL query flag that forces the WebGL2 backend of WebGPURenderer. Spec: docs/specs/renderer.md §2.2 */
export const FORCE_WEBGL_PARAM = 'webgl';

/** True when the query string contains `webgl=1` or `webgl=true`. Pure; pass `location.search`. */
export function shouldForceWebGL(search: string): boolean {
  const value = new URLSearchParams(search).get(FORCE_WEBGL_PARAM);
  return value === '1' || value === 'true';
}

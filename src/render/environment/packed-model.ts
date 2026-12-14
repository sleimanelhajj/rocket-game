import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { packedResponse } from '@/core/packed-asset';
/** Self-contained Blender GLBs. Tests and development use the exact source file. */
export function loadModel(url: string) {
  const loader = new GLTFLoader();
  if (!import.meta.env.PROD) return loader.loadAsync(url);
  return packedResponse(url).then(async (data) =>
    data ? loader.parseAsync(await data.arrayBuffer(), '') : loader.loadAsync(url),
  );
}

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { packedResponse } from '@/core/packed-asset';
import { assetDetailsReady } from '@/core/runtime-assets';

/** Allow the preview through while the menu is being prepared. */
export function loadModel(url: string) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (!import.meta.env.PROD) return loader.loadAsync(url);
  const load = async () => {
    const data = await packedResponse(url);
    return data ? loader.parseAsync(await data.arrayBuffer(), '') : loader.loadAsync(url);
  };
  return url.endsWith('vegetation-preview.glb') ? load() : assetDetailsReady(url.endsWith('range-apron.glb') ? 0 : 2).then(load);
}

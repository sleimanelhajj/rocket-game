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
  if (url.endsWith('vegetation-preview.glb') || url.endsWith('vegetation-01.glb')) return load();
  // Village structures have solid contacts. Admit the geometry before the player reaches them.
  const heavy = url.endsWith('vegetation-02.glb');
  // Spread the two largest geometry swaps across terrain refinements.
  const priority = url.endsWith('range-apron.glb') ? 0 : url.endsWith('civilian-01.glb') ? 4 : 2;
  return assetDetailsReady(priority, heavy).then(load);
}

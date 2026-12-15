/** Node only. Load the shipped meshes and glTF material bindings without a DOM image decoder.
 * The browser review loads every texture through the unmodified loader.
 */
import { readFileSync } from 'node:fs';
import { Texture } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function readArtwork(path: string) {
  const loader = new GLTFLoader();
  loader.register(() => ({
    name: 'node-texture-placeholder',
    loadTexture: async () => new Texture(),
  }));
  const data = readFileSync('public/' + path);
  return loader.parseAsync(Uint8Array.from(data).buffer, '');
}

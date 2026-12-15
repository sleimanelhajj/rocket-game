import { assetDetailsReady } from '@/core/runtime-assets';
import { Mesh, MeshStandardMaterial, TextureLoader, type Object3D, type Texture } from 'three/webgpu';

// Meshes, progression layers and breakaway copies all share the template material.
// Use new texture objects so both GPU backends allocate the new resolution correctly.
export function refineHeroFinish(
  root: Object3D,
  load: (url: string) => Promise<Texture> = (url) => new TextureLoader().loadAsync(url),
) {
  const painted = new Set<MeshStandardMaterial>();
  root.traverse((part) => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial && part.material.map) {
      painted.add(part.material);
    }
  });
  let stopped = false;
  const installed = new Set<Texture>();
  const channels = {
    'base-color': ['map'],
    normal: ['normalMap'],
    orm: ['aoMap', 'roughnessMap', 'metalnessMap'],
  } as const;
  async function install(name: keyof typeof channels) {
    if (import.meta.env.PROD) await assetDetailsReady(4);
    if (stopped) return;
    const next = await load(import.meta.env.BASE_URL + 'assets/textures/wx17/' + name + '.webp');
    if (stopped) {
      next.dispose();
      return;
    }
    const previous = new Set<Texture>();
    for (const m of painted) {
      for (const key of channels[name]) {
        const old = m[key];
        if (!old) continue;
        previous.add(old);
        next.colorSpace = old.colorSpace;
        next.wrapS = old.wrapS;
        next.wrapT = old.wrapT;
        next.flipY = false;
        m[key] = next;
      }
      m.needsUpdate = true;
    }
    if (previous.size) installed.add(next);
    else next.dispose();
    for (const old of previous) old.dispose();
  }
  if (painted.size) {
    for (const name of ['base-color', 'normal', 'orm'] as const) {
      void install(name).catch(() => {
        /* Keep this channel's embedded map if the upgrade is offline. */
      });
    }
  }
  return () => {
    stopped = true;
    for (const t of installed) t.dispose();
    installed.clear();
  };
}

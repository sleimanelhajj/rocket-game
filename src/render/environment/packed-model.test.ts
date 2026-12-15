import { readFileSync } from 'node:fs';
import { Mesh } from 'three/webgpu';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

afterEach(() => vi.unstubAllGlobals());

it.each(['civilian-01', 'course-01', 'launcher-01', 'range-apron', 'vegetation-preview', 'vegetation-02'])(
  'preserves every primitive and shared index accessor in %s',
  async (name) => {
    // GLTFLoader builds materials in Node too. Alpha parity is checked by the offline texture encoder.
    vi.stubGlobal('self', globalThis);
    vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }));
    async function meshes(root: string) {
      const bytes = readFileSync(root + '/models/' + name + '.glb');
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
      const parts: Mesh[] = [];
      scene.traverse((node) => {
        if (node instanceof Mesh) parts.push(node);
      });
      return parts;
    }
    const [original, runtime] = await Promise.all([meshes('public/assets'), meshes('assets/runtime')]);
    expect(original.length).toBeGreaterThan(0);
    expect(runtime.map((part) => part.name)).toEqual(original.map((part) => part.name));
    let error = 0;
    for (const [i, part] of original.entries()) {
      const a = part.geometry;
      const b = runtime[i]!.geometry;
      expect(Buffer.from(a.index!.array.buffer).equals(Buffer.from(b.index!.array.buffer))).toBe(true);
      for (const key of Object.keys(a.attributes)) {
        const x = a.getAttribute(key);
        const y = b.getAttribute(key);
        expect(y.count).toBe(x.count);
        if (key !== 'normal') {
          expect(Buffer.from(x.array.buffer).equals(Buffer.from(y.array.buffer))).toBe(true);
          continue;
        }
        for (let j = 0; j < x.count; j++) {
          error = Math.max(
            error,
            Math.abs(x.getX(j) - y.getX(j)),
            Math.abs(x.getY(j) - y.getY(j)),
            Math.abs(x.getZ(j) - y.getZ(j)),
          );
        }
      }
    }
    expect(error).toBeLessThan(0.001);
  },
);

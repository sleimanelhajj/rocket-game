import { Mesh, type Object3D } from 'three/webgpu';

/** Compile the same objects and attachments used by the game without emitting, playing sound or scoring. */
export async function warmScene(groups: readonly Object3D[], compile: () => Promise<void>) {
  const restore: (() => void)[] = [];
  try {
    for (const root of groups)
      root.traverse((o) => {
        if (o instanceof Mesh) {
          const cull = o.frustumCulled,
            count = o.count;
          o.frustumCulled = false;
          // Three keys instanced pipelines on count > 1 even for a plain Mesh.
          if (count === 0) o.count = 2;
          restore.push(() => {
            o.frustumCulled = cull;
            o.count = count;
          });
        }
        if (!o.visible && (o instanceof Mesh || o.type === 'Group')) {
          o.visible = true;
          restore.push(() => {
            o.visible = false;
          });
        }
      });
    await compile();
  } finally {
    for (const undo of restore) undo();
  }
}

/** Put the launch site in the camera frustum before compiling the material passes. */
export function warmPad(
  pad: { frame(): void; terrain(): void; course(): void },
  groups: readonly Object3D[],
  compile: () => Promise<void>,
) {
  pad.frame();
  pad.terrain();
  pad.course();
  return warmScene(groups, compile);
}

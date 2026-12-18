import { MAX_LEVEL } from '@/config/progression';
import { Quaternion, Vector3, type PerspectiveCamera } from 'three/webgpu';

type Event = 'launch' | 'impact';
const cues = {
  launch: { duration: 0.28, pitch: 0.004, reach: 22 },
  impact: { duration: 0.48, pitch: 0.008, reach: 30 },
};

/** Last-mile presentation only. Undo the offset before any subsequent camera update. */
export function eventMotion(camera: PerspectiveCamera) {
  const source = new Vector3(),
    original = new Quaternion();
  let cue = cues.launch,
    elapsed = Infinity,
    changed = false;
  function restore() {
    if (changed) camera.quaternion.copy(original);
    changed = false;
  }
  return {
    start(
      type: Event,
      at: { x: number; y: number; z: number },
      levels?: { warhead: number; radius: number },
    ) {
      cue = cues[type];
      if (type === 'impact' && levels) {
        // The automatic impact camera can sit hundreds of metres back on the widest effects.
        const gain = (levels.warhead + levels.radius) / (2 * MAX_LEVEL);
        cue = { duration: 0.48 + 0.7 * gain, pitch: 0.008 + 0.032 * gain, reach: 30 + 1450 * gain };
      }
      elapsed = 0;
      source.set(at.x, at.y, at.z);
    },
    apply(dt: number, reduce: boolean) {
      restore();
      if (reduce) {
        elapsed = Infinity;
        return;
      }
      if (dt <= 0) return;
      elapsed += dt;
      if (elapsed >= cue.duration) return;
      const attenuation = 1 / (1 + camera.position.distanceToSquared(source) / cue.reach ** 2);
      const scale = cue.pitch * attenuation * (1 - elapsed / cue.duration) ** 2;
      original.copy(camera.quaternion);
      changed = true;
      camera.rotateX(scale * Math.cos(49 * elapsed));
      camera.rotateY(scale * 0.38 * Math.sin(73 * elapsed));
      if (cue.pitch > cues.impact.pitch) camera.rotateZ(scale * 0.23 * Math.sin(33 * elapsed));
    },
    restore,
    reset() {
      restore();
      elapsed = Infinity;
    },
  };
}

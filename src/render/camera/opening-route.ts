/** Live pullback from the campaign finale. See docs/specs/opening-route.md. */
import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three';

export const ROUTE_SECONDS = 6;
const { smootherstep, lerp } = MathUtils;

export function routeCamera(base: Vector3, pad: Vector3, ground: (x: number, z: number) => number) {
  const length = Math.hypot(base.x - pad.x, base.z - pad.z);
  const focus = new Vector3();
  const aim = new Vector3();
  const end = new Vector3();
  const rotation = new Quaternion();
  // A continuous height envelope avoids tracing every ridge and valley at traversal speed.
  const cells = 120;
  const heights = Array.from({ length: cells + 1 }, (_, i) => {
    const f = i / cells;
    return ground(lerp(base.x, pad.x, f), lerp(base.z, pad.z, f));
  });
  for (let i = 1; i <= cells; i++) heights[i] = Math.max(heights[i]!, heights[i - 1]! - 90);
  for (let i = cells - 1; i >= 0; i--) heights[i] = Math.max(heights[i]!, heights[i + 1]! - 90);
  // The live prelaunch camera may also be the output. Capture it before composing.
  return (camera: PerspectiveCamera, launch: PerspectiveCamera, seconds: number) => {
    end.copy(launch.position);
    rotation.copy(launch.quaternion);
    const fov = launch.fov;
    // Keep all camera cues proportional to the original 11-second timeline.
    const t = MathUtils.clamp(seconds / ROUTE_SECONDS, 0, 1) * 11;
    const progress = smootherstep(t, 1.35, 10.55);
    const rise = smootherstep(t, 0.7, 3.85);
    const descent = smootherstep(t, 7.1, 10.4);
    const settle = smootherstep(t, 9.55, 11);
    const altitude = rise * (1 - descent);
    const sample = progress * cells;
    const i = Math.min(cells - 1, Math.floor(sample));
    const surface = lerp(heights[i]!, heights[i + 1]!, sample - i);
    const scale = Math.max(1, 1.32 / camera.aspect);
    const orbit = 0.56 * (1 - smootherstep(t, 0, 3.6));
    const back = lerp(524 * scale, 710, altitude);
    focus.lerpVectors(base, pad, progress);
    const foundation = lerp(base.y, pad.y, progress);
    focus.y = lerp(foundation, surface, altitude);
    const eye = camera.position
      .set(
        focus.x + back * Math.sin(orbit),
        focus.y + 314 * scale + 875 * altitude,
        focus.z + back * Math.cos(orbit),
      )
      .lerp(end, settle);
    eye.y = Math.max(eye.y, ground(eye.x, eye.z) + lerp(20, 1.5, settle));
    aim.copy(focus);
    aim.y += lerp(9, 0, Math.max(altitude, descent));
    aim.z -= 470 * altitude;
    camera.lookAt(aim);
    camera.quaternion.slerp(rotation, settle);
    camera.fov = lerp(46 + 16 * altitude, fov, settle);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return { focus, remaining: length * (1 - progress), length };
  };
}

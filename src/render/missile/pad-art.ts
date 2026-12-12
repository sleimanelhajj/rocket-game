/** Tilt the Distance Run display using only transforms on the scene instance. See missile-view.md. */
import { MathUtils, Quaternion, Vector3, type Object3D } from 'three/webgpu';

const AXIS = new Vector3(1, 0, 0);
const BLEND_OUT_SECONDS = 0.65;

export function createPadArt(root: Object3D, restDegrees: number) {
  const upper = root.getObjectByName('rail');
  const anchor = root.getObjectByName('socket_rail');
  const original = upper?.position.clone();
  const rest = upper?.quaternion.clone();
  // Local display pivot, relative to the Blender artwork. No impact on scoring or the sandbox.
  const pivot = new Vector3(0, -1.24, -0.75);
  if (anchor) pivot.add(anchor.position);
  const tilt = new Quaternion();
  const shift = new Vector3();
  const result = new Vector3();
  let lastAngle: number | undefined;
  function update(position: Vector3, angle: number | undefined, age: number) {
    if (!upper || !original || !rest || !anchor) return position;
    if (angle !== lastAngle) {
      lastAngle = angle;
      upper.position.copy(original);
      upper.quaternion.copy(rest);
      shift.set(0, 0, 0);
      if (angle !== undefined) {
        tilt.setFromAxisAngle(AXIS, MathUtils.degToRad(restDegrees - angle));
        upper.position.sub(pivot).applyQuaternion(tilt).add(pivot);
        upper.quaternion.premultiply(tilt);
        shift
          .copy(anchor.position)
          .sub(pivot)
          .applyQuaternion(tilt)
          .add(pivot)
          .sub(anchor.position)
          .applyQuaternion(root.quaternion);
      }
    }
    if (angle === undefined || age >= BLEND_OUT_SECONDS) return position;
    return result
      .copy(position)
      .addScaledVector(shift, 1 - MathUtils.smootherstep(age, 0, BLEND_OUT_SECONDS));
  }
  return { update };
}

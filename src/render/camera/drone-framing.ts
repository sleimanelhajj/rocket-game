/** Adjust the shared distance rig for metric aircraft. See docs/specs/drone-framing.md. */
import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { droneAirframe } from '@/config/drone-airframes';
import type { GroundHeightFn } from './chase-camera-math';

const rearMargin = [0.8, 0.68, 0.12, 0.33, 0.29, 0.34];
const ray = new Vector3();
const forward = new Vector3();
const lifted = new Vector3();
const up = new Vector3();
const extent = new Vector3();
const correction = new Quaternion();

// Each end of the rotated half-axis must lie between the top and bottom view planes.
function fitVertical(axis: Vector3, edge: number, slope: number) {
  const y = axis.dot(up);
  const z = axis.dot(forward);
  return Math.max(Math.abs(y - edge * z) / (edge - slope), Math.abs(y + edge * z) / (edge + slope));
}

export function frameDrone(
  camera: PerspectiveCamera,
  position: Vector3,
  vehicle: number,
  released: boolean,
  ground: GroundHeightFn,
  payloadAgeS = 1,
  orientation?: Quaternion,
) {
  const { span, length } = droneAirframe(vehicle);
  const eye = camera.position;
  camera.getWorldDirection(forward);
  ray.subVectors(position, eye);
  const depth = ray.dot(forward);
  if (depth <= 0) return;

  // A point on the original ray keeps the same projected center, including the pad UI offset.
  const halfHeight = Math.tan(MathUtils.degToRad(camera.fov / 2));
  const widthPerMetre = 2 * halfHeight * Math.min(camera.aspect, 1.95);
  // Rear tips sit closer to the lens than the origin. Leave room behind
  // the centre for each planform, especially on the pusher and the quad.
  const rear = rearMargin[vehicle] ?? 0.35;
  let aircraftDepth = span / (0.46 * widthPerMetre) + length * rear;
  // Allow room below a long fuselage without changing the rig's viewing direction.
  up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  const center = ray.dot(up) / depth;
  const reserve = MathUtils.smoothstep(length / aircraftDepth, 0.85, 1.25);
  const offset = Math.max(0, -center - halfHeight * 0.12) * reserve;
  const slope = MathUtils.clamp(center + offset, -0.5 * halfHeight, 0.5 * halfHeight);
  ray.addScaledVector(up, (slope - center) * depth);
  if (orientation) {
    // Leave 10% above and below the steepest rail launch and banked wingtips.
    const edge = 0.9 * halfHeight;
    const rearWing = vehicle === 2 ? 0.13 : 0.47;
    aircraftDepth = Math.max(
      aircraftDepth,
      fitVertical(extent.set(0, 0, length / 2).applyQuaternion(orientation), edge, slope),
      fitVertical(extent.set(span / 2, 0, 0).applyQuaternion(orientation), edge, slope),
      fitVertical(extent.set(span / 2, 0, -length * rearWing).applyQuaternion(orientation), edge, slope),
      fitVertical(extent.set(-span / 2, 0, -length * rearWing).applyQuaternion(orientation), edge, slope),
    );
  }
  const release = released && vehicle === 2 ? MathUtils.smootherstep(payloadAgeS, 0, 0.45) : 0;
  const target = MathUtils.lerp(aircraftDepth, Math.max(3.6, 3 / widthPerMetre), release);
  eye.copy(position).addScaledVector(ray, -target / depth);

  const minimumY = ground(eye.x, eye.z) + Math.min(1.5, span * 0.2);
  if (eye.y < minimumY) {
    eye.y = minimumY;
    lifted.subVectors(position, eye).normalize();
    correction.setFromUnitVectors(ray.normalize(), lifted);
    camera.quaternion.premultiply(correction);
  }
  if (vehicle === 0 && camera.near > 0.08) {
    camera.near = 0.08;
    camera.updateProjectionMatrix();
  }
}

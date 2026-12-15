import {
  Frustum,
  Matrix4,
  Quaternion,
  Sphere,
  Vector3,
  type PerspectiveCamera,
  type InstancedMesh,
} from 'three/webgpu';

/** A padded camera frustum for compacting instance buffers. The extra radius
 * covers translation, rotation and projection jitter until the next refresh.
 * Three still checks each batch against the exact camera on every render. */
export class VegetationView {
  private readonly frustum = new Frustum();
  private readonly projection = new Matrix4();
  private readonly viewProjection = new Matrix4();
  private readonly rotation = new Quaternion();
  private readonly eye = new Vector3();
  private readonly sphere = new Sphere();
  private active = false;

  update(camera?: PerspectiveCamera) {
    if (!camera) {
      const changed = this.active;
      this.active = false;
      return changed;
    }
    camera.updateWorldMatrix(true, false);
    const pos = this.sphere.center.setFromMatrixPosition(camera.matrixWorld);
    const m = camera.projectionMatrix.elements;
    const prev = this.projection.elements;
    if (
      this.active &&
      this.eye.distanceToSquared(pos) < 16 &&
      Math.abs(this.rotation.dot(camera.quaternion)) > 0.9996 &&
      Math.abs(m[0] - prev[0]) < prev[0] * 0.025 &&
      Math.abs(m[5] - prev[5]) < prev[5] * 0.025 &&
      Math.abs(m[8] - prev[8]) < 0.02 &&
      Math.abs(m[9] - prev[9]) < 0.02 &&
      m[10] === prev[10] &&
      m[14] === prev[14]
    )
      return false;
    this.active = true;
    this.eye.copy(pos);
    this.rotation.copy(camera.quaternion);
    this.projection.copy(camera.projectionMatrix);
    this.frustum.setFromProjectionMatrix(
      this.viewProjection.multiplyMatrices(this.projection, camera.matrixWorldInverse),
    );
    return true;
  }

  visible(x: number, y: number, z: number, radius: number) {
    if (!this.active) return true;
    const center = this.sphere.center.set(x, y, z);
    this.sphere.radius = radius + 4 + 0.12 * center.distanceTo(this.eye);
    return this.frustum.intersectsSphere(this.sphere);
  }

  /** A real camera can be offset from the simulator focus, especially in the workshop. */
  distanceSq(x: number, y: number, z: number) {
    return this.active ? this.sphere.center.set(x, y, z).distanceToSquared(this.eye) : 0;
  }
}

/** Keep pending writes to culled batches bounded to the latest active prefix. */
export function uploadVegetation(mesh: InstancedMesh, windMargin = 0) {
  mesh.visible = mesh.count > 0;
  if (!mesh.visible) return;
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere) mesh.boundingSphere.radius += windMargin;
  for (const buffer of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (!buffer) continue;
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0, mesh.count * buffer.itemSize);
    buffer.needsUpdate = true;
  }
}

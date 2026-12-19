/** Authored release beats for full landmark hits. See signature-collapse.md. */
import { Quaternion, Vector3 } from 'three/webgpu';

export type CollapseSequence = 'radar' | 'hangar' | 'maintenance' | 'headquarters';
export type Release = 'reflector' | 'support' | 'door' | 'roof' | 'storey' | 'frame';

export function releaseFor(sequence: CollapseSequence, centre: Vector3, half: Vector3): Release {
  if (sequence === 'headquarters') return 'storey';
  if (sequence === 'radar') {
    // The forward lip of the inclined bowl hangs below the bearing.
    const lip = centre.z > 3 && centre.y > 5.6;
    if (lip || centre.y + half.y > 8) return 'reflector';
    return Math.abs(centre.x) < 4 && Math.abs(centre.z + 0.9) < 4 ? 'support' : 'frame';
  }
  const workshop = sequence === 'maintenance';
  const x = Math.abs(centre.x);
  // The apron, control tower and utility sheds are part of the same Hangar mesh.
  if (x > 40 || Math.abs(centre.z) > 25) return 'frame';
  if (centre.z > 19 && x >= (workshop ? 20 : 29) && centre.y < (workshop ? 16.6 : 14.5)) return 'door';
  if (centre.y > 14) return 'roof';
  return 'support';
}

export function releaseDelay(release: Release, centre: Vector3, lag: number) {
  switch (release) {
    case 'reflector':
      return 0.6;
    case 'support':
      return 0.38 + lag * 0.35;
    case 'door':
      return 0.025 + 0.003 * (39 - Math.abs(centre.x));
    case 'roof':
      return 0.43 + Math.abs(centre.x) * 0.005 + (24 - centre.z) * 0.003;
    case 'storey':
      return 0.85 - (0.6 * Math.min(42, Math.floor(centre.y / 4))) / 42;
    case 'frame':
      return lag;
  }
}

const pivot = new Vector3(0, 6.7, -0.9);
const hinge = new Vector3(0, 0, 1);

// Rotate the entire reflector around the walkway until its mounting tears off.
export function tipDish(centre: Vector3, fraction: number, position: Vector3, rotation: Quaternion) {
  const buckle = fraction * fraction;
  rotation.setFromAxisAngle(hinge, -0.86 * buckle);
  position.copy(centre).sub(pivot).applyQuaternion(rotation).add(pivot);
  position.y -= 0.8 * buckle;
}

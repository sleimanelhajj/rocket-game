/** Distance Run visual cues only. Spec: docs/specs/speed-effects.md. */
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  type PerspectiveCamera,
  type Scene,
} from 'three/webgpu';
import { MACH_ONE } from '@/config/progression';
import { lerp, type Pose } from '@/core';

const SEGMENTS = 80;
const TAU = Math.PI * 2;
const RIPPLE_S = 0.65;
const KICK_S = 0.32;
const WAKE_S = 0.45;
const FADE_END_S = 1.8;
const APPROACH_FADE_S = 2.5;
const APPROACH_END_S = 4.5;
const ONSET = 0.88;
const EXIT = 1.08;
const VIBRATION_ONSET = 0.96;
const PEAK_OPACITY = 0.56;
const WAKE_OPACITY = 0.13;
const SHAKE_X = 0.0012;
const SHAKE_Y = 0.0016;
const KICK_X = 0.008;
const KICK_Y = 0.004;
const VIBRATION_X = 0.00055;
const VIBRATION_Y = 0.00075;

// Cross-sections of the soft bands. A broad hazy body, bright lip and thin second crest.
type Profile = readonly [radius: number, z: number, alpha: number][];
const VEIL: Profile = [
  [0.22, 1.25, 0],
  [0.55, 0.93, 0.2],
  [1.18, 0.03, 0.42],
  [1.52, -0.46, 0.86],
  [1.58, -0.6, 1],
  [1.71, -0.95, 0.24],
  [1.88, -1.41, 0.03],
  [2.15, -2.23, 0.06],
  [2.3, -2.6, 0.55],
  [2.5, -3.3, 0],
];
const RIPPLE: Profile = [
  [0.72, 0, 0],
  [0.84, 0, 0.11],
  [0.94, 0, 0.5],
  [0.966, 0, 1],
  [1, 0, 0],
];

/** Bake edge falloff, a little angular variation and a cool underside into vertex colours. */
function ribbon(name: string, profile: Profile, irregular: boolean) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const [radius, z, alpha] of profile) {
    const base = positions.length / 3;
    for (let i = 0; i < SEGMENTS; i++) {
      const t = (TAU * i) / SEGMENTS;
      const grain = Math.sin(7 * t + z) + 0.6 * Math.sin(13 * t - z);
      const r = radius * (irregular ? 1 + 0.018 * grain : 1);
      const light = 0.5 + 0.5 * Math.sin(t);
      positions.push(r * Math.cos(t), r * Math.sin(t), z);
      colors.push(0.65 + 0.42 * light, 0.85 + 0.25 * light, 1.12, alpha * (0.83 + 0.1 * grain));
      if (!base) continue;
      const a = base + i;
      const b = base + ((i + 1) % SEGMENTS);
      indices.push(a - SEGMENTS, a, b, a - SEGMENTS, b, b - SEGMENTS);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  mesh.visible = false;
  mesh.renderOrder = 12;
  return mesh;
}

export function createSpeedEffects(
  scene: Scene,
  camera: PerspectiveCamera,
  motion: { readonly matches: boolean } | undefined = globalThis.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ),
) {
  const root = new Group();
  const veil = ribbon('speed-veil', VEIL, true);
  const ripple = ribbon('speed-ripple', RIPPLE, false);
  root.name = 'distance-speed';
  root.add(veil, ripple);
  scene.add(root);

  const unshaken = new Quaternion();
  let shaken = false;
  let timeS = 0;
  let approachS: number | undefined;
  let crossingS: number | undefined;

  function restoreCamera() {
    if (!shaken) return;
    camera.quaternion.copy(unshaken);
    shaken = false;
  }

  function reset() {
    restoreCamera();
    timeS = 0;
    approachS = undefined;
    crossingS = undefined;
    root.visible = veil.visible = ripple.visible = false;
  }

  function updateVeilAndShake(speed: number, animate: boolean, dtS: number, sinceCrossing: number) {
    if (speed <= ONSET && (sinceCrossing < 0 || sinceCrossing >= KICK_S)) {
      veil.visible = false;
      return;
    }
    if (speed > ONSET) approachS ??= timeS;
    const age = timeS - (approachS ?? timeS);
    // A long speed hold just below the crossing should also clear the view.
    const fade =
      1 -
      Math.max(
        MathUtils.smoothstep(age, APPROACH_FADE_S, APPROACH_END_S),
        MathUtils.smoothstep(sinceCrossing, WAKE_S, FADE_END_S),
      );
    const wake = Math.max(
      MathUtils.smoothstep(speed, 1, EXIT),
      MathUtils.smoothstep(sinceCrossing, 0, WAKE_S),
    );
    const intensity = MathUtils.smoothstep(speed, ONSET, 1) * fade;
    const phase = timeS * TAU;
    veil.material.opacity = intensity * lerp(PEAK_OPACITY, WAKE_OPACITY, wake);
    veil.visible = veil.material.opacity > 0;
    if (veil.visible) {
      const width = animate ? 1 + 0.04 * Math.sin(2 * phase) : 1;
      veil.scale.set(width, width, 1);
    }
    if (!animate || dtS <= 0) return;

    // Only the approach shares the veil fade. Keep a faint vibration while travelling fast.
    const peak = intensity * (1 - wake);
    const vibration = wake * MathUtils.smoothstep(speed, VIBRATION_ONSET, 1);
    const kick = sinceCrossing >= 0 ? Math.max(0, 1 - sinceCrossing / KICK_S) ** 2 : 0;
    if (!peak && !vibration && !kick) return;
    let pitch = (peak * SHAKE_X + vibration * VIBRATION_X) * Math.sin(17 * phase);
    let yaw = (peak * SHAKE_Y + vibration * VIBRATION_Y) * Math.cos(13 * phase);
    if (kick) {
      pitch += kick * KICK_X * Math.cos(8 * TAU * sinceCrossing);
      yaw += kick * KICK_Y * Math.sin(11 * TAU * sinceCrossing);
    }
    unshaken.copy(camera.quaternion);
    shaken = true;
    camera.rotateX(pitch);
    camera.rotateY(yaw);
  }

  function update(
    pose: Pose | undefined,
    speedMps: number,
    dtS: number,
    crashed = false,
    crossedMach = speedMps >= MACH_ONE,
  ) {
    if (!pose) return reset();
    restoreCamera();
    timeS += dtS;
    const speed = speedMps / MACH_ONE;
    const animate = !motion?.matches;
    if (crossingS === undefined && crossedMach) crossingS = timeS;
    const sinceCrossing = crossingS === undefined ? -1 : timeS - crossingS;
    ripple.visible = sinceCrossing >= 0 && sinceCrossing < RIPPLE_S;
    if (ripple.visible) {
      const elapsed = sinceCrossing / RIPPLE_S;
      const radius = animate ? lerp(0.85, 9, elapsed) : 3;
      ripple.scale.set(radius, radius, 1);
      ripple.position.z = animate ? -3 * elapsed : 0;
      ripple.material.opacity = 1 - MathUtils.smoothstep(elapsed, 0, 1);
    }
    updateVeilAndShake(crashed ? 0 : speed, animate, dtS, sinceCrossing);
    root.visible = veil.visible || ripple.visible;
    if (root.visible) {
      root.position.copy(pose.position);
      root.quaternion.copy(pose.orientation);
    }
  }

  return {
    update,
    reset,
    restoreCamera,
    dispose() {
      reset();
      root.removeFromParent();
      for (const mesh of [veil, ripple]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

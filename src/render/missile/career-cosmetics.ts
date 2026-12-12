/** Presentation-only layers for the existing Blender artwork. Spec: career-cosmetics.md. */
import { Box3, Group, MathUtils, Mesh, Vector3, type Object3D } from 'three/webgpu';
import { clamp } from '@/core';

interface Steering {
  readonly pitch: number;
  readonly yaw: number;
  readonly roll: number;
}

const REST = { pitch: 0, yaw: 0, roll: 0 };
const ART_ROTATION = -Math.PI / 4;
const ANIMATION_RANGE = 0.1;
const BREAKAWAY_S = 1.1;

/** Select whole islands in the shipped artwork without editing the GLB's shared geometry. */
function split(source: Mesh, select: (x: number, y: number) => boolean) {
  const indices = source.geometry.index;
  const positions = source.geometry.getAttribute('position');
  if (!indices || !positions) return;

  const first: number[] = [];
  const second: number[] = [];
  for (let i = 0; i < indices.count; i += 3) {
    const a = indices.getX(i);
    const target = select(positions.getX(a), positions.getY(a)) ? first : second;
    target.push(a, indices.getX(i + 1), indices.getX(i + 2));
  }
  if (!first.length || !second.length) return;
  function copySelection(selected: number[]) {
    const copy = source.clone(false);
    copy.geometry = source.geometry.clone().setIndex(selected);
    return copy;
  }
  return [copySelection(first), copySelection(second)] as const;
}

function makeLayers(source: Mesh, wing: Mesh, tip?: Object3D) {
  const pairs = split(source, (x, y) => x * y > 0);
  if (!pairs) return;
  const [across, upright] = pairs;
  across.name = 'career-horizontal';
  upright.name = 'career-vertical';
  // Both selections share the same vertex buffer layout and longitudinal extent.
  across.geometry.computeBoundingBox();
  const pivotZ = across.geometry.boundingBox!.getCenter(new Vector3()).z;
  const full = wing.clone(false);
  full.name = 'career-wing';
  const group = new Group();
  group.name = 'career-costume';
  group.add(across, upright, full);
  return { group, across, upright, pivotZ, full, art: [tip, across, upright, full] };
}

function posePair(pair: Mesh, pivotZ: number, x: number, y: number) {
  // Apply the fixed artwork alignment first, then rotate around the pair's own centre.
  pair.rotation.set(x, y, ART_ROTATION, 'XYZ');
  pair.position.set(0, 0, -pivotZ).applyQuaternion(pair.quaternion);
  pair.position.z += pivotZ;
}

function makeBreakaway(art: Object3D, level: number) {
  const group = new Group();
  const pivot = new Group();
  pivot.name = 'career-breakaway';
  group.add(pivot);
  let loose: Object3D;
  let halves: ReturnType<typeof split>;
  const bounds = new Box3();
  if (level === 0) {
    loose = art.clone();
    bounds.setFromObject(loose);
  } else {
    if (!(art instanceof Mesh)) return;
    halves = split(art, (x, y) => (level === 2 ? y : x) > 0);
    if (!halves) return;
    const [side, remainder] = halves;
    loose = side;
    remainder.name = 'career-remainder';
    group.add(remainder);
    // Geometry bounds include unused vertices. Rotate around the selected side only.
    side.updateMatrix();
    const vertex = new Vector3();
    const points = side.geometry.getAttribute('position');
    for (const i of side.geometry.index!.array) {
      bounds.expandByPoint(vertex.fromBufferAttribute(points, i).applyMatrix4(side.matrix));
    }
  }
  const center = bounds.getCenter(new Vector3());
  const localCenter = center.clone().sub(art.position).applyQuaternion(art.quaternion.clone().invert());
  loose.name = 'career-loose';
  pivot.add(loose);

  return {
    group,
    attach(parent: Group) {
      // Start the cached piece in this run's pose, independent of later steering.
      loose.quaternion.copy(art.quaternion);
      loose.position.copy(localCenter).applyQuaternion(art.quaternion).negate();
      center.subVectors(art.position, loose.position);
      parent.add(group);
    },
    update(age: number) {
      if (halves) {
        const remainder = halves[1];
        remainder.position.copy(art.position);
        remainder.quaternion.copy(art.quaternion);
      }
      pivot.visible = age < BREAKAWAY_S;
      if (!pivot.visible) return;
      const t = age / BREAKAWAY_S;
      pivot.position.set(center.x + 4 * t, center.y + 2.4 * Math.sin(Math.PI * t), center.z - 5 * t);
      pivot.rotation.set(t * 8, t * 4, t * 10);
      pivot.scale.setScalar(1 - MathUtils.smoothstep(t, 0.72, 1));
    },
    dispose() {
      halves?.forEach((half) => half.geometry.dispose());
    },
  };
}

const angle = (value: number) => (Number.isFinite(value) ? clamp(value, -1, 1) * ANIMATION_RANGE : 0);

export function createCareerCosmetics(root: Object3D) {
  const source = root.getObjectByName('fins');
  const wing = root.getObjectByName('wings');
  const trim = root.getObjectByName('intake');
  const tip = root.getObjectByName('nose');
  const pieces = new Map<number, NonNullable<ReturnType<typeof makeBreakaway>>>();
  let active: ReturnType<typeof makeBreakaway>;
  let layers: ReturnType<typeof makeLayers>;
  let sourceVisible = true;
  let wingVisible = true;
  let tipVisible = true;
  let trimVisible = true;

  function restore() {
    if (!layers?.group.parent || !source || !wing) return;
    active?.group.removeFromParent();
    active = undefined;
    layers.group.removeFromParent();
    source.visible = sourceVisible;
    wing.visible = wingVisible;
    if (trim) trim.visible = trimVisible;
    if (tip) tip.visible = tipVisible;
  }

  function update(level: number | undefined, steering: Steering = REST, damageAgeS?: number) {
    if (level === undefined) return restore();
    if (
      !(source instanceof Mesh) ||
      !(wing instanceof Mesh) ||
      !source.parent ||
      source.parent !== wing.parent
    )
      return;
    layers ??= makeLayers(source, wing, tip);
    if (!layers) return;
    const { group, across, upright, pivotZ, full } = layers;
    if (!group.parent) {
      sourceVisible = source.visible;
      wingVisible = wing.visible;
      tipVisible = tip?.visible ?? false;
      trimVisible = trim?.visible ?? false;
      source.visible = wing.visible = false;
      source.parent.add(group);
    }
    if (trim) trim.visible = trimVisible && level > 0;
    if (tip) tip.visible = tipVisible;
    across.visible = level >= 1;
    upright.visible = level >= 2;
    full.visible = level >= 3;
    // Counterclockwise from the right (-X) and top (+Y) respectively.
    posePair(across, pivotZ, across.visible ? -angle(steering.pitch) : 0, 0);
    posePair(upright, pivotZ, 0, upright.visible ? angle(steering.yaw) : 0);
    full.rotation.z = wing.rotation.z + (full.visible ? angle(steering.roll) / 2 : 0);

    const damaged = damageAgeS !== undefined && Number.isFinite(damageAgeS) && damageAgeS >= 0;
    if (active && (!damaged || active !== pieces.get(level))) {
      active.group.removeFromParent();
      active = undefined;
    }
    if (!damaged) return;
    const art = layers.art[level];
    if (!art?.visible) return;
    if (!active) {
      active = pieces.get(level) ?? makeBreakaway(art, level);
      if (!active) return;
      pieces.set(level, active);
      active.attach(group);
    }
    art.visible = false;
    active.update(damageAgeS);
  }

  return {
    update,
    dispose() {
      restore();
      for (const piece of pieces.values()) piece.dispose();
      pieces.clear();
      layers?.across.geometry.dispose();
      layers?.upright.geometry.dispose();
      layers = undefined;
    },
  };
}

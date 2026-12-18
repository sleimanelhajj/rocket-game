/** Shield and terrain paint for the last campaign site. See docs/specs/last-stand.md. */
import {
  BackSide,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  SphereGeometry,
  type Scene,
} from 'three/webgpu';
import {
  abs,
  dot,
  float,
  fwidth,
  mix,
  normalView,
  positionGeometry,
  positionViewDirection,
  sin,
  smoothstep,
  time,
  uniform,
  uv,
  vec3,
} from 'three/tsl';
import { SHIELD_RADIUS, ZONE_RADIUS, type Finale } from '@/config/finale';
import { HORIZONTAL_SCALE } from '@/sim/world/distance-world';
import { setEmissiveNode } from '../effects/emissive';

const overlay = { transparent: true, depthWrite: false, fog: false };

function createShield() {
  const material = new MeshBasicNodeMaterial(overlay);
  // The projected lattice thins at the pole and fades toward the bright silhouette.
  const facing = abs(dot(normalView, positionViewDirection)).saturate();
  const rim = facing.oneMinus().pow(3);
  const longitude = uv().x.mul(36);
  const latitude = uv().y.mul(20);
  const cell = longitude
    .add(latitude)
    .fract()
    .sub(0.5)
    .abs()
    .max(longitude.sub(latitude).fract().sub(0.5).abs());
  const seam = smoothstep(0.456, 0.5, cell)
    .mul(smoothstep(0.08, 0.34, fwidth(longitude).add(fwidth(latitude))).oneMinus())
    .mul(facing)
    .mul(sin(uv().y.mul(Math.PI)).max(0));
  const scan = sin(positionGeometry.y.mul(0.012).sub(time.mul(1.25)))
    .mul(0.5)
    .add(0.5)
    .pow(18);
  const shine = rim.add(seam.mul(0.44)).add(scan.mul(0.27)).saturate();
  material.colorNode = mix(vec3(0.012, 0.13, 0.48), vec3(0.09, 0.84, 1), shine);
  material.opacityNode = shine.mul(0.54).add(0.065);
  setEmissiveNode(material, vec3(0.14, 1.6, 2.3).mul(shine.pow(2)));
  const shield = new Mesh(new SphereGeometry(SHIELD_RADIUS, 96, 48), material);
  shield.name = 'finale-shield';
  shield.visible = false;
  return shield;
}

function createZone() {
  const material = new MeshBasicNodeMaterial({ ...overlay, side: BackSide });
  const ready = uniform(0);
  const p = positionGeometry.xz.div(ZONE_RADIUS);
  const radius = p.length();
  const aa = fwidth(radius).max(0.002);
  const perimeter = smoothstep(float(0.967).sub(aa), 0.973, radius);
  const inner = smoothstep(0.006, float(0.012).add(aa), radius.sub(0.81).abs()).oneMinus();
  const stripe = p.x.add(p.y).mul(6);
  const fade = smoothstep(0.25, 0.8, fwidth(stripe)).oneMinus();
  const paint = smoothstep(0.2, 0.29, stripe.fract().sub(0.5).abs()).mul(fade);
  const pulse = sin(time.mul(1.9)).mul(0.09).add(0.91);
  const rings = perimeter.max(inner.mul(0.7)).max(smoothstep(0.03, 0.06, radius).oneMinus());
  const alpha = paint.mul(0.22).add(0.16).add(rings.mul(0.58));
  material.colorNode = mix(vec3(0.85, 0.19, 0.01), vec3(1, 0.62, 0.055), rings);
  const inside = smoothstep(float(1).sub(aa), 1, radius).oneMinus();
  material.opacityNode = alpha.mul(inside);
  setEmissiveNode(
    material,
    vec3(1.9, 0.63, 0.03).mul(rings).mul(inside).mul(pulse).mul(ready.mul(0.5).add(0.6)),
  );
  // Island 01 has 10 m source cells. Match the terrain's X-Z diagonal and
  // sample each grid corner once. The shader trims the square to a circle.
  const cell = 10 * HORIZONTAL_SCALE;
  const segments = Math.ceil((2 * ZONE_RADIUS) / cell) + 1;
  const span = segments * cell;
  const geometry = new PlaneGeometry(span, span, segments, segments).rotateX(Math.PI / 2);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'finale-zone';
  mesh.visible = false;
  return { mesh, ready, cell, segments };
}

export function createFinaleView(scene: Scene, groundHeightAt?: (x: number, z: number) => number) {
  const shield = createShield();
  const { mesh: zone, ready, cell, segments } = createZone();
  scene.add(shield, zone);
  let placed = false;
  return {
    update(goal: Finale | undefined, visible: boolean) {
      shield.visible = visible && !!goal;
      zone.visible = visible && !!goal?.active;
      if (!goal || !visible) return;
      const { base, zone: at } = goal;
      shield.position.set(base.x, base.y, base.z);
      if (!goal.active) return;
      ready.value = goal.armed ? 1 : 0;
      if (placed && zone.position.equals(at)) return;
      placed = true;
      zone.position.set(at.x, at.y, at.z);
      const left = Math.floor((at.x - ZONE_RADIUS) / cell) * cell;
      const top = Math.floor((at.z - ZONE_RADIUS) / cell) * cell;
      const positions = zone.geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const x = left + (i % (segments + 1)) * cell,
          z = top + (segments - Math.floor(i / (segments + 1))) * cell;
        const height = groundHeightAt?.(x, z) ?? at.y;
        positions.setXYZ(i, x - at.x, height - at.y + 0.45, z - at.z);
      }
      positions.needsUpdate = true;
      zone.geometry.computeBoundingSphere();
    },
    dispose() {
      for (const mesh of [shield, zone]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

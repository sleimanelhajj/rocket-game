import { Mesh, PointLight, Scene, Vector3 } from 'three/webgpu';
import { EFFECTS_CONFIG, EFFECTS_TIERS } from '@/config/effects';
import { VEGETATION_CONFIG } from '@/config/vegetation';
import { createRocketEffects } from './rocket-effects';

const at = new Vector3(2, 6, 19);
const eye = new Vector3(0, 5, 11);
const pose = (z: number, engineOn = true) => ({
  engineOn,
  throttle: 1,
  nozzle: new Vector3(2, 6, z),
  velocity: new Vector3(0, 0, 60),
  exhaustDir: new Vector3(0, 0, -1),
  propulsion: 'cruise' as const,
});

it('fires each cue once, stops emission on contact, then drains the old trail', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  fx.launched(at);
  const launch = fx.counts();
  fx.launched(at);
  expect(fx.counts()).toEqual(launch);
  fx.boosterSeparated(at);
  const separated = fx.counts();
  fx.boosterSeparated(at);
  expect(fx.counts()).toEqual(separated);
  fx.update(pose(20), 0.1);
  fx.update(pose(32), 0.2);
  fx.crashed('ground', at);
  const peak = fx.counts();
  fx.crashed('ground', at);
  expect(fx.counts()).toEqual(peak);
  fx.update(pose(44), 0.01);
  expect(fx.counts().smoke).toBe(peak.smoke);
  expect(fx.counts().fire).toBeLessThanOrEqual(peak.fire);
  expect(fx.heat?.strength).toBe(0);
  fx.update(pose(55), 15);
  expect(fx.counts()).toEqual({ smoke: 0, fire: 0 });
  fx.reset();
  fx.launched(at);
  expect(fx.counts()).toEqual(launch);
  fx.dispose();
});

it('pools a bounded pad light, switches to nozzle spill and cancels both for water', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  const light = fx.root.getObjectByProperty('isPointLight', true) as PointLight;
  fx.launched(at);
  fx.update(pose(20), 0.01, eye);
  const glow = fx.root.getObjectByName('exhaust-radiance');
  expect(glow?.visible).toBe(true);
  expect(light.intensity).toBeGreaterThan(100);
  expect(light.distance).toBeGreaterThan(0);
  expect(light.distance).toBeLessThanOrEqual(18);
  fx.update(pose(58), 0.78, eye);
  expect(light.intensity).toBeGreaterThan(0);
  expect(light.intensity).toBeLessThan(15);
  expect(light.position.distanceTo(pose(58).nozzle)).toBeLessThan(2);
  fx.setTier(EFFECTS_TIERS.low);
  expect(light.intensity).toBe(0);
  fx.setTier(EFFECTS_TIERS.high);
  fx.update(pose(62), 0.1, eye);
  fx.crashed('water', at);
  fx.update(pose(66), 0, eye);
  expect(light.intensity).toBe(0);
  expect(glow?.visible).toBe(false);
  fx.reset();
  fx.launched(at);
  fx.update(pose(25), 0.04, eye);
  fx.crashed('outOfBounds', at);
  fx.update(pose(25, false), 0, eye);
  expect(light.intensity).toBe(0);
  expect(fx.root.children.filter((c) => c instanceof PointLight)).toHaveLength(1);
  fx.dispose();
});

it('fits a single dark patch to a slope once, keeps it on pause and reserves foam for water', () => {
  const slope = vi.fn((x: number, z: number) => 3 + x * 0.3 - z * 0.15);
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.medium, undefined, slope);
  fx.crashed('ground', at, 'distance');
  fx.update(pose(29, false), 1.6, eye);
  const mark = fx.root.getObjectByName('surface-scorch') as Mesh;
  const foam = fx.root.getObjectByName('surface-foam') as Mesh;
  expect(mark?.visible).toBe(true);
  expect(foam?.visible).toBe(false);
  const verts = mark.geometry.getAttribute('position');
  mark.updateWorldMatrix(true, false);
  for (let i = 0; i < verts.count; i++) {
    const p = new Vector3().fromBufferAttribute(verts, i).applyMatrix4(mark.matrixWorld);
    expect(p.y - slope(p.x, p.z)).toBeCloseTo(0.055, 4);
  }
  slope.mockClear();
  fx.update(pose(29, false), 0, eye);
  fx.setTier(EFFECTS_TIERS.low);
  fx.update(pose(29, false), 0, eye);
  expect(slope).not.toHaveBeenCalled();
  expect(mark.visible).toBe(true);
  fx.reset();
  expect(mark.visible).toBe(false);
  fx.crashed('water', at);
  fx.update(pose(29, false), 0.3, eye);
  expect(mark.visible).toBe(false);
  expect(foam.visible).toBe(true);
  fx.update(pose(29, false), 2, eye);
  expect(foam.visible).toBe(false);
  const disposed = vi.spyOn(mark.geometry, 'dispose');
  fx.dispose();
  expect(disposed).toHaveBeenCalledOnce();
});

it('aligns smoke drift with vegetation and discards transparent corners on both layers', () => {
  const [x, , z] = EFFECTS_CONFIG.trail.windMps;
  const { dirX, dirZ } = VEGETATION_CONFIG.wind;
  expect(x * dirZ - z * dirX).toBeCloseTo(0);
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  for (const name of ['particles_smoke', 'particles_fire', 'exhaust-radiance']) {
    const mesh = fx.root.getObjectByName(name) as Mesh;
    expect(mesh.material).toMatchObject({ depthWrite: false, depthTest: true, alphaTest: 1 / 255 });
  }
  fx.dispose();
});

it('preserves world-space puffs and texture phases across a paused camera reversal and quality switch', () => {
  const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
  const from = new Vector3(0, 0, 0);
  const to = new Vector3(0, 0, 200);
  fx.update(pose(10), 0, from);
  fx.update(pose(70), 0.7, from);
  const read = () => {
    const mesh = fx.root.getObjectByName('particles_smoke') as Mesh;
    const bounds = mesh.geometry.getAttribute('puffBounds');
    const shape = mesh.geometry.getAttribute('puffShape');
    return Array.from({ length: mesh.count }, (_, i) => ({
      z: bounds.getZ(i),
      phase: shape.getX(i),
      size: bounds.getW(i),
    }));
  };
  const descending = read();
  expect(descending.length).toBeGreaterThan(30);
  expect(descending[0]?.z).toBeGreaterThan(descending.at(-1)?.z ?? 0);
  fx.update(pose(70), 0, to);
  const ascending = read();
  expect(ascending[0]?.z).toBeLessThan(ascending.at(-1)?.z ?? 0);
  expect([...ascending].sort((a, b) => b.z - a.z)).toEqual(descending.sort((a, b) => b.z - a.z));
  fx.setTier(EFFECTS_TIERS.low);
  expect(read()).toEqual(ascending);
  fx.dispose();
});

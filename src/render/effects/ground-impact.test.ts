import { Scene, Vector3 } from 'three/webgpu';
import { createRng } from '@/core';
import { EFFECTS_TIERS } from '@/config/effects';
import { createRocketEffects } from './rocket-effects';
import { createBillows, sampleBillows, dustHeight } from './impact-billows';

const origin = new Vector3(537, 42, -984);
const eye = new Vector3(0, 7, 14);
const off = { engineOn: false, throttle: 0, nozzle: origin, exhaustDir: eye, velocity: new Vector3() };

describe('single ground impact', () => {
  it('starts without a DOM and disperses the foreground trail only after a ground hit', async () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
    await expect(fx.ready).resolves.toBeUndefined();
    const pose = { ...off, throttle: 1, engineOn: true };
    const readAlpha = () => {
      const mesh = fx.root.getObjectByName('particles_smoke') as import('three/webgpu').Mesh;
      const tint = mesh.geometry.getAttribute('puffTint');
      return Math.max(...Array.from({ length: mesh.count }, (_, i) => tint.getW(i)));
    };
    fx.update(pose, 0.2, eye);
    const before = readAlpha();
    expect(before).toBeGreaterThan(0.08);
    fx.crashed('ground', origin);
    fx.update(off, 0, eye);
    expect(readAlpha()).toBe(before);
    fx.update(off, 0.6, eye);
    expect(readAlpha()).toBeLessThan(0.22 * before);
    fx.reset();
    fx.update(pose, 0.2, eye);
    expect(readAlpha()).toBeGreaterThan(0.08);
    fx.dispose();
  });

  it('releases short curls without holding long rigid spokes in the smoke phase', () => {
    const group = createBillows(createRng(3));
    sampleBillows(group, 0.85, eye);
    const curls = group.filter((b) => b.strand);
    expect(curls.length).toBeGreaterThan(3);
    expect(curls.every((b) => b.streak < 1.55)).toBe(true);
  });
  it('opens hot at the contact point, cools unevenly and leaves rising ash and spreading dust', () => {
    const group = createBillows(createRng(3));
    expect(group).toEqual(createBillows(createRng(3)));
    expect(group).toHaveLength(96);
    const clouds = group.filter((b) => b.kind === 'cloud');
    const dust = group.filter((b) => b.kind === 'dust');
    sampleBillows(group, 0, eye);
    expect(clouds.some((b) => b.heat >= 1 && b.alpha > 0.8 && b.size > 0)).toBe(true);
    expect(dust.every((b) => Math.hypot(b.x, b.z) < 1)).toBe(true);
    sampleBillows(group, 0.53, eye);
    const heat = clouds.map((b) => b.heat);
    expect(Math.max(...heat) - Math.min(...heat)).toBeGreaterThan(0.25);
    expect(dust.every((b) => Math.hypot(b.x, b.z) > 4 && b.y < 1)).toBe(true);
    expect(group.some((b) => b.kind === 'fleck' && b.y > 0 && b.alpha > 0)).toBe(true);
    sampleBillows(group, 1.625, eye);
    expect(group.every((b) => b.heat === 0)).toBe(true);
    expect(clouds.every((b) => b.alpha > 0.3 && b.y > 1)).toBe(true);
    expect(group.filter((b) => b.kind === 'fleck').every((b) => b.alpha === 0)).toBe(true);
    sampleBillows(group, 10, eye);
    expect(group.every((b) => b.alpha === 0)).toBe(true);
  });

  it('keeps the dust above ground from the side and shows its full width overhead', () => {
    expect(dustHeight(4, 0.6, 1)).toBeCloseTo(1.12);
    expect(dustHeight(4, 0.6, 0.5)).toBeCloseTo(2.24);
    expect(dustHeight(4, 0.6, 0)).toBe(4);
    expect(dustHeight(4, 0.02, 1)).toBe(0);
  });

  it('keeps low rolling smoke below the column and breaks up the dust front', () => {
    const group = createBillows(createRng(13));
    sampleBillows(group, 1.625, eye);
    const low = group.filter((b) => b.kind === 'cloud' && b.y < 1.6);
    expect(low.length).toBeGreaterThanOrEqual(4);
    const opacity = group.filter((b) => b.kind === 'dust').map((b) => b.alpha);
    expect(Math.max(...opacity) - Math.min(...opacity)).toBeGreaterThan(0.07);
  });

  it('sorts the same world-space billows back to front independently of the frame history', () => {
    const a = createBillows(createRng(7));
    const b = createBillows(createRng(7));
    sampleBillows(a, 0.4, eye.clone().negate());
    for (const group of [a, b]) {
      sampleBillows(group, 0.8, eye);
      expect(group.every((v, i) => !i || group[i - 1]!.depth >= v.depth)).toBe(true);
    }
    expect(a).toEqual(b);
  });

  it('keeps one ground burst across quality changes and a pause, then clears it on retry', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.high);
    const mesh = fx.root.getObjectByName('ground-impact')!;
    expect(mesh.visible).toBe(false);
    fx.crashed('ground', origin);
    fx.update(off, 0, eye);
    expect(mesh.position.equals(origin)).toBe(true);
    expect(mesh.visible).toBe(true);
    expect(fx.counts()).toEqual({ smoke: 0, fire: 0 });
    fx.update(off, 0.45, eye);
    fx.setTier(EFFECTS_TIERS.low);
    fx.update(off, 0, eye);
    expect(fx.root.getObjectByName('ground-impact') === mesh).toBe(true);
    expect(mesh.visible).toBe(true);
    fx.update(off, 1.175, eye);
    expect(mesh.visible).toBe(true);
    fx.reset();
    expect(mesh.visible).toBe(false);
    fx.dispose();
  });

  it('keeps splash, bounds and airborne crossings separate from the new burst', () => {
    const fx = createRocketEffects(new Scene(), EFFECTS_TIERS.low);
    for (const cause of ['water', 'outOfBounds', 'shockwave'] as const) {
      fx.crashed(cause, origin);
      fx.update(off, 0.05, eye);
      expect(fx.root.getObjectByName('ground-impact')?.visible).toBe(false);
      expect(fx.counts().fire > 0).toBe(cause === 'shockwave');
      fx.reset();
    }
    fx.dispose();
  });
});

it('ramps white cloud density with burst scale without washing out small strikes', async () => {
  const { plumeDensity } = await import('./ground-impact');
  expect(plumeDensity(1)).toBe(0);
  expect(plumeDensity(4)).toBeGreaterThan(0);
  expect(plumeDensity(4)).toBeLessThan(plumeDensity(12));
  expect(plumeDensity(26)).toBe(1);
});

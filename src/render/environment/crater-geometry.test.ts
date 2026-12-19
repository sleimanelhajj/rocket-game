import { createTerrainLod } from './terrain-lod-mesh';
import { createSmoothTerrainGeometry } from './terrain-material';
import { TERRAIN_LOD_CONFIG } from '@/config/terrain-lod';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { MeshBasicMaterial, type Mesh, PlaneGeometry } from 'three/webgpu';
import { createTerrainMaterial } from '../materials/material-factory';
import { craterGround, cratersFor } from '@/sim/world/craters';
import { ArcRun } from '@/sim/arc-run';
import { Quaternion, Vector3 } from 'three';
import { TARGETS } from '@/config/target-course';
import { DEFAULT_CAREER } from '@/config/career';
import { NEUTRAL_CONTROLS } from '@/core';
import { recordStrike, readStrikes } from '@/sim/world/building-damage';
import { carve } from './crater-geometry';
const world = { groundHeightAt: () => 20, seaLevel: 0 };
const hit = { x: 17, y: 20, z: -21, radius: 10, power: 1 };
it('replays saved bowls but ignores roofs, sea, discarded records and cleared history', () => {
  const loaded = readStrikes(JSON.parse(JSON.stringify([hit])));
  expect(craterGround(world, loaded)(17, -21)).toBeCloseTo(18.74);
  expect(craterGround(world, [])(17, -21)).toBe(20);
  expect(craterGround(world, [hit])(22, -21)).toBe(20);
  expect(craterGround(world, [{ ...hit, radius: 100 }])(22, -21)).toBeLessThan(12);
  expect(cratersFor(world, [{ ...hit, y: 24 }])).toHaveLength(0);
  expect(cratersFor({ ...world, seaLevel: 21 }, [hit])).toHaveLength(0);
  expect(cratersFor(world, Array(70).fill(hit))).toHaveLength(64);
});
it.each([true, false])('cuts between grid vertices, indexed %s', (indexed) => {
  const plane = new PlaneGeometry(200, 200).rotateX(-Math.PI / 2).translate(0, 20, 0);
  const g = indexed ? plane : plane.toNonIndexed();
  carve(g, cratersFor(world, [hit]));
  g.computeBoundingBox();
  expect(g.boundingBox!.min.y).toBeCloseTo(18.74, 0);
  expect(g.boundingBox!.max.y).toBe(20);
  expect(g.getAttribute('position').count).toBeLessThan(5000);
  expect(g.getAttribute('normal').count).toBe(g.getAttribute('position').count);
});
it('gives Low surface grain without the atlas', () => {
  const mat = createTerrainMaterial();
  expect(mat.colorNode).toBeTruthy();
  mat.dispose();
});

it('cuts all four tiles at their shared corner, then restores them on reset', () => {
  const field = {
    cellsPerSide: 100,
    verticesPerSide: 101,
    cellSizeM: 40,
    halfExtentM: 2000,
    heights: new Float32Array(101 ** 2).fill(20),
  };
  const lod = createTerrainLod(
    field,
    0,
    (region, stride, skirt, hf) =>
      createSmoothTerrainGeometry(hf, stride, 0, TERRAIN_MATERIAL_CONFIG, region, skirt),
    new MeshBasicMaterial(),
    TERRAIN_LOD_CONFIG.levels.low,
    { x: 0, y: 20, z: 0 },
  );
  const sample = () =>
    lod.group.children.map((mesh) => {
      const g = (mesh as Mesh).geometry;
      const burn = g.getAttribute('burn');
      const positions = g.getAttribute('position');
      expect(positions.count).toBeLessThan(5000);
      let max = 0;
      for (let i = 0; i < burn.count; i++) max = Math.max(max, burn.getX(i));
      return max;
    });
  const focus = { x: 0, y: 20, z: 0 };
  const hits = cratersFor(world, [{ ...hit, x: 0, z: 0 }]);
  lod.setCraters(hits);
  lod.update(focus, 1000);
  expect(sample()).toEqual(Array(4).fill(expect.closeTo(0.78)));
  lod.setCraters([]);
  lod.update(focus, 1000);
  expect(sample()).toEqual([0, 0, 0, 0]);
  expect(field.heights.every((h) => h === 20)).toBe(true);
  lod.dispose();
});

it('keeps a direct low building hit out of the terrain history across saves', () => {
  const target = { ...TARGETS.find((t) => t.model === 'Safehouse')!, x: 0, z: 0, y: 20, range: 50 };
  const run = new ArcRun(
    { ...world, halfExtent: 100000, targets: [target] },
    { x: 0, z: 0, heightM: 20 },
    DEFAULT_CAREER.levels,
    0,
    { position: new Vector3(0, 20.3, 0), orientation: new Quaternion() },
  );
  run.step({ ...NEUTRAL_CONTROLS, launch: true }, 1 / 60);
  run.step(NEUTRAL_CONTROLS, 1 / 60);
  expect(run.hit?.id).toBe(target.id);
  expect(run.terrainContact).toBe(false);
  const wall = recordStrike([], run.position, 100, 1, run.terrainContact);
  const loaded = readStrikes(JSON.parse(JSON.stringify(wall)));
  expect(cratersFor(world, loaded)).toHaveLength(0);
  const land = recordStrike(loaded, { x: 0, y: 20, z: 0 }, 10, 1, true);
  expect(cratersFor(world, land)).toHaveLength(1);
});

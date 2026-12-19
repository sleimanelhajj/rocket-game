import { readFileSync } from 'node:fs';
import {
  createDistanceWorld,
  createWorldFromHeightmap,
  parseHeightmapAsset,
  parseTerrainMasks,
  type HeightmapMeta,
} from './index';

import { LOTS } from '@/config/sandbox-layout';
import { sandboxSite } from './sandbox-site';
import { createStructureContact } from './structure-contact';
import { damageAfter, buildingKey, NO_DAMAGE } from './building-damage';

const world = {
  source: 'authored',
  seaLevel: 0,
  halfExtent: 22000,
  groundHeightAt: (x: number) => 30 + x / 44,
};

it('includes outer corners in structure contacts and damage on the authored island', () => {
  const site = sandboxSite(
    [
      { id: 1000, model: 'Depot', x: -176, z: 9456 },
      { id: 1062, model: 'Pinnacle', x: 176, z: 9720 },
    ],
    world,
  );
  const at = { x: -194, y: 32, z: 9443 };
  const run = { ...world, ...site };
  const contact = createStructureContact(run);
  expect(contact(at, { ...at, y: 29 })).toBe(0);
  expect(contact({ ...at, y: 39 }, { ...at, y: 40 })).toBe(Infinity);
  expect(damageAfter(run, NO_DAMAGE, at, 10, 1).has(buildingKey(-176, 9456))).toBe(true);
  expect(site.cities[0]?.objects[1]?.y).toBe(34);
  expect(site.targets).toEqual([]);
});

it('keeps military IDs, course dimensions and pad-relative distances without campaign rewards', () => {
  expect(sandboxSite([], world)).toEqual({ cities: [], targets: [] });
  const site = sandboxSite(
    ['Tank', 'Radar', 'Barracks'].map((model, i) => ({ model, id: 1004 + i, x: i * 44, z: 9456 })),
    world,
  );
  expect(site.cities).toEqual([]);
  expect(site.targets.map((t) => t.size)).toEqual([
    [6.5, 3.8, 14],
    [18, 19, 16],
    [36, 12, 22],
  ]);
  expect(site.targets[1]).toMatchObject({
    id: 1005,
    east: 44,
    north: 944,
    range: Math.hypot(44, 944),
    reward: 0,
    y: 31,
  });
});

it('keeps all 63 lots level above sea level on the authored island', () => {
  const read = (file: string) => readFileSync('public/assets/terrain/' + file);
  const bytes = (file: string) => new Uint8Array(read(file)).buffer;
  const meta = JSON.parse(read('island-01.json').toString()) as HeightmapMeta;
  const island = createWorldFromHeightmap(
    meta,
    parseHeightmapAsset(meta, bytes('island-01.u16')),
    parseTerrainMasks(meta.masks!, meta.verticesPerSide, bytes(meta.masks!.file)),
  );

  const run = createDistanceWorld(island);
  const layout = LOTS.map((lot) => ({ ...lot, model: 'Depot' }));
  const site = sandboxSite(layout, run);
  const objects = site.cities[0]!.objects;
  expect(objects).toHaveLength(63);
  for (const o of objects) expect(run.roadClearance?.(o.x, o.z)).toBe(true);
  const elevation = objects[0]!.y;
  expect(elevation).toBeGreaterThan(run.seaLevel);
  for (const { x, y, z } of objects) {
    expect(y, `lot ${x},${z}`).toBeCloseTo(elevation);
    for (const dx of [-19, 19])
      for (const dz of [-14, 14])
        expect(run.groundHeightAt(x + dx, z + dz), `lot corner ${x + dx},${z + dz}`).toBeCloseTo(y);
  }
});

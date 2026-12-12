/**
 * Erodes the Blender base height map and writes the shipped asset + masks. Spec: docs/specs/terrain-erosion.md §2.
 *   npm run terrain:erode            (island-01)
 * Reads  assets-src/terrain/<map>.base.{json,u16}
 * Writes public/assets/terrain/<map>.{json,u16} and <map>.masks.u8
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { erodeTerrain } from '../src/sim/world/terrain-erosion.ts';
import { encodeHeightmapU16, parseHeightmapAsset, type HeightmapMeta } from '../src/sim/world/heightmap-asset.ts';
import { encodeTerrainMasks } from '../src/sim/world/terrain-masks.ts';
import { ISLAND_01_EROSION, type MapErosionConfig } from '../src/config/terrain-erosion.ts';

const MAPS: Readonly<Record<string, MapErosionConfig>> = { 'island-01': ISLAND_01_EROSION };

const map = process.argv[2] ?? 'island-01';
const cfg = MAPS[map];
if (!cfg) throw new Error(`no erosion config for ${map}`);

const SRC = 'assets-src/terrain/';
const OUT = 'public/assets/terrain/';
const meta = JSON.parse(readFileSync(`${SRC}${map}.base.json`, 'utf8')) as HeightmapMeta;
const raw = readFileSync(`${SRC}${map}.base.u16`);
const hf = parseHeightmapAsset(meta, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));

const t0 = performance.now();
const pad = meta.launchPad;
const r = erodeTerrain(hf, {
  ...cfg.params,
  seaLevelM: meta.seaLevelM,
  protect: { x: pad.x, z: pad.z, radiusM: pad.flatRadiusM + cfg.padMarginM, blendM: cfg.padBlendM },
});
const seconds = (performance.now() - t0) / 1000;

let lo = Infinity;
let hi = -Infinity;
for (const h of r.heights) {
  lo = Math.min(lo, h);
  hi = Math.max(hi, h);
}
const masksFile = `${map}.masks.u8`;
const out: HeightmapMeta = {
  ...meta,
  minHeightM: Math.round(lo * 1000) / 1000,
  maxHeightM: Math.round(hi * 1000) / 1000,
  masks: { format: 'u8x2', channels: ['flow', 'deposit'], file: masksFile },
};
writeFileSync(`${OUT}${map}.json`, JSON.stringify(out, null, 2) + '\n');
writeFileSync(`${OUT}${map}.u16`, new Uint8Array(encodeHeightmapU16(r.heights, out)));
writeFileSync(`${OUT}${masksFile}`, new Uint8Array(encodeTerrainMasks({ verticesPerSide: hf.verticesPerSide, ...r })));

let cut = 0;
let deepest = 0;
let land = 0;
hf.heights.forEach((b, k) => {
  if (b <= meta.seaLevelM) return;
  const d = b - r.heights[k]!;
  cut += Math.abs(d);
  deepest = Math.max(deepest, d);
  land++;
});
console.log(
  `${map}: eroded in ${seconds.toFixed(1)} s · ${lo.toFixed(1)}…${hi.toFixed(1)} m · ` +
    `mean |Δh| ${(cut / land).toFixed(2)} m · deepest cut ${deepest.toFixed(1)} m`,
);

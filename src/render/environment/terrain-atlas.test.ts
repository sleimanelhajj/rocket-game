import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { unpackScan } from './terrain-atlas';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';

it('preserves every scan panel and adjacent material when promoting layers', () => {
  const source = new Uint8ClampedArray([
    10, 20, 30, 255, 40, 40, 40, 255, 50, 50, 50, 255, 60, 60, 60, 255, 70, 70, 70, 255, 80, 80, 80, 255,
  ]);
  const color = new Uint8Array(8);
  const detail = new Uint8Array(8);
  unpackScan(source, color, detail, 1, 1);
  expect([...color]).toEqual([0, 0, 0, 0, 10, 20, 30, 40]);
  expect([...detail]).toEqual([0, 0, 0, 0, 50, 60, 70, 80]);
});

it('selects the correct starter atlas rows and expands every texel to full size', () => {
  const source = new Uint8ClampedArray(384 * 256 * 2 * 4);
  source.fill(45, 384 * 256 * 4);
  const color = new Uint8Array(2 * 1024 * 1024 * 4);
  const detail = new Uint8Array(color.length);
  unpackScan(source, color, detail, 1024, 1, true);
  expect(color[color.length / 2 - 1]).toBe(0);
  expect(color[color.length / 2]).toBe(45);
  expect(detail.at(-1)).toBe(45);
});

it('checks the original maps against the terrain provenance manifest and the WebP atlas dimensions', () => {
  const path = 'assets-src/textures/';
  const manifest = readFileSync(path + 'highlands/sources.sha256', 'utf8')
    .trim()
    .split(/\r?\n/);
  expect(manifest).toHaveLength(40);
  for (const line of manifest) {
    const [sha, url] = line.split('  ');
    const name = url!.split('/').at(-1)!;
    const source = existsSync(path + name) ? path + name : path + 'highlands/' + name;
    expect(createHash('sha256').update(readFileSync(source)).digest('hex')).toBe(sha);
  }
  function check(file: string, width: number, height: number) {
    const bytes = readFileSync('public' + TERRAIN_MATERIAL_CONFIG.scanDirectory + file + '.webp');
    expect(bytes.toString('ascii', 8, 16)).toBe('WEBPVP8 ');
    expect(bytes.readUInt16LE(26)).toBe(width);
    expect(bytes.readUInt16LE(28)).toBe(height);
  }
  check('starter', 384, 2560);
  check('cirques-starter', 384, 384);
  check('cirques', 3072, 3072);
  for (let i = 0; i < 10; i++) check('stratum-' + i, 3072, 2048);
});

it('bounds the release terrain payload and preserves panel layout', () => {
  let total = 0;
  for (const layer of ['cirques', ...Array.from({ length: 10 }, (_, i) => 'stratum-' + i)]) {
    const path = 'assets/runtime/medium/textures/terrain/highlands/' + layer + '.webp';
    const bytes = readFileSync(path);
    expect(bytes.readUInt16LE(26)).toBe(1536);
    expect(bytes.readUInt16LE(28)).toBe(layer === 'cirques' ? 1536 : 1024);
    total += bytes.length;
  }
  expect(total).toBeLessThan(7_000_000);
});

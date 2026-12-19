import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['column-order', 'base-fallen'])('ships a complete short Voss call for %s', (name) => {
  const mp3 = readFileSync(`public/assets/audio/${name}.mp3`);
  expect(mp3.length).toBeLessThan(130_000);
  // MPEG-1 Layer III at 128 kbps and 48 kHz uses 384 bytes per 1152 samples.
  const frames = mp3.length / 384;
  expect(Number.isInteger(frames)).toBe(true);
  expect(frames * 0.024).toBeGreaterThan(4);
  expect(frames * 0.024).toBeLessThan(8);
  for (let offset = 0; offset < mp3.length; offset += 384) {
    expect(mp3.readUIntBE(offset, 3)).toBe(0xfffb94);
    expect(mp3.readUInt8(offset + 3) >> 6).toBeLessThan(2);
  }
});

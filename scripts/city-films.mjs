import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const dir = process.argv[2];
assert(dir, 'Provide a frame directory or --test');
const seen = new Set();
for (const key of ['Command', 'Research', 'CityHQ']) {
  const file = path.resolve('public/assets/intel', key + '.webm');
  if (dir !== '--test' && key !== 'Command') {
    execFileSync(ffmpeg, [
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      '24',
      '-i',
      path.join(dir, key, '%04d.jpg'),
      '-frames:v',
      '108',
      '-an',
      '-vf',
      'scale=1024:576:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
      '-colorspace',
      'bt709',
      '-color_trc',
      'bt709',
      '-color_primaries',
      'bt709',
      '-c:v',
      'libvpx-vp9',
      '-crf',
      '24',
      '-b:v',
      '2100k',
      '-g',
      '48',
      '-row-mt',
      '1',
      '-threads',
      '8',
      '-cpu-used',
      '4',
      file,
    ]);
  }
  assert.equal(readFileSync(file).readUInt32BE(), 0x1a45dfa3);
  const {
    status,
    stdout: data,
    stderr: info,
  } = spawnSync(ffmpeg, ['-hide_banner', '-xerror', '-i', file, '-map', '0:v:0', '-f', 'framemd5', '-'], { encoding: 'utf8' });
  assert.equal(status, 0, info);
  assert.match(info, /Video: vp9/);
  assert.match(info, /Duration: 00:00:04\.5[01]/);
  if (dir === '--test') assert.match(info, /Audio: opus/);
  assert.match(data, /#dimensions 0: 1024x576/);
  assert.match(data, /#tb 0: 1\/24/);
  const frames = data
    .trim()
    .split('\n')
    .filter((line) => !line.startsWith('#'));
  assert.equal(frames.length, 108);
  const hashes = frames.map((line) => line.split(',').at(-1));
  assert.equal(new Set(hashes).size, 108);
  assert(!seen.has(hashes[54]));
  seen.add(hashes[54]);
  console.log(key, 'decoded');
}

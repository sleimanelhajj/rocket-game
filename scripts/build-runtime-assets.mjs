/**
 * Offline, from the repository root:
 * npm install --prefix <tools> meshoptimizer@1.2.0 sharp@0.35.6
 * node scripts/build-runtime-assets.mjs <tools>
 * For the vertex-painted course alone: node scripts/build-runtime-assets.mjs . --course-only
 * Neither the encoders nor the authoring exports ship with the production app.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const require = createRequire(resolve(process.argv[2] ?? '.', 'package.json'));
const courseOnly = process.argv[3] === '--course-only';
const sharp = courseOnly ? undefined : require('sharp');
const { MeshoptEncoder, MeshoptDecoder } = require('meshoptimizer');
sharp?.concurrency(2);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const ext = 'EXT_meshopt_compression';
const webp = 'EXT_texture_webp';
const original = (file) => readFileSync('public/assets/' + file);
function save(name, data) {
  const path = 'assets/runtime/' + name;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  console.log(name, data.length, name.endsWith('.glb') ? gzipSync(data, { level: 9 }).length : '');
}
function openModel(name) {
  const bytes = original('models/' + name + '.glb');
  const end = 20 + bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, end));
  function view(index) {
    const { byteOffset = 0, byteLength, byteStride } = json.bufferViews[index];
    assert.equal(byteStride, undefined);
    const offset = end + 8 + byteOffset;
    return bytes.subarray(offset, offset + byteLength);
  }
  return { json, view };
}

// Preserve the original attribute order, primitive boundaries, transforms, UVs and wind weights.
// Each Blender export stores one tightly packed buffer view per accessor or embedded image.
async function encodeModel(name) {
  const { json, view } = openModel(name);
  const used = [...json.accessors, ...(json.images ?? [])].map((a) => a.bufferView);
  assert.equal(new Set(used).size, json.bufferViews.length);
  assert.equal(used.length, json.bufferViews.length);
  const chunks = [];
  let offset = 0;
  let decoded = 0;
  function append(bytes) {
    const range = { buffer: 0, byteOffset: offset, byteLength: bytes.length };
    const padding = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, Buffer.alloc(padding));
    offset += bytes.length + padding;
    return range;
  }
  const encodedAccessors = new Set();
  function encode(index, semantic) {
    // Several woodland primitives share the same index accessor.
    if (encodedAccessors.has(index)) return;
    encodedAccessors.add(index);
    const a = json.accessors[index];
    const { count, bufferView } = a;
    assert(!a.byteOffset);
    const mode = semantic === 'indices' ? 'INDICES' : 'ATTRIBUTES';
    const filter = semantic === 'NORMAL' ? 'OCTAHEDRAL' : 'NONE';
    let bytes = view(bufferView);
    if (filter === 'OCTAHEDRAL') {
      assert.equal(a.componentType, 5126);
      const values = new Float32Array(bytes.buffer, bytes.byteOffset, count * 3);
      const normal = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) normal.set(values.subarray(i * 3, i * 3 + 3), i * 4);
      a.componentType = 5122;
      a.normalized = true;
      bytes = MeshoptEncoder.encodeFilterOct(normal, count, 8, 12);
    }
    const byteStride = bytes.length / count;
    const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, count, byteStride, mode);
    const check = new Uint8Array(bytes.length);
    MeshoptDecoder.decodeGltfBuffer(check, count, byteStride, encoded, mode);
    assert.deepEqual(check, new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length));
    json.bufferViews[bufferView] = {
      buffer: 1,
      byteOffset: decoded,
      byteLength: bytes.length,
      target: json.bufferViews[bufferView].target,
      byteStride: mode === 'ATTRIBUTES' ? byteStride : undefined,
      extensions: { [ext]: { ...append(encoded), byteStride, count, mode, filter } },
    };
    decoded += Math.ceil(bytes.length / 4) * 4;
  }
  for (const mesh of json.meshes) {
    for (const primitive of mesh.primitives) {
      for (const [semantic, index] of Object.entries(primitive.attributes)) encode(index, semantic);
      encode(primitive.indices, 'indices');
    }
  }
  assert.equal(encodedAccessors.size, json.accessors.length);
  const extensions = [ext, 'KHR_mesh_quantization'];
  if (json.images) {
    extensions.push(webp);
    for (const image of json.images) {
      const bytes = view(image.bufferView);
      const input = sharp(bytes);
      const { hasAlpha, width } = await input.metadata();
      // Preserve every alpha sample of the side, top and near foliage cutouts.
      if (!hasAlpha && width > 768) input.resize(768);
      const output = await input
        .webp({ quality: hasAlpha ? 92 : 90, alphaQuality: 100, smartSubsample: true })
        .toBuffer();
      if (hasAlpha) {
        const alpha = (data) => sharp(data).extractChannel('alpha').raw().toBuffer();
        assert((await alpha(bytes)).equals(await alpha(output)), image.name);
      }
      image.mimeType = 'image/webp';
      json.bufferViews[image.bufferView] = append(output);
    }
    for (const texture of json.textures) {
      texture.extensions = { [webp]: { source: texture.source } };
      delete texture.source;
    }
  }
  json.extensionsRequired = json.extensionsUsed = extensions;
  json.buffers = [{ byteLength: offset }, { byteLength: decoded, extensions: { [ext]: { fallback: true } } }];
  const doc = Buffer.from(JSON.stringify(json));
  const padded = Buffer.concat([doc, Buffer.alloc((4 - (doc.length % 4)) % 4, 32)]);
  const header = new Uint32Array([0x46546c67, 2, 28 + padded.length + offset, padded.length, 0x4e4f534a]);
  const binary = new Uint32Array([offset, 0x004e4942]);
  save(
    'models/' + name + '.glb',
    Buffer.concat([Buffer.from(header.buffer), padded, Buffer.from(binary.buffer), ...chunks]),
  );
}

if (courseOnly) {
  await encodeModel('course-01');
} else await buildAll();

async function buildAll() {
  for (const name of [
    'launcher-01',
    'range-apron',
    'course-01',
    'civilian-01',
    'vegetation-preview',
    'vegetation-02',
  ]) {
    await encodeModel(name);
  }

  async function texture(tier, file, width, bytes = original('textures/' + file + '.webp'), quality = 91) {
    const encoded = await sharp(bytes)
      .resize(width)
      .webp({ quality, alphaQuality: 100, smartSubsample: true })
      .toBuffer();
    save(tier + '/textures/' + file + '.webp', encoded);
  }
  const hero = openModel('tomahawk');
  for (const image of hero.json.images) {
    await texture(
      image.name === 'orm' ? 'high' : 'medium',
      'wx17/' + image.name,
      2048,
      hero.view(image.bufferView),
      95,
    );
  }
  for (const tier of ['high', 'medium']) {
    const high = tier === 'high';
    for (const subject of ['lane', 'track', 'village']) {
      const width = subject === 'village' ? (high ? 2048 : 1536) : high ? 768 : 512;
      for (const channel of ['color', 'normal', 'arm']) {
        await texture(tier, 'rural/' + subject + '-' + channel, width);
      }
    }
  }
  await texture('high', 'apron/weathering', 1024);
  for (const map of ['aggregate', 'relief']) await texture('medium', 'apron/' + map, 1536);
}

import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardNodeMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
  type Node,
} from 'three/webgpu';
import {
  dot,
  float,
  materialNormal,
  mix,
  normalMap as reliefNormal,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { clamp, createRng, inverseLerp, lerp } from '@/core/math';
import { createNoise2D } from '@/sim/world/noise';
import { wetFor } from './wet-uniforms';
import { wetPavement } from './wet-pavement';
import { hash01 } from './scatter-placement';
import { assetDetailsReady } from '@/core/runtime-assets';

const MAP_SIZE = 512;
const GRAIN_SIZE = 256;
const SLAB_M = 5.5;
const GRAIN_TILE_M = 4.4;
const AMBER = [232, 167, 58] as const;
const CHALK = [219, 217, 199] as const;

function surfaceMap(pixels: Uint8ClampedArray, size: number) {
  const map = new DataTexture(new Uint8Array(pixels.buffer), size, size);
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = 2;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** Chipped perimeter stripes, short radial ticks and four bay corners. Coordinates in metres. */
function marking(x: number, z: number, d: number, radius: number) {
  const inset = radius - d;
  if (Math.abs(inset - 1.7) < 0.27 || Math.abs(inset - 2.23) < 0.075) return AMBER;
  if (inset > 2.55 && inset < 3.15 && Math.abs(Math.sin(12 * Math.atan2(x, z))) < 0.065) return CHALK;
  const dx = 3.55 - Math.abs(x);
  const dz = 5.15 - Math.abs(z);
  if (dx >= 0 && dz >= 0 && dx < 1.47 && dz < 1.47 && Math.min(dx, dz) < 0.155) return CHALK;
  if (Math.abs(dx) < 0.075 && Math.abs(z) > 6.4 && inset > 3.6 && Math.abs(z) % 3 < 1.55) return AMBER;
  return null;
}

function concreteMap(radius: number) {
  const size = MAP_SIZE;
  const bytes = new Uint8ClampedArray(size * size * 4);
  const grain = createRng(342);
  const noise = createNoise2D(772);
  for (let row = 0; row < size; row++) {
    const x = ((row + 0.5) / size - 0.5) * radius * 2;
    const ix = Math.round(x / SLAB_M);
    for (let col = 0; col < size; col++) {
      const z = ((col + 0.5) / size - 0.5) * radius * 2;
      const iz = Math.round(z / SLAB_M);
      const d = Math.sqrt(x * x + z * z);
      const edge = SLAB_M / 2 - Math.max(Math.abs(x - ix * SLAB_M), Math.abs(z - iz * SLAB_M));
      const chips = grain.next();
      const joint = inverseLerp(0.088 + 0.055 * chips, 0.027, edge);
      const damp = noise(x * 0.34, z * 0.34) + 0.42 * noise(x * 1.51, z * 1.51);
      const track = Math.abs(Math.abs(x - 0.0035 * z * z) - 1.04);
      const rubber = inverseLerp(0.32, 0.08, track) * inverseLerp(-1, 3, z) * inverseLerp(20, 9, z);
      const v =
        133 +
        20 * damp +
        15 * (hash01(ix, iz, 2) - 0.5) +
        10 * (chips - 0.5) -
        joint * 27 -
        6 * inverseLerp(0.34, 0, edge) -
        24 * rubber -
        24 * inverseLerp(radius - 1, radius, d);
      const paint = marking(x, z, d, radius);
      const coverage = paint ? clamp(0.76 + 0.29 * damp + chips * 0.2 - 0.84 * joint, 0, 1) : 0;
      const i = (row * size + col) * 4;
      bytes[i] = paint ? lerp(v, paint[0], coverage) : v;
      bytes[i + 1] = paint ? lerp(v + 7, paint[1], coverage) : v + 7;
      bytes[i + 2] = paint ? lerp(v + 8, paint[2], coverage) : v + 8;
      bytes[i + 3] = 211 - 69 * coverage - 19 * rubber + 18 * damp + joint * 22;
    }
  }
  const map = surfaceMap(bytes, size);
  map.name = 'apron-albedo-roughness';
  map.colorSpace = SRGBColorSpace;
  return map;
}

/** Tileable central differences from the aggregate height, with fine pores in alpha. */
function aggregateMap(radius: number) {
  const size = GRAIN_SIZE;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const grain = createRng(55);
  const h = Float32Array.from({ length: size * size }, () => grain.next() - (grain.next() < 0.04 ? 1 : 0));
  const read = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (size * y + x);
      pixels[i] = 128 + 25 * (read(x - 1, y) - read(x + 1, y));
      pixels[i + 1] = 128 + 25 * (read(x, y - 1) - read(x, y + 1));
      pixels[i + 2] = 254;
      pixels[i + 3] = 94 + 78 * read(x, y);
    }
  }
  const map = surfaceMap(pixels, size);
  map.name = 'apron-aggregate';
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.setScalar((2 * radius) / GRAIN_TILE_M);
  return map;
}

export function createApronMaterial(radius: number, weather?: Node<'vec3'>) {
  const map = concreteMap(radius);
  const normalMap = aggregateMap(radius);
  const mat = new MeshStandardNodeMaterial({ map, normalMap });
  const paving = texture(map);
  const grain = texture(normalMap).a;
  const rain = weather?.x ?? float(0);
  mat.colorNode = vec4(paving.rgb.mul(grain.mul(0.52).add(0.74)).mul(rain.mul(-0.29).add(1)), 1);
  mat.roughnessNode = mix(paving.a, paving.a.mul(0.45), rain);
  const wet = wetFor(weather);
  if (wet) {
    const base = paving.rgb.mul(grain.mul(0.52).add(0.74));
    wetPavement(mat, wet, 'concrete', vec4(base, 1), paving.a, materialNormal, grain.sub(0.5).mul(-0.17));
  }
  let released = false;
  const sources: Texture[] = [];
  // Background upgrades. The worn lane markings and roughness exist on the very first frame.
  if (typeof document !== 'undefined') {
    const loader = new TextureLoader();
    const scan = async (name: string) => {
      const t = await loader.loadAsync(import.meta.env.BASE_URL + 'assets/textures/apron/' + name + '.webp');
      if (released) {
        t.dispose();
        return t;
      }
      t.wrapS = t.wrapT = RepeatWrapping;
      t.anisotropy = 2;
      if (name === 'aggregate') t.colorSpace = SRGBColorSpace;
      sources.push(t);
      return t;
    };
    void assetDetailsReady(1)
      .then(() =>
        released ? undefined : Promise.all([scan('aggregate'), scan('relief'), scan('weathering')]),
      )
      .then((maps) => {
        if (!maps || released) return;
        const [albedo, relief, wear] = maps;
        const p = uv().mul((radius * 2) / 5.5);
        const a = texture(albedo, p);
        const b = texture(
          albedo,
          vec2(p.x.mul(0.74).add(p.y.mul(0.59)), p.y.mul(0.74).sub(p.x.mul(0.59))).add(0.3),
        );
        const grain = texture(relief, p);
        const fracture = texture(wear, uv());
        const aggregate = mix(a.rgb, b.rgb, 0.26)
          .mul(vec3(3.65, 3.84, 4.18))
          .add(0.18);
        const edge = mix(vec3(0.68, 0.58, 0.33), vec3(1), fracture.b);
        const chip = dot(grain.rg.sub(0.5), grain.rg.sub(0.5));
        const pavingShade = paving.rgb
          .mul(aggregate)
          .mul(fracture.r)
          .mul(edge)
          .mul(float(1).sub(chip.mul(1.7)).max(0.52));
        mat.colorNode = vec4(pavingShade.mul(rain.mul(-0.31).add(1)), 1);
        const xy = grain.rg.mul(2).sub(1);
        const scanNormal = reliefNormal(
          vec3(grain.rg, float(1).sub(dot(xy, xy)).max(0.02).sqrt().mul(0.5).add(0.5)),
          vec2(0.64),
        );
        mat.normalNode = scanNormal;
        const dry = mix(paving.a, grain.b, 0.48).mul(fracture.g.mul(0.5).add(0.52));
        mat.roughnessNode = mix(dry, dry.mul(0.44), rain);
        if (wet) {
          const pores = float(1)
            .sub(fracture.r)
            .mul(0.22)
            .add(float(0.81).sub(grain.b).mul(0.09))
            .sub(chip.mul(0.68));
          wetPavement(mat, wet, 'concrete', vec4(pavingShade, 1), dry, scanNormal, pores);
        }
        mat.needsUpdate = true;
      })
      .catch(() => {
        /* retain baked paving and the fallback aggregate */
      });
  }
  mat.addEventListener('dispose', () => {
    released = true;
    sources.forEach((t) => t.dispose());
    map.dispose();
    normalMap.dispose();
  });
  return mat;
}

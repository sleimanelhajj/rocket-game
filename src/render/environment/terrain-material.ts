/** Shared WebGPU/WebGL2 mountain and lowland surface graph. See docs/geology-assets.md. */
import {
  BufferAttribute,
  BufferGeometry,
  DataArrayTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardNodeMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type DataTexture,
  type Node,
} from 'three/webgpu';
import {
  abs,
  attribute,
  cameraPosition,
  cameraViewMatrix,
  dot,
  dFdx,
  dFdy,
  float,
  Fn,
  If,
  int,
  mix,
  normalWorldGeometry,
  positionWorld,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { SURFACE_DETAIL, type DetailNormalMode, type TerrainMaterialConfig } from '@/config/terrain-material';
import type { Heightfield } from '@/sim/world/heightfield';
import type { TerrainMasks } from '@/sim/world/terrain-masks';
import { buildSmoothTerrainGeometryData, type TerrainRegion } from './terrain-smooth-geometry';
import { loadCirques, releaseCirques } from './highland-sky-range';
import { wetFor } from './wet-uniforms';
import { landUse } from './terrain-land-use';
import { createStrataTexture, terrainDetail } from './terrain-detail';

import { imagePanels, unpackScan } from './terrain-atlas';
import { depositSource } from './terrain-surface';
export interface TerrainTextures {
  readonly ready?: Promise<void>;
  readonly tint: DataArrayTexture;
  readonly detail: DataArrayTexture;
  readonly relief: DataTexture;
}
export function createSmoothTerrainGeometry(
  hf: Heightfield,
  stride: number,
  seaLevelM: number,
  layers: TerrainMaterialConfig,
  region?: TerrainRegion,
  skirtM?: number,
  masks?: TerrainMasks | null,
): BufferGeometry {
  const d = buildSmoothTerrainGeometryData(hf, {
    stride,
    seaLevelM,
    layers,
    masks: masks ?? null,
    ...(region ? { region } : {}),
    ...(skirtM ? { skirtM } : {}),
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(d.positions, 3));
  g.setAttribute('normal', new BufferAttribute(d.normals, 3));
  g.setAttribute('splat', new BufferAttribute(d.splat, 4));
  g.setAttribute('drainage', new BufferAttribute(d.drainage, 2));
  g.setAttribute('burn', new BufferAttribute(new Float32Array(d.vertexCount), 1));
  if (masks) depositSource.set(g, { deposit: masks.deposit, seaLevelM, layers });
  g.setIndex(new BufferAttribute(d.indices, 1));
  g.computeBoundingSphere();
  return g;
}

// Array order is pinned by scripts/build-highland-materials.py.
const SETS = [
  'grass',
  'straw',
  'leaves',
  'tilth',
  'shingle',
  'limestone',
  'moss',
  'snow',
  'pasture',
  'scree',
] as const;
type Scan = (typeof SETS)[number];
const SIZE = import.meta.env.PROD ? 512 : 1024;

/** Packing the layers into arrays leaves samplers free for the sky probe and shadows. */
function readArray(data: Uint8Array, color: boolean) {
  const array = new DataArrayTexture(data, SIZE, SIZE, SETS.length);
  array.name = color ? 'albedo-roughness' : 'normal-occlusion-height';
  array.wrapS = array.wrapT = RepeatWrapping;
  if (color) array.colorSpace = SRGBColorSpace;
  array.generateMipmaps = true;
  array.minFilter = LinearMipmapLinearFilter;
  array.magFilter = LinearFilter;
  // The rotated scan already contributes two trilinear footprints on most surfaces.
  array.anisotropy = 1;
  array.needsUpdate = true;
  return array;
}

export async function loadTerrainTextures(layers: TerrainMaterialConfig): Promise<TerrainTextures | null> {
  const directory = layers.scanDirectory;
  const [starter, relief] = await Promise.allSettled([
    imagePanels(directory + 'starter.webp', 384, 256 * SETS.length),
    loadCirques(),
  ]);
  if (starter.status !== 'fulfilled' || relief.status !== 'fulfilled') {
    if (relief.status === 'fulfilled') releaseCirques(relief.value);
    for (const result of [starter, relief]) {
      if (result.status === 'rejected')
        console.warn('Terrain scans unavailable, using vertex colours:', result.reason);
    }
    return null;
  }
  const colors = new Uint8Array(SIZE * SIZE * SETS.length * 4);
  const normals = new Uint8Array(colors.length);
  for (let i = 0; i < SETS.length; i++) unpackScan(starter.value, colors, normals, SIZE, i, true);
  const tint = readArray(colors, true);
  const detail = readArray(normals, false);
  const changed: number[] = [];
  // An array's first upload must include every starter layer, even if a decode
  // completes before the first draw. Later uploads only transfer changed layers.
  const resident = new Set<DataArrayTexture>();
  for (const map of [tint, detail])
    map.onUpdate = () => {
      resident.add(map);
    };
  const stop = new AbortController();
  tint.addEventListener('dispose', () => stop.abort());
  // Two decodes at a time bound temporary memory. Publish an early upgrade for
  // the dominant grass and forest layers, then complete the remaining terrain.
  const upgrade = async (i: number) => {
    try {
      const data = await imagePanels(directory + 'stratum-' + i + '.webp', SIZE * 3, SIZE * 2, stop.signal);
      if (!stop.signal.aborted) {
        unpackScan(data, colors, normals, SIZE, i);
        changed.push(i);
      }
    } catch (error) {
      if (!stop.signal.aborted) console.warn('Retaining starter terrain scan', SETS[i], error);
    }
  };
  const ready = (async () => {
    for (const [a, b] of [
      [0, 2],
      [1, 4],
      [8, 9],
      [5, 3],
      [6, 7],
    ] as const) {
      if (stop.signal.aborted) return;
      await Promise.all([upgrade(a), upgrade(b)]);
      if ((a === 0 || a === 6) && !stop.signal.aborted && changed.length > 0) {
        for (const map of resident) {
          for (const layer of changed) map.addLayerUpdate(layer);
          map.needsUpdate = true;
        }
        changed.length = 0;
      }
    }
    await relief.value.ready;
  })();
  return { tint, detail, relief: relief.value, ready };
}
export function disposeTerrainTextures(tex: TerrainTextures) {
  tex.tint.dispose();
  tex.detail.dispose();
  releaseCirques(tex.relief);
}

type F = Node<'float'>;
type V2 = Node<'vec2'>;
type V3 = Node<'vec3'>;
type V4 = Node<'vec4'>;
interface Surface {
  readonly tint: V4;
  readonly detail: V4;
}

function blend(a: Surface, b: Surface, w: F): Surface {
  return { tint: mix(a.tint, b.tint, w), detail: mix(a.detail, b.detail, w) };
}

/** Displaced grain breaks through the blend first. Convex blends retain
 * full coverage even when two scans meet in equally low cavities. */
function settle(a: Surface, b: Surface, w: F): Surface {
  const influence = w.mul(float(1).sub(w)).mul(1.8);
  return blend(a, b, w.add(b.detail.w.sub(a.detail.w).mul(influence)).clamp(0, 1));
}

function dyed(a: Surface, rgb: V3): Surface {
  return { tint: vec4(a.tint.rgb.mul(rgb), a.tint.a), detail: a.detail };
}

// Linear colour and roughness from the calibrated scans, followed by AO and
// displacement. At range the footprint covers most of a small scan, while
// the 116–189 m aerial maps, field edges and mountain relief remain resolved.
const AVERAGE = {
  grass: [0.097, 0.15, 0.039, 0.936, 0.798, 0.462],
  straw: [0.168, 0.144, 0.048, 0.943, 0.855, 0.427],
  leaves: [0.078, 0.049, 0.021, 0.785, 0.688, 0.491],
  tilth: [0.118, 0.072, 0.039, 0.975, 0.766, 0.526],
  shingle: [0.174, 0.151, 0.119, 0.838, 0.725, 0.566],
  limestone: [0.243, 0.239, 0.214, 0.834, 0.97, 0.507],
  moss: [0.094, 0.111, 0.049, 0.806, 0.85, 0.538],
  snow: [0.66, 0.71, 0.79, 0.801, 0.55, 0.535],
} as const;

function samples(
  maps: TerrainTextures,
  layers: TerrainMaterialConfig,
  antiTiling: boolean,
  noise: F,
  mode: DetailNormalMode,
  near: F,
) {
  const cfg = layers.antiTiling;
  const r = (cfg.rotationDeg * Math.PI) / 180;
  const c = Math.cos(r),
    s = Math.sin(r);
  const scan = (name: Scan, uv: V2, coverage: F = float(1)): Surface => {
    const index = int(SETS.indexOf(name));
    if (mode === 'ultra' || name === 'pasture' || name === 'scree') {
      return { tint: texture(maps.tint, uv).depth(index), detail: texture(maps.detail, uv).depth(index) };
    }
    const [r, g, b, roughness, ao, height] = AVERAGE[name];
    const read = (map: DataArrayTexture, average: V4) =>
      Fn(() => {
        // Compute explicit derivatives outside divergent control flow for both APIs.
        const dx = dFdx(uv).toVar();
        const dy = dFdy(uv).toVar();
        const result = average.toVar();
        If(near.greaterThan(0).and(coverage.greaterThan(0.001)), () => {
          result.assign(mix(average, texture(map, uv).depth(index).grad(dx, dy), near));
        });
        return result;
      })();
    const detail = vec4(0.5, 0.5, ao, height);
    const normal =
      name === 'grass' ||
      name === 'limestone' ||
      name === 'shingle' ||
      (mode === 'full' && name === 'leaves');
    return {
      tint: read(maps.tint, vec4(r, g, b, roughness)),
      detail: normal ? read(maps.detail, detail) : detail,
    };
  };
  const tiled = (name: Scan, uv: V2, coverage?: F): Surface => {
    const a = scan(name, uv, coverage);
    if (!antiTiling || (mode !== 'ultra' && name !== 'grass' && name !== 'shingle')) return a;
    const rotated = vec2(uv.x.mul(c).sub(uv.y.mul(s)), uv.x.mul(s).add(uv.y.mul(c)))
      .mul(cfg.scale)
      .add(vec2(...cfg.offset));
    const b = scan(name, rotated, coverage);
    // The inverse rotation puts tangent-space normal XY back in the first basis.
    const x = b.detail.x.sub(0.5);
    const y = b.detail.y.sub(0.5);
    const xy = vec2(x.mul(c).add(y.mul(s)), y.mul(c).sub(x.mul(s))).add(0.5);
    return blend(
      a,
      { tint: b.tint, detail: vec4(xy, b.detail.zw) },
      smoothstep(cfg.blendLow, cfg.blendHigh, noise),
    );
  };
  return { scan, tiled };
}

/** Blend colour, roughness, occlusion and the projected normal together. */
function cliffStone(
  material: MeshStandardNodeMaterial,
  source: ReturnType<typeof samples>,
  full: boolean,
  face: F,
  ultra: boolean,
) {
  if (!ultra) {
    // A projection across the bedding avoids stretching the vertical axis.
    const uv = positionWorld.xz.add(vec2(0.56, -0.67).mul(positionWorld.y)).div(4.6);
    const stone = source.scan('limestone', uv, face);
    const offset = vec3(stone.detail.x.sub(0.5), 0, stone.detail.y.sub(0.5)).mul(2);
    return { stone, offset };
  }
  const top = source.tiled('limestone', positionWorld.xz.div(4.6));
  const normal = normalWorldGeometry;
  const c = SURFACE_DETAIL.cliffs;
  const a = source.scan('limestone', positionWorld.zy.div(5.3));
  const b = source.scan('limestone', positionWorld.xy.div(5.3));
  const axes = abs(normal).pow(4);
  const weight = axes.div(dot(axes, vec3(1)));
  const result = {
    tint: a.tint.mul(weight.x).add(top.tint.mul(weight.y)).add(b.tint.mul(weight.z)),
    detail: a.detail.mul(weight.x).add(top.detail.mul(weight.y)).add(b.detail.mul(weight.z)),
  };
  const vertical = a.detail.g.sub(0.5).mul(weight.x).add(b.detail.g.sub(0.5).mul(weight.z));
  const offset = vec3(b.detail.r.sub(0.5).mul(weight.z), vertical, a.detail.r.sub(0.5).mul(weight.x))
    .mul(c.normalStrength)
    .add(vec3(top.detail.x.sub(0.5), 0, top.detail.y.sub(0.5)).mul(weight.y))
    .mul(2);
  if (!full) return { stone: result, offset };
  const strata = createStrataTexture();
  material.addEventListener('dispose', () => strata.dispose());
  const uv = vec2(positionWorld.x.add(positionWorld.z).div(c.widthM), positionWorld.y.div(c.heightM));
  const sediment = texture(strata, uv)
    .r.mul(2 * c.contrast)
    .add(1 - c.contrast);
  return { stone: dyed(result, vec3(sediment)), offset };
}

export function createTexturedTerrainMaterial(
  textures: TerrainTextures,
  layers: TerrainMaterialConfig,
  seaLevelM: number,
  seaFloorM: number,
  normalMode: DetailNormalMode = 'full',
  grassVariation = 0,
  antiTiling = false,
  weather?: V3,
): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial();
  const p = positionWorld.xz;
  const distance = positionWorld.sub(cameraPosition).length();
  const h = positionWorld.y.sub(seaLevelM);
  const slope = float(1).sub(normalWorldGeometry.y);
  const splat = attribute('splat', 'vec4');
  const drainage = attribute('drainage', 'vec2');
  const relief = (uv: V2) => texture(textures.relief, uv);
  // Disjoint scales carry structure between one-metre scans and the sparse
  // heightfield. Reorient the second sample to avoid parallel ridge systems.
  const folded = relief(p.div(3761));
  const fold = folded.r.sub(0.35);
  const veins = relief(vec2(p.y.add(p.x.mul(0.37)), p.x.negate()).div(895));
  const fault = veins.r.sub(0.35);
  const grit = relief(p.div(117.5));
  const grain = grit.r.sub(0.35).mul(2.5);
  const land = landUse(material, h, slope, grain, distance);
  const { field, woods, hedge, value } = land;
  const noise = value(p, layers.antiTiling.noiseTiles * 2.8).add(grain.mul(0.16));
  const ultra = normalMode === 'ultra';
  const near = float(1).sub(smoothstep(layers.normalFadeStartM, layers.normalFadeEndM, distance));
  const source = samples(textures, layers, antiTiling, noise, normalMode, near);
  const { scan, tiled } = source;
  const detail = terrainDetail(normalMode);
  const pasture = value(p, layers.grassVariationScaleM);
  const moisture = drainage.x
    .mul(0.88)
    .add(pasture.mul(0.46))
    .add(fold.mul(-0.51))
    .add(woods.mul(0.25))
    .add(fault.mul(-0.38))
    .clamp(0, 1);
  const dry = smoothstep(0.56, 0.96, float(0.75).sub(moisture).add(grain.mul(0.3)).add(fault));
  const meadow = tiled('grass', p.div(2.74));
  const straw = scan('straw', p.div(3.2), dry);
  const grass = settle(meadow, straw, dry.mul(0.46).mul(float(1).sub(field)));
  const snow = scan('snow', p.div(7), splat.w);
  const large = tiled('pasture', p.div(116));

  // Alternating beds across the fall line interrupt the long slopes of the
  // sparse gameplay mesh. Offset the large mineral map along the bedding.
  const ledges = relief(vec2(p.x.mul(0.47).sub(p.y.mul(0.83)), h.mul(1.73).add(fold.mul(106))).div(608));
  const cut = ledges.r.sub(0.35);
  const fracture = fault.mul(0.35).add(cut.mul(0.7)).add(grain.mul(0.18));
  const cliffs = tiled('scree', p.add(vec2(h.mul(0.56), h.mul(-0.67))).div(189));

  const loose = smoothstep(0.58, 0.84, moisture.add(grain.mul(0.31)).add(fault));
  const tilled = loose.mul(0.37).mul(land.rural).max(land.soil);
  const tilth = scan('tilth', p.div(2.32), tilled);
  const earth = settle(grass, tilth, tilled);
  const shade = smoothstep(0.22, 0.93, woods.add(grain.mul(0.4)).add(fault));
  const leaves = tiled('leaves', p.div(2.39), shade);
  const moss = scan('moss', p.div(3.7), shade.max(splat.x).max(float(1).sub(smoothstep(0, 10, h))));
  const duff = settle(leaves, moss, smoothstep(0.46, 0.91, moisture.add(grain.mul(0.53))));
  const floor = settle(earth, duff, shade.mul(0.82));
  const understorey = dyed(floor, vec3(1.05, 1.24, 1.04).mul(float(1).add(woods.mul(0.29))));
  // Foliage replaces the view of fallen leaves as individual canopies recede.
  const distantWoods = smoothstep(69, 335, distance).mul(woods);
  const canopy = mix(vec3(1), vec3(0.33, 0.65, 0.62), distantWoods);
  const desiccate = mix(vec3(1), vec3(...layers.grassVariationTint), dry.mul(grassVariation));
  const pattern = large.tint.rgb.div(vec3(0.106, 0.128, 0.051)).clamp(0.46, 1.77);
  const pastureTint = mix(vec3(1), pattern, float(0.51).sub(field.mul(0.34)));
  const grassland = dyed(
    understorey,
    land.tint
      .mul(canopy)
      .mul(pastureTint)
      .mul(desiccate)
      .mul(float(1.07).add(fold.mul(0.54)).add(fault.mul(0.35)).add(grain.mul(0.16)).max(0.64)),
  );
  const wet = SURFACE_DETAIL.wetSand;
  const waterline = float(1).sub(smoothstep(0, wet.dryAtM, h));
  const bright = mix(vec3(1.6, 1.68, 1.46), vec3(1.17, 1.24, 1.19), smoothstep(-0.29, 0.17, fold.add(fault)));
  const bench = smoothstep(189, 493, h.add(fracture.mul(140))).mul(0.069);
  const chutes = slope.add(bench).add(fold.mul(0.09)).add(fault.mul(0.095)).add(fracture.mul(0.21));
  const face = smoothstep(0.113, 0.224, chutes).max(splat.z.mul(smoothstep(0.019, 0.136, chutes)));
  const { stone, offset } = cliffStone(material, source, detail.cliff, face, ultra);
  const treeline = h.add(fault.mul(143)).add(grain.mul(53)).add(fold.mul(121));
  const pine = smoothstep(147, 248, treeline)
    .mul(float(1).sub(smoothstep(353, 462, treeline)))
    .mul(float(1).sub(smoothstep(0.09, 0.24, chutes)))
    .mul(smoothstep(-0.27, 0.06, fracture.add(woods.mul(0.53)).sub(fold)));
  const subalpine = dyed(grassland, mix(vec3(1), vec3(0.22, 0.36, 0.49), pine));
  const scree = drainage.y
    .mul(0.76)
    .add(smoothstep(0.035, 0.096, slope).mul(0.46))
    .mul(float(1).sub(smoothstep(0.12, 0.29, slope)));
  const bed = splat.x.max(scree.mul(0.79).mul(face));
  const talus = smoothstep(0.042, 0.116, slope)
    .mul(float(1).sub(smoothstep(0.14, 0.248, slope)))
    .mul(smoothstep(-0.07, 0.17, fracture))
    .mul(smoothstep(138, 241, h));
  const fans = settle(subalpine, cliffs, talus.mul(0.76));
  const mineral = settle(stone, cliffs, smoothstep(25, 161, distance).mul(0.76));
  const granite = dyed(
    mineral,
    mix(
      vec3(0.65, 0.71, 0.7),
      vec3(1.27, 1.42, 1.52),
      smoothstep(-0.26, 0.3, fold.mul(0.61).add(fracture).add(cut)),
    ),
  );
  const outcrop = settle(fans, granite, face);
  const fringe = float(1).sub(smoothstep(1.15, 5.9, h.add(grain.mul(1.8)).add(fault.mul(4.7))));
  const chips = tiled('shingle', p.div(3.12), bed.max(fringe));
  const bank = dyed(chips, bright.mul(mix(float(1), float(wet.diffuse), waterline)));
  const wrack = smoothstep(0.47, 0.8, moisture.add(fault).add(grain.mul(0.37)));
  const coastal = settle(bank, moss, wrack.mul(0.62).mul(smoothstep(0.58, 2.8, h)));
  const base = settle(
    outcrop,
    coastal,
    bed
      .mul(0.6)
      .max(fringe)
      .max(bed.mul(smoothstep(7, 15, h))),
  );
  const frost = splat.w.mul(smoothstep(-0.31, 0.19, fault.add(fold).add(grain.mul(0.44))));
  // A short, well-watered sward on low level ground eases the transition
  // from close grass blades into the grass texture at the apron perimeter.
  const flats = smoothstep(7.5, 11.5, h)
    .mul(float(1).sub(smoothstep(14, 23, h)))
    .mul(float(1).sub(smoothstep(0.005, 0.04, slope)))
    .mul(float(1).sub(woods.mul(0.69)));
  const lawn = dyed(meadow, vec3(0.78, 1.07, 0.76).mul(pastureTint));
  const surface = settle(settle(base, lawn, flats.mul(0.69)), snow, frost);
  const depth = h
    .negate()
    .div(seaLevelM - seaFloorM)
    .clamp(0, 1);
  const rain = weather ? weather.x.mul(float(1).sub(frost)) : float(0);
  const wetSurface = wetFor(weather);
  let clouds: F = float(1);
  if (weather && wetSurface) {
    const shadowUV = p.sub(vec2(8.8, 6.6).mul(weather.z)).div(650);
    const shade = texture(wetSurface.atlas, shadowUV.div(6)).r;
    const cover = smoothstep(0.71, 1.05, shade.add(weather.y.mul(0.63)));
    // Direct lighting already softens as the cloud deck closes.
    const relief = weather.y.mul(float(1.39).sub(weather.y)).mul(detail.cliff ? 0.62 : 0.43);
    clouds = clouds.sub(cover.mul(relief));
  }

  // Water follows the same erosion channels, height scans and land use as
  // the dry terrain. Broad discolouration outlasts the shallow standing film.
  const earthOrStone = bed.max(tilled).max(fringe).max(face).max(talus);
  const permeable = float(1).sub(earthOrStone);
  const darkening = earthOrStone.mul(0.21).add(0.155).add(moisture.mul(0.089));
  const hollow = moisture
    .mul(0.33)
    .add(drainage.x.mul(0.35))
    .add(float(1).sub(surface.detail.w).mul(0.49))
    .sub(grain.mul(0.26));
  const sealed = bed.max(tilled).max(fringe).max(drainage.x.mul(0.48));
  const pool = smoothstep(0.86, 1.01, hollow.add(rain.mul(0.52)))
    .mul(smoothstep(0.41, 0.99, rain))
    .mul(float(1).sub(smoothstep(0.0004, 0.004, slope)))
    .mul(sealed)
    .mul(near)
    .mul(smoothstep(0.03, 0.3, h));
  const exposure = folded.a.mul(0.71).add(0.45).mul(veins.a.mul(0.55).add(0.57));
  const ao = surface.detail.z.mul(0.76).add(0.24);
  material.colorNode = surface.tint.rgb
    .mul(float(1).sub(attribute('burn', 'float')))
    .mul(ao)
    .mul(clouds)
    .mul(exposure)
    .mul(float(1).sub(depth.mul(layers.underwaterDarken)))
    .mul(float(1).sub(moisture.mul(0.14)))
    .mul(float(1).sub(rain.mul(darkening)).sub(pool.mul(0.16)));
  material.aoNode = ao;
  const diffuse = surface.tint.a.mul(0.83).add(0.165).sub(moisture.mul(0.105)).clamp(0.39, 1);
  const shore = mix(diffuse, float(wet.roughness), waterline.mul(bed));
  const soaked = shore.mul(permeable.mul(0.45).add(0.39)).add(tilled.mul(0.12));
  material.roughnessNode = mix(mix(shore, soaked, rain), float(0.13), pool);
  material.metalness = 0;

  if (normalMode !== 'off') {
    const micro = layers.microNormal;
    const planar = (uv: V2) => vec3(uv.x.sub(0.5), 0, uv.y.sub(0.5)).mul(2);
    const detailOffset = mix(planar(surface.detail.xy), offset, face.mul(float(1).sub(bed)));
    let n = detailOffset.mul(near);
    if (normalMode === 'ultra') {
      const tiny = scan('shingle', p.div(3.12 / micro.tileDivisor));
      n = n.add(
        planar(tiny.detail.xy)
          .mul(micro.strength)
          .mul(float(1).sub(smoothstep(0, micro.fadeEndM, distance))),
      );
    }
    const strength = face.mul(0.55).add(woods.mul(0.14)).add(hedge.mul(0.12)).add(0.081);
    const contour = planar(folded.gb)
      .add(planar(veins.gb).mul(0.68))
      .add(planar(cliffs.detail.rg).mul(0.72))
      .add(planar(grit.gb).mul(0.43));
    const chipsOffset = planar(ledges.gb).mul(face.add(talus.mul(0.35)).mul(0.47));
    const world = normalWorldGeometry.add(n).add(contour.mul(strength)).add(chipsOffset).normalize();
    material.normalNode = cameraViewMatrix
      .mul(vec4(mix(world, vec3(0, 1, 0), pool.mul(0.94)), 0))
      .xyz.normalize();
  }
  return material;
}

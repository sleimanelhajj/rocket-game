import { civilianPlots } from './civilian-plots';
import {
  DataTexture,
  FloatType,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  type Material,
  type Node,
} from 'three/webgpu';
import { abs, float, floor, fract, mix, positionWorld, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import { countryValues } from './terrain-countryside';

type V2 = Node<'vec2'>;
type F = Node<'float'>;

// One kilometre lookup bins cover the full support of each curved clearing.
// The authored districts are disjoint. Store exact metres, not a rasterized edge.
const BIN = 1024;
const WIDTH = 32;
const HEIGHT = 128;
export function plotBins() {
  const data = new Float32Array(WIDTH * HEIGHT * 4);
  for (const plot of civilianPlots) {
    if (plot.kind === 'wind') continue;
    const x = plot.x + (WIDTH / 2) * BIN;
    const z = plot.z + (HEIGHT / 2) * BIN;
    for (let j = Math.floor((z - 256) / BIN); j <= Math.floor((z + 256) / BIN); j++) {
      for (let i = Math.floor((x - 192) / BIN); i <= Math.floor((x + 192) / BIN); i++) {
        const k = (j * WIDTH + i) * 4;
        data.set([plot.x, plot.z, plot.bend, 1], k);
      }
    }
  }
  return new DataTexture(data, WIDTH, HEIGHT, RGBAFormat, FloatType);
}

// Keep coordinates in step with the CPU scatter and farm boundary queries.
export function landUse(material: Material, height: F, slope: F, grain: F, distance: F) {
  const values = new DataTexture(countryValues, 256, 256, RedFormat);
  values.name = 'pasture-region-lookup';
  values.wrapS = values.wrapT = RepeatWrapping;
  values.minFilter = values.magFilter = LinearFilter;
  values.needsUpdate = true;
  material.addEventListener('dispose', () => values.dispose());
  const value = (uv: V2, metres = 1) => texture(values, uv.div(metres).add(0.5).div(256)).r;
  const p = positionWorld.xz;
  const q = vec2(p.y, p.x.negate());
  const broad = value(p.add(vec2(149, 0)), 529)
    .mul(0.39)
    .add(value(q, 157).mul(0.37));
  const canopy = broad.add(value(p, 48).mul(0.17)).add(value(vec2(p.x, p.y.negate()), 14).mul(0.07));

  // Keep a soft grass verge at inhabited plots, including farmland clearings.
  const bins = plotBins();
  bins.needsUpdate = true;
  material.addEventListener('dispose', () => bins.dispose());
  const plot = texture(bins, p.div(vec2(WIDTH * BIN, HEIGHT * BIN)).add(0.5)).level(float(0));
  const delta = p.sub(plot.xy);
  const lane = delta.x.sub(delta.y.div(116).sin().mul(plot.z));
  const d = vec2(lane.div(83), delta.y.div(194));
  const village = d.dot(d).add(float(1).sub(plot.a).mul(2));
  const rural = smoothstep(0.43, 1.25, village.add(grain.mul(0.16)));
  const woods = smoothstep(0.438, 0.618, canopy).mul(rural);
  const warp = value(p, 490).sub(0.5).mul(306).add(value(p.yx, 130).sub(0.5).mul(22));
  const across = p.x.mul(0.39).add(p.y.mul(0.921)).add(warp).div(183);
  const row = floor(across);
  const owner = value(vec2(row, 93));
  const width = owner.mul(158).add(73);
  const along = p.x.mul(0.921).sub(p.y.mul(0.39)).add(value(q, 631).sub(0.5).mul(421)).div(width).add(owner);
  const crop = value(vec2(floor(along), row));
  const edge = float(0.5)
    .sub(abs(fract(across).sub(0.5)))
    .mul(183)
    .min(
      float(0.5)
        .sub(abs(fract(along).sub(0.5)))
        .mul(width),
    );
  const boundary = edge.add(grain.mul(1.3));
  const arable = float(1)
    .sub(smoothstep(0.035, 0.1, slope))
    .mul(float(1).sub(smoothstep(225, 330, height)))
    .mul(smoothstep(7, 19, height))
    .mul(rural)
    .mul(float(1).sub(smoothstep(0.19, 0.53, woods)));
  const field = smoothstep(1.4, 3.1, boundary)
    .mul(arable)
    .mul(smoothstep(0.23, 0.29, crop));
  const hedge = float(1)
    .sub(smoothstep(1, 2.9, boundary))
    .mul(arable);
  const soil = smoothstep(0.88, 0.91, crop).mul(field);
  const pasture = mix(vec3(0.72, 0.99, 0.78), vec3(1.68, 1.31, 0.71), smoothstep(0.27, 0.64, crop));
  const wheat = mix(pasture, vec3(2.67, 1.53, 0.77), smoothstep(0.69, 0.8, crop));
  // Furrows follow a constant bearing on each holding. Aggregate the fine rows at grazing angles.
  const rake = p.x
    .mul(0.921)
    .sub(p.y.mul(0.39))
    .add(p.y.mul(owner.sub(0.5)).mul(0.71));
  const rows = rake
    .mul(6.9)
    .sin()
    .mul(0.14)
    .mul(float(1).sub(smoothstep(32, 155, distance)))
    .add(
      rake
        .mul(0.78)
        .sin()
        .mul(0.061)
        .mul(float(1).sub(smoothstep(380, 970, distance))),
    );
  const swath = rake
    .mul(0.33)
    .sin()
    .mul(0.106)
    .add(rake.mul(0.057).sin().mul(0.055))
    .mul(float(1).sub(smoothstep(1100, 3400, distance)));
  const tint = mix(vec3(1), wheat, field.mul(float(1).sub(soil)))
    .mul(swath.mul(field).add(1))
    .mul(rows.mul(field).add(1))
    .mul(float(1).sub(hedge.mul(0.46)));
  return { rural, field, woods, soil, tint, hedge, value };
}

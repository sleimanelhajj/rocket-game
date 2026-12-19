import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  RepeatWrapping,
  type Camera,
  type Color,
  type Node,
  type Vector3,
} from 'three/webgpu';
import {
  cameraPosition,
  dot,
  float,
  mix,
  positionGeometry,
  smoothstep,
  texture,
  uniform,
  varying,
  vec3,
} from 'three/tsl';

import { imagePanels } from './terrain-atlas';
const SIDE = import.meta.env.PROD ? 768 : 1536;
const PERIOD = 24576;
let shared: ReturnType<typeof openCirques> | undefined;
let users = 0;

async function reliefData(starter: boolean, signal?: AbortSignal) {
  const side = starter ? 192 : SIDE;
  const path = starter ? 'cirques-starter.webp' : 'cirques.webp';
  const source = await imagePanels(
    '/assets/textures/terrain/highlands/' + path,
    side * 2,
    side * 2,
    signal,
    SIDE / side,
  );
  const data = new Uint8Array(SIDE * SIDE * 4);
  const row = SIDE * 4,
    tile = row * SIDE * 2;
  let k = 0;
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const index = y * row * 2 + x * 4;
      data[k++] = source[index]!;
      data[k++] = source[index + row]!;
      data[k++] = source[index + tile]!;
      data[k++] = source[index + tile + row]!;
    }
  }
  return data;
}

async function openCirques() {
  const map = new DataTexture(await reliefData(true), SIDE, SIDE);
  configureCirques(map);
  const stop = new AbortController();
  map.addEventListener('dispose', () => stop.abort());
  const ready = reliefData(false, stop.signal)
    .then((bytes) => {
      if (stop.signal.aborted) return;
      map.image.data = bytes;
      map.needsUpdate = true;
    })
    .catch((error: unknown) => {
      if (!stop.signal.aborted) console.warn('Using the starter relief', error);
    });
  return Object.assign(map, { ready });
}
/** One texture including mipmaps for both the range and the ground. */
export function loadCirques() {
  shared ??= openCirques().catch((error: unknown) => {
    shared = undefined;
    users = 0;
    throw error;
  });
  users++;
  return shared;
}

export function releaseCirques(map: DataTexture) {
  if (--users > 0) return;
  shared = undefined;
  map.dispose();
}
function configureCirques(map: DataTexture) {
  map.name = 'limestone-cirques';
  map.generateMipmaps = true;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.needsUpdate = true;
}

/**
 * Distant geometry only. Traverse from outside in for painter's order, leaving
 * the depth buffer free for all terrain, even at maximum view distance.
 */
const RAYS = 1024;
const RINGS = 96;
const SECTORS = 64;
const PER_SECTOR = (RAYS / SECTORS) * RINGS * 6;

export function rangeMeshData(rays = RAYS, rings = RINGS, sectors = 1) {
  const position = new Float32Array(rays * (rings + 1) * 3);
  // At most half a revolution can wrap. Duplicate only indices so even
  // through north the visible sectors are a single contiguous GPU draw.
  const count = rays * rings * 6;
  const indices = new Uint32Array(sectors === 1 ? count : count + count / 2);
  const width = rays / sectors;
  for (let j = 0; j <= rings; j++) {
    const radius = 4350 * Math.pow(4.75, 1 - j / rings);
    for (let i = 0; i < rays; i++) {
      const a = j * rays + i;
      const angle = (2 * Math.PI * i) / rays;
      position[a * 3] = radius * Math.cos(angle);
      position[a * 3 + 2] = radius * Math.sin(angle);
      if (j === rings) continue;
      const b = j * rays + ((i + 1) % rays);
      let t = (Math.floor(i / width) * width * rings + j * width + (i % width)) * 6;
      indices[t++] = a;
      indices[t++] = a + rays;
      indices[t++] = b;
      indices[t++] = b;
      indices[t++] = a + rays;
      indices[t++] = b + rays;
    }
  }
  if (sectors !== 1) indices.copyWithin(count, 0, count / 2);
  const geometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(position, 3))
    .setIndex(new BufferAttribute(indices, 1));
  geometry.setDrawRange(0, count);
  return geometry;
}

function viewTangent(camera: Camera) {
  const m = camera.projectionMatrix.elements;
  const x = (1 + Math.abs(m[8])) / Math.abs(m[0]);
  const y = (1 + Math.abs(m[9])) / Math.abs(m[5]);
  const perspective = m[15] === 0 && m[11] === -1 && m[1] === 0 && m[4] === 0;
  return perspective && x > 0 && y > 0 ? Math.hypot(x, y) : Infinity;
}

export function rangeInView(camera: Camera) {
  const tangent = viewTangent(camera);
  if (!Number.isFinite(tangent)) return true;
  const m = camera.projectionMatrix.elements;
  const w = camera.matrixWorld.elements;
  // At unit forward depth every ray has world Y within this spread of -w[9].
  // Bound its normalized Y using the longest corner ray, only on the side
  // away from the horizon. Pad the 4350 m inner chords and 0–2790 m heights.
  const spread = Math.abs(w[1] / m[0]) * (1 + Math.abs(m[8])) + Math.abs(w[5] / m[5]) * (1 + Math.abs(m[9]));
  const length = Math.hypot(1, tangent);
  const above = Math.max(0, 2791 - w[13]);
  const below = Math.max(0, w[13] + 1);
  // Post-update rotations from eventMotion and crossingKick total at most 0.077 radians.
  const margin = 0.08;
  return (
    (-w[9] - spread) / length <= above / Math.hypot(4349, above) + margin &&
    (w[9] - spread) / length <= below / Math.hypot(4349, below) + margin
  );
}

/** Select azimuth sectors with the final camera, after any shake. */
export function cullRange(geometry: BufferGeometry, camera: Camera) {
  const w = camera.matrixWorld.elements;
  const tangent = viewTangent(camera);
  const horizontal = Math.hypot(w[8], w[10]);
  const all = PER_SECTOR * SECTORS;
  const sine = tangent / Math.hypot(1, tangent);
  if (!Number.isFinite(tangent + horizontal) || horizontal <= sine) {
    geometry.setDrawRange(0, all);
    return;
  }
  const axis = Math.atan2(-w[10], -w[8]);
  const half = Math.asin(sine / horizontal);
  const scale = SECTORS / (2 * Math.PI);
  const first = Math.floor((axis - half) * scale);
  const n = Math.ceil((axis + half) * scale) - first;
  if (n <= 0 || n > SECTORS / 2) geometry.setDrawRange(0, all);
  else geometry.setDrawRange(((first + SECTORS) % SECTORS) * PER_SECTOR, n * PER_SECTOR);
}

export function createHighlandRange(horizon: Color, sun: Vector3, weather: Node<'vec3'>) {
  const material = new MeshBasicNodeMaterial({ fog: false, depthWrite: false, depthTest: false });
  const mesh = new Mesh(rangeMeshData(RAYS, RINGS, SECTORS), material);
  mesh.onBeforeRender = (_, __, camera) => cullRange(mesh.geometry, camera);
  mesh.name = 'outer-limestone-range';
  mesh.renderOrder = -199;
  mesh.frustumCulled = false;
  mesh.material.visible = false;
  let disposed = false;
  material.addEventListener('dispose', () => {
    disposed = true;
  });
  // A missing relief keeps the existing two more remote skyline layers.
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') return mesh;
  void loadCirques()
    .then((map) => {
      if (disposed) return releaseCirques(map);
      material.addEventListener('dispose', () => releaseCirques(map));
      // Follow the eye with a radial mesh. The height and normals always sample
      // fixed world coordinates, so near buttresses move faster than far peaks.
      const offset = positionGeometry.xz;
      const point = cameraPosition.xz.add(offset);
      const radius = offset.length();
      const shoulder = smoothstep(4350, 8100, radius);
      const relief = texture(map, point.div(PERIOD)).level(float(0)).r;
      const elevation = relief.mul(2730).add(60).mul(shoulder);
      const relative = vec3(offset.x, elevation.sub(cameraPosition.y), offset.y);
      // Compress only the projection distance. The rendered skyline cannot
      // occlude anything with gameplay depth, including coastal water.
      material.positionNode = cameraPosition.add(relative.mul(0.13));
      const uv = varying(point.div(PERIOD));
      const height = varying(elevation);
      const layer = texture(map, uv);
      const crags = texture(map, uv.mul(8.6));
      const fractures = texture(map, uv.mul(35.2));
      const gradient = layer.gb
        .sub(0.5)
        .mul(2)
        .add(crags.gb.sub(0.5).mul(0.64))
        .add(fractures.gb.sub(0.5).mul(0.23));
      const up = float(1).sub(dot(gradient, gradient)).max(0.045).sqrt();
      const n = vec3(gradient.x, up, gradient.y).normalize();
      const sunVector = uniform(sun);
      const sunlit = dot(n, sunVector).max(0);
      // Cool skylight remains in the shadowed gullies while low sun warms
      // the exposed ridges. Keep the distant limit equal to the haze colour.
      const lowSun = float(1).sub(smoothstep(0.09, 0.46, sunVector.y));
      const cool = mix(vec3(0.2, 0.3, 0.41), vec3(0.12, 0.2, 0.32), lowSun);
      const key = mix(vec3(1, 0.96, 0.89), vec3(1.15, 0.68, 0.38), lowSun);
      const scree = smoothstep(890, 1460, height.add(crags.r.mul(490)).sub(up.mul(350)));
      const cliff = smoothstep(0.14, 0.37, float(1).sub(up));
      const stone = mix(vec3(0.36, 0.4, 0.43), vec3(0.73, 0.69, 0.6), crags.r);
      const forest = mix(vec3(0.049, 0.108, 0.105), vec3(0.18, 0.24, 0.13), fractures.r);
      const mountain = mix(forest, stone, scree.max(cliff));
      const snow = smoothstep(1970, 2300, height.add(crags.r.mul(470)).sub(gradient.x.mul(180))).mul(
        smoothstep(0.66, 0.9, up),
      );
      const rock = mix(mountain, vec3(1.04, 1.1, 1.18), snow)
        .mul(layer.a)
        .mul(crags.a.mul(0.59).add(0.57))
        .mul(cool.add(key.mul(sunlit)));
      const range = varying(radius);
      // When looking down on the valley, match the background colour
      // before the distant terrain or ocean can cut through this layer.
      const viewSlope = height.sub(cameraPosition.y).div(range);
      const altitude = smoothstep(0, 430, height).mul(smoothstep(-0.018, 0.087, viewSlope));
      const clarity = float(1)
        .sub(smoothstep(6800, 21500, range).mul(0.68))
        .mul(altitude)
        .mul(float(1).sub(weather.y.mul(0.66)));
      const air = uniform(horizon).rgb;
      const shade = mix(air.mul(vec3(0.28, 0.36, 0.45)), vec3(0.092, 0.125, 0.18), lowSun);
      material.colorNode = mix(air, shade.add(rock.mul(0.64)), clarity);
      material.visible = true;
      material.needsUpdate = true;
    })
    .catch((error: unknown) => console.warn('Outer relief unavailable', error));
  return mesh;
}

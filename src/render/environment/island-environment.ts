import {
  Color,
  Vector3,
  Fog,
  Group,
  Mesh,
  PlaneGeometry,
  type DirectionalLight,
  type Material,
  type PerspectiveCamera,
  type Scene,
} from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { ENVIRONMENT_CONFIG, type EnvironmentConfig } from '@/config/environment';
import { GAME_CONFIG } from '@/config/game';
import type { GraphicsQualitySettings } from '@/config/graphics';
import type { SkyState, TimeOfDay, Weather } from '@/config/sky-weather';
import { createWetSurfaces } from './wet-uniforms';
import { createWeather } from './sky-weather';
import type { IslandWorld } from '@/sim/world/island-world';
import { createTerrainMaterial, createWaterMaterial } from '../materials/material-factory';
import { createLighting } from './lighting';
import { createSkyProbe } from './sky-probe';
import {
  applyClouds,
  createLaunchPadMarker,
  createSky,
  createWater,
  createWaterDepthTexture,
  waterPlaneSizeM,
} from './sky-water-pad';
import { ATMOSPHERE_CONFIG } from '@/config/atmosphere';
import { cloudLookFor } from '@/config/clouds';
import { buildWaterDepthData } from './water-depth';
import { OCEAN_CONFIG } from '@/config/ocean';
import type { OceanMaterialOptions } from '../materials/material-factory';
import { createAtmosphereFog } from './atmosphere';
import { atmosphereDetail, sunColorForElevation } from './atmosphere-math';
import { registerVillagePlants } from './civilian-scenery';
import { cratersFor } from '@/sim/world/craters';
import type { TreeStrike } from '@/sim/world/building-damage';
import { createHighlandRange, rangeInView } from './highland-sky-range';
import { createVerge } from './verge';
import { createScatterLayer } from './scatter';
import { createGroundCoverLayer } from './ground-cover';
import { createPebbleLayer } from './terrain-pebbles';
import { disposeVegetationModels, lazyVegetationModels, type VegetationModels } from './vegetation-models';
import { createTerrainGeometry } from './terrain-mesh';
import { createTerrainLod, type ChunkGeometryBuilder } from './terrain-lod-mesh';
import { TERRAIN_LOD_CONFIG } from '@/config/terrain-lod';
import type { FocusPoint } from './types';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import {
  createSmoothTerrainGeometry,
  createTexturedTerrainMaterial,
  disposeTerrainTextures,
  type TerrainTextures,
} from './terrain-material';

export interface IslandEnvironmentOptions {
  /** Low can defer its first texture request. Missing assets keep the vertex-colour fallback. */
  readonly terrainTextures?: TerrainTextures | null | (() => Promise<TerrainTextures | null>);
}

/** Island scene content. Spec: docs/specs/island-environment.md §2.2 */
export interface IslandEnvironment {
  /** Group added to the scene; contains terrain, water, pad, lights and (optionally) sky. */
  readonly root: Group;
  ready(): Promise<void>;
  surfaceReady(): void;
  readonly sun: DirectionalLight;
  updateSky(time: TimeOfDay, weather: Weather, deltaSeconds: number): SkyState;
  /** Call once per render frame with the camera/missile position (water + shadow camera follow it). */
  update(focus: FocusPoint, camera?: PerspectiveCamera): void;
  /** Switch between native island grids while reusing the scene and assets. */
  setWorld(world: IslandWorld): void;
  setRunway(active: boolean): void;
  setCraters(strikes: readonly TreeStrike[]): void;
  setQuality(graphics: GraphicsQualitySettings): void;
  dispose(): void;
}

/** Enclose the whole far plane, even with an off-centre projection or fog disabled. */
function clipRadius(camera: PerspectiveCamera, focus: FocusPoint): number {
  const m = camera.projectionMatrix.elements;
  const x = (1 + Math.abs(m[8])) / m[0];
  const y = (1 + Math.abs(m[9])) / m[5];
  return camera.position.distanceTo(focus) + camera.far * Math.sqrt(1 + x * x + y * y);
}

function disposeTree(root: Group): void {
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.geometry.dispose();
    const mats: Material[] = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) m.dispose();
  });
}

export function createIslandEnvironment(
  scene: Scene,
  world: IslandWorld,
  graphics: GraphicsQualitySettings,
  cfg: EnvironmentConfig = ENVIRONMENT_CONFIG,
  opts: IslandEnvironmentOptions = {},
): IslandEnvironment {
  const root = new Group();
  root.name = 'island-environment';
  let current = graphics;
  let activeWorld = world;
  let shadowTime = -Infinity;
  const shadowFocus = new Vector3(Infinity, Infinity, Infinity);
  const shadowDir = new Vector3();

  const lighting = createLighting(cfg, graphics);
  const probe = createSkyProbe(scene, cfg.lighting);
  const surfaceWeather = uniform(new Vector3());
  const wet = createWetSurfaces(scene, surfaceWeather);
  const hf = world.heightfield;
  const source = opts.terrainTextures;
  // undefined while deferred, null if unavailable, otherwise owned by this scene.
  let textures = typeof source === 'function' ? undefined : (source ?? null);
  let pending: Promise<void> | undefined;
  let disposed = false;
  let history: readonly TreeStrike[] | undefined;
  // Chunked LOD terrain (terrain-lod.md): textured builder on medium+, vertex colours on low.
  const terrainLook = (g: GraphicsQualitySettings): { build: ChunkGeometryBuilder; material: Material } => {
    if (g.terrainTextures && textures) {
      return {
        build: (region, stride, skirtM, field) =>
          createSmoothTerrainGeometry(
            field,
            stride,
            world.seaLevel,
            TERRAIN_MATERIAL_CONFIG,
            region,
            skirtM,
            world.masks,
          ),
        material: createTexturedTerrainMaterial(
          textures,
          TERRAIN_MATERIAL_CONFIG,
          world.seaLevel,
          cfg.seaFloorM,
          TERRAIN_MATERIAL_CONFIG.detailNormals[g.terrainDetail],
          TERRAIN_MATERIAL_CONFIG.grassVariation[g.terrainDetail],
          TERRAIN_MATERIAL_CONFIG.antiTiling.enabled[g.terrainDetail],
          surfaceWeather,
        ),
      };
    }
    return {
      build: (region, stride, skirtM, field) => createTerrainGeometry(field, cfg, stride, region, skirtM),
      material: createTerrainMaterial(),
    };
  };
  const initialLook = terrainLook(graphics);
  const focusAtPad = ({ launchPad: pad }: IslandWorld) => ({ x: pad.x, y: pad.heightM, z: pad.z });
  let padFocus = focusAtPad(world);
  const terrain = createTerrainLod(
    hf,
    world.seaLevel,
    initialLook.build,
    initialLook.material,
    TERRAIN_LOD_CONFIG.levels[graphics.terrainDetail],
    padFocus,
    TERRAIN_LOD_CONFIG,
    world.source === 'authored',
    world.targets !== undefined,
  );
  const updateShadowBounds = () =>
    lighting.setSurfaceCeiling(Math.max(terrain.maxHeightM, activeWorld.launchPad.heightM));
  updateShadowBounds();
  const depthTexture = createWaterDepthTexture(world.heightfield, world.seaLevel, OCEAN_CONFIG.deepAtM);
  const mapHalfExtentM = uniform(hf.halfExtentM);
  const fogColor = new Color(ATMOSPHERE_CONFIG.hazeColor);
  const horizon = uniform(fogColor);
  const seaWeather = uniform(new Vector3());
  const oceanFor = (g: GraphicsQualitySettings): OceanMaterialOptions => ({
    detail: g.waterDetail,
    depthTexture,
    depthTexels: world.heightfield.verticesPerSide,
    mapHalfExtentM,
    skyColor: ATMOSPHERE_CONFIG.hazeColor,
    horizon: horizon.rgb,
    weather: seaWeather,
  });
  const water = createWater(cfg, graphics, oceanFor(graphics));
  const pad = createLaunchPadMarker(world.launchPad, cfg, surfaceWeather);
  // one shared vegetation GLB for trees, rocks, bushes and grass (vegetation.md)
  let vegModels: VegetationModels | null = null;
  let nursery: VegetationModels | null = null;
  const loadVegOnce = lazyVegetationModels(lighting.sunDir, undefined, surfaceWeather, (models) => {
    if (disposed) {
      disposeVegetationModels(models);
      return;
    }
    nursery = vegModels;
    vegModels = models;
    registerVillagePlants(scene, () => Promise.resolve(models));
    scatter.replaceModels(models);
    groundCover.replaceModels(models);
  });
  let pendingVeg: Promise<VegetationModels> | undefined;
  const loadVeg = () =>
    (pendingVeg ??= loadVegOnce().then((models) => {
      if (disposed) disposeVegetationModels(models);
      else if (!vegModels) vegModels = models;
      else if (models !== vegModels) nursery = models;
      return models;
    }));
  registerVillagePlants(scene, async () => vegModels ?? (await loadVeg()));
  const scatter = createScatterLayer(world, padFocus, loadVeg);
  const groundCover = createGroundCoverLayer(world, loadVeg, undefined, cfg.launchPad.markerRadiusM);
  const verge = createVerge(root, cfg.launchPad.markerRadiusM);
  const pebbles = createPebbleLayer(world);
  root.add(pebbles.group);
  let sky: SkyMesh | null = null;
  root.add(terrain.group, water, pad, scatter.group, groundCover.group, ...lighting.objects);

  // Haze colour = background on every tier; low keeps cheap linear fog, medium/high get aerial haze (atmosphere.md).
  const range = createHighlandRange(fogColor, lighting.sunDir, surfaceWeather);
  root.add(range);
  const haze = createAtmosphereFog(
    ATMOSPHERE_CONFIG,
    lighting.sunDir,
    sunColorForElevation(cfg.lighting.sunElevationDeg, ATMOSPHERE_CONFIG),
    graphics.viewDistanceM,
  );
  const weather = createWeather(cfg, lighting, haze, fogColor);
  root.add(weather.rain.lines);
  const applyFog = (g: GraphicsQualitySettings): void => {
    scene.fog = g.fog ? new Fog(fogColor, g.viewDistanceM * cfg.fog.nearFraction, g.viewDistanceM) : null;
    const { valley, glare } = atmosphereDetail(g.viewDistance);
    haze.setDetail(valley, glare);
    haze.setViewDistance(g.viewDistanceM);
    scene.fogNode = g.fog && g.skyQuality === 'physical' ? haze.node : null;
    scene.background = fogColor;
  };

  const applySky = (g: GraphicsQualitySettings): void => {
    const wantSky = g.skyQuality === 'physical';
    range.visible = wantSky;
    if (wantSky && !sky) {
      sky = createSky(cfg, lighting.sunDir);
      sky.renderOrder = -200;
      root.add(sky);
    } else if (!wantSky && sky) {
      root.remove(sky);
      sky.geometry.dispose();
      sky.material.dispose();
      sky = null;
    }
    if (sky)
      sky.mieDirectionalG.value = atmosphereDetail(g.viewDistance).glare
        ? ATMOSPHERE_CONFIG.glare.mieG
        : cfg.sky.mieDirectionalG;
    if (sky) applyClouds(sky, cloudLookFor(g.clouds, g.viewDistance));
    weather.attach(sky, g);
  };

  const refreshTerrain = (g: GraphicsQualitySettings): void => {
    const look = terrainLook(g);
    terrain.setLook(look.build, look.material, TERRAIN_LOD_CONFIG.levels[g.terrainDetail]);
  };
  const applyQuality = (g: GraphicsQualitySettings, prev: GraphicsQualitySettings | null): void => {
    if (g.terrainTextures && typeof source === 'function' && !pending) {
      pending = source()
        .catch((error: unknown) => {
          console.warn('Terrain textures unavailable, keeping vertex colours:', error);
          return null;
        })
        .then((loaded) => {
          if (disposed) {
            if (loaded) disposeTerrainTextures(loaded);
            return;
          }
          textures = loaded;
          if (current.terrainTextures) refreshTerrain(current);
        });
    }
    if (prev && prev.terrainDetail !== g.terrainDetail && textures !== undefined) refreshTerrain(g);
    if (prev && (prev.waterQuality !== g.waterQuality || prev.waterDetail !== g.waterDetail)) {
      (water.material as Material).dispose();
      water.material = createWaterMaterial(g.waterQuality, oceanFor(g));
    }
    if (prev && prev.viewDistanceM !== g.viewDistanceM) {
      const size = waterPlaneSizeM(cfg, g);
      water.geometry.dispose();
      water.geometry = new PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    }
    lighting.applyQuality(g);
    probe.setEnabled(g.viewDistance !== 'near');
    scatter.setQuality(g);
    groundCover.setQuality(g);
    applySky(g);
    applyFog(g);
  };

  applyQuality(graphics, null);
  scene.add(root);

  return {
    root,
    sun: lighting.sun,
    setRunway(active) {
      pad.visible = !active;
      groundCover.setRunway(active);
    },
    updateSky(time, skyWeather, deltaSeconds) {
      const state = weather.advance(time, skyWeather, deltaSeconds, current);
      probe.update(state);
      surfaceWeather.value.set(state.wetness, current.clouds ? state.cloud : 0, weather.elapsed);
      seaWeather.value.set(state.rain, state.wind, state.daylight);
      wet.update(state, lighting.sunDir, fogColor, current.effects);
      scene.fog?.color.copy(fogColor);
      return state;
    },
    surfaceReady() {
      if (textures && !disposed) terrain.refreshSurface();
    },
    async ready() {
      await pending;
      await textures?.ready;
      if (current.vegetation !== 'off') await loadVeg();
    },
    update(focus, camera) {
      if (camera)
        weather.rain.update(camera.position, weather.elapsed, weather.precipitation, current.effects);
      else weather.rain.lines.visible = false;
      const onCourse = activeWorld.targets !== undefined;
      if (sky && onCourse) sky.position.set(focus.x, focus.y, focus.z);
      water.position.x = focus.x;
      water.position.z = focus.z;
      lighting.follow(focus, padFocus);
      // Reuse the map for a stationary scene. Refit immediately on movement,
      // a time-of-day change or a recreated map. Refresh wind and streamed props at 8 Hz.
      const shadow = lighting.sun.shadow;
      if (shadow.autoUpdate) {
        const now = performance.now();
        if (
          shadow.map &&
          now - shadowTime < 125 &&
          shadowFocus.distanceToSquared(focus) < 0.0025 &&
          shadowDir.distanceToSquared(lighting.sunDir) < 0.000001
        ) {
          shadow.autoUpdate = false;
        } else {
          shadowTime = now;
          shadowFocus.copy(focus);
          shadowDir.copy(lighting.sunDir);
        }
      }
      const radius =
        camera && onCourse
          ? clipRadius(camera, focus)
          : current.viewDistanceM * GAME_CONFIG.cameraFarMultiplier;
      terrain.update(focus, radius);
      scatter.update(focus, camera);
      if (camera) wet.focus(camera.position);
      groundCover.update(focus, camera);
      // VegetationView has refreshed the camera matrices, even with planting off.
      range.visible = !!sky && (!camera || rangeInView(camera));
      pebbles.update(focus, current, vegModels);
      verge.update(activeWorld, focus, current.vegetation !== 'off', camera, !pad.visible);
    },
    setCraters(strikes) {
      if (history === strikes) return;
      history = strikes;
      terrain.setCraters(cratersFor(activeWorld, strikes));
    },
    setWorld(next) {
      if (next === activeWorld) return;
      if (
        next.heightfield.verticesPerSide !== hf.verticesPerSide ||
        next.masks !== world.masks ||
        next.seaLevel !== world.seaLevel
      ) {
        throw new Error('Island changes require matching grid, mask and sea data');
      }
      terrain.setField(next.heightfield, next.targets !== undefined);
      history = undefined;
      depthTexture.image.data = buildWaterDepthData(next.heightfield, next.seaLevel, OCEAN_CONFIG.deepAtM);
      depthTexture.needsUpdate = true;
      activeWorld = next;
      padFocus = focusAtPad(next);
      updateShadowBounds();
      mapHalfExtentM.value = next.halfExtent;
      pad.position.set(next.launchPad.x - world.launchPad.x, 0, next.launchPad.z - world.launchPad.z);
      sky?.position.set(0, 0, 0);
      scatter.setWorld(next, padFocus);
      groundCover.setWorld(next);
      pebbles.setWorld(next);
    },
    setQuality(g) {
      applyQuality(g, current);
      current = g;
    },
    dispose() {
      scene.remove(root);
      disposed = true;
      if (textures) disposeTerrainTextures(textures);
      scene.fog = null;
      scene.fogNode = null;
      scene.background = null;
      scatter.dispose();
      groundCover.dispose();
      verge.dispose();
      pebbles.dispose();
      if (vegModels) disposeVegetationModels(vegModels);
      if (nursery && nursery !== vegModels) disposeVegetationModels(nursery);
      terrain.dispose();
      weather.rain.dispose();
      wet.dispose();
      depthTexture.dispose();
      disposeTree(root);
      lighting.dispose();
      probe.dispose();
      sky = null;
    },
  };
}

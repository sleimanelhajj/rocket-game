/**
 * Loads the Blender GLB vehicle models and builds the missile/launcher views from them, falling back to the
 * code-built placeholders when no models are available. Spec: docs/specs/missile-view.md §2–3
 */
import type { Object3D } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Pose } from '@/core';
import { VEHICLE_MODELS, type VehicleModelsConfig } from '@/config/missile-visuals';
import { createGlbMissileView, createPlaceholderMissileView, type MissileView } from './missile-view';
import { createGlbLauncherView, createPlaceholderLauncherView, type LauncherView } from './launcher-view';
import { findMissingNodes } from './vehicle-placement';

/** Loaded model templates (never added to a scene; views clone them). */
export interface VehicleModels {
  readonly missile: Object3D;
  readonly launcher: Object3D;
}

export type ModelLoadFn = (url: string) => Promise<Object3D>;

const gltfLoad: ModelLoadFn = async (url) => (await new GLTFLoader().loadAsync(url)).scene;

async function loadChecked(load: ModelLoadFn, url: string, required: readonly string[]): Promise<Object3D> {
  const root = await load(url);
  const missing = findMissingNodes(root, required);
  if (missing.length > 0) throw new Error(`Model ${url} is missing nodes: ${missing.join(', ')}`);
  return root;
}

/** Loads and validates both models; rejects on a network/parse error or a missing required node. */
export async function loadVehicleModels(
  cfg: VehicleModelsConfig = VEHICLE_MODELS,
  load: ModelLoadFn = gltfLoad,
  baseUrl: string = import.meta.env.BASE_URL,
): Promise<VehicleModels> {
  const [missile, launcher] = await Promise.all([
    loadChecked(load, baseUrl + cfg.missile.url, cfg.missile.requiredNodes),
    loadChecked(load, baseUrl + cfg.launcher.url, cfg.launcher.requiredNodes),
  ]);
  return { missile, launcher };
}

export interface VehicleViews {
  readonly missile: MissileView;
  readonly launcher: LauncherView;
  readonly source: 'glb' | 'placeholder';
}

/** GLB views when models are given, otherwise the placeholder views. */
export function createVehicleViews(models: VehicleModels | null, launchPose: Pose, groundY: number): VehicleViews {
  if (models) {
    return {
      missile: createGlbMissileView(models.missile),
      launcher: createGlbLauncherView(models.launcher, launchPose),
      source: 'glb',
    };
  }
  return {
    missile: createPlaceholderMissileView(),
    launcher: createPlaceholderLauncherView(launchPose, groundY),
    source: 'placeholder',
  };
}

/**
 * Optional emissive-only bloom, GTAO and local refraction. With all three off, render directly.
 * Spec: docs/specs/rocket-effects.md §2.3, docs/specs/graphics-settings.md (ambientOcclusion).
 */
import { RenderPipeline, type Camera, type Node, type Scene, type WebGPURenderer } from 'three/webgpu';
import {
  emissive,
  float,
  mix,
  mrt,
  normalView,
  output,
  packNormalToRGB,
  pass,
  sample,
  unpackRGBToNormal,
  vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { EFFECTS_CONFIG } from '@/config/effects';
import { heatDistortion, type HeatState } from './heat-shimmer';

import type { QualityTier } from '@/config/graphics';

export function aoSamples(tier: QualityTier, cfg = EFFECTS_CONFIG.ambientOcclusion): number {
  return tier === 'ultra' ? cfg.ultraSamples : cfg.samples;
}

export interface PresenterOptions {
  readonly tier: QualityTier;
  readonly heat?: HeatState;
  readonly bloom: boolean;
  readonly ambientOcclusion: boolean;
}

export interface ScenePresenter {
  prepare(): Promise<void>;
  render(): void;
  setOptions(o: PresenterOptions): void;
  dispose(): void;
}

/** Light multiplier for a GTAO value (1 = open, 0 = fully occluded). CPU mirror of the shader. */
export function aoFactor(aoValue: number, strength: number): number {
  return 1 - strength * (1 - aoValue);
}

export function createScenePresenter(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: Camera,
  initial: PresenterOptions,
  cfg = EFFECTS_CONFIG,
): ScenePresenter {
  let pipeline: RenderPipeline | null = null;
  let preparePass: (() => Promise<void>) | undefined;
  let updateHeat: (() => void) | undefined;
  let current: PresenterOptions = { tier: initial.tier, bloom: false, ambientOcclusion: false };
  const build = (o: PresenterOptions): RenderPipeline => {
    const p = new RenderPipeline(renderer);
    const scenePass = pass(scene, camera);
    preparePass = () => scenePass.compileAsync(renderer);
    // Bloom only what materials mark as emissive (flame, fire) — sky, snow and water never glow.
    scenePass.setMRT(
      mrt(
        o.ambientOcclusion ? { output, emissive, normal: packNormalToRGB(normalView) } : { output, emissive },
      ),
    );
    const image = scenePass.getTextureNode('output');
    let color: Node<'vec4'> = image;
    if (o.heat) {
      const distortion = heatDistortion(camera, o.heat, scenePass.getViewZNode(), cfg.shimmer);
      updateHeat = distortion.update;
      color = image.sample(distortion.coords);
    }
    if (o.ambientOcclusion) {
      const c = cfg.ambientOcclusion;
      const normals = scenePass.getTextureNode('normal');
      const depth = scenePass.getTextureNode('depth');
      const normal = sample((uv) => unpackRGBToNormal(normals.sample(uv)));
      const aoPass = ao(depth, normal, camera);
      aoPass.resolutionScale = c.resolutionScale;
      aoPass.radius.value = c.radiusM;
      aoPass.thickness.value = c.thicknessM;
      aoPass.distanceExponent.value = c.distanceExponent;
      aoPass.samples.value = aoSamples(o.tier, c);
      // GTAO is noisy at few samples: depth/normal-aware denoise before use
      const smooth = denoise(aoPass.getTextureNode(), depth, normal, camera);
      const light = mix(float(1), (smooth as unknown as Node<'vec4'>).r, c.strength);
      color = vec4(color.rgb.mul(light), color.a);
    }
    p.outputNode = o.bloom
      ? color.add(
          bloom(
            scenePass.getTextureNode('emissive'),
            cfg.bloom.strength,
            cfg.bloom.radius,
            cfg.bloom.threshold,
          ),
        )
      : color;
    return p;
  };
  const setOptions = (o: PresenterOptions): void => {
    if (
      o.bloom === current.bloom &&
      o.ambientOcclusion === current.ambientOcclusion &&
      o.tier === current.tier &&
      o.heat === current.heat
    )
      return;
    current = { ...o };
    pipeline?.dispose();
    updateHeat = undefined;
    preparePass = undefined;
    pipeline = o.bloom || o.ambientOcclusion || o.heat ? build(o) : null;
  };
  setOptions(initial);
  return {
    async prepare() {
      const target = renderer.getRenderTarget(),
        mrtState = renderer.getMRT(),
        context = renderer.contextNode;
      try {
        if (preparePass) await preparePass();
        else await renderer.compileAsync(scene, camera);
      } finally {
        renderer.setRenderTarget(target);
        renderer.setMRT(mrtState);
        renderer.contextNode = context;
      }
    },
    render() {
      updateHeat?.();
      if (pipeline) pipeline.render();
      else renderer.render(scene, camera);
    },
    setOptions,
    dispose() {
      pipeline?.dispose();
      pipeline = null;
    },
  };
}

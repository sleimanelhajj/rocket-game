/**
 * Single HDR resolve for edge filtering, highlights and heat. Ultra uses a separate emissive pyramid.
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
  screenSize,
  smoothstep,
  uv,
  vec2,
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
  const attachments: { dispose(): void }[] = [];
  let pipeline: RenderPipeline | null = null;
  let preparePass: (() => Promise<void>) | undefined;
  let updateHeat: (() => void) | undefined;
  let current: PresenterOptions = { tier: initial.tier, bloom: false, ambientOcclusion: false };
  const build = (o: PresenterOptions): RenderPipeline => {
    const p = new RenderPipeline(renderer);
    const scenePass = pass(scene, camera, { samples: 0 });
    attachments.push(scenePass);
    preparePass = () => scenePass.compileAsync(renderer);
    const cinematic = o.bloom && o.tier === 'ultra';
    if (o.ambientOcclusion) {
      const normal = packNormalToRGB(normalView);
      scenePass.setMRT(cinematic ? mrt({ output, emissive, normal }) : mrt({ output, normal }));
    } else if (cinematic) scenePass.setMRT(mrt({ output, emissive }));
    const image = scenePass.getTextureNode('output');
    let coord: Node<'vec2'> = uv();
    if (o.heat) {
      const distortion = heatDistortion(camera, o.heat, scenePass.getViewZNode(), cfg.shimmer);
      updateHeat = distortion.update;
      coord = distortion.coords;
    }
    let color: Node<'vec4'> = image.sample(coord);
    // Four bilinear taps shared between edge reconstruction and a short HDR halo.
    // Keep colour in scene-linear space until RenderPipeline applies the final transform.
    if (renderer.samples > 0 || (o.bloom && !cinematic)) {
      const texel = vec2(0.71).div(screenSize);
      const a = image.sample(coord.add(texel)).rgb;
      const b = image.sample(coord.sub(texel)).rgb;
      const c = image.sample(coord.add(vec2(texel.x, texel.y.negate()))).rgb;
      const d = image.sample(coord.add(vec2(texel.x.negate(), texel.y))).rgb;
      const surround = a.add(b).add(c).add(d).mul(0.25);
      let rgb: Node<'vec3'> = color.rgb;
      if (renderer.samples > 0) {
        const contrast = a.sub(b).abs().add(c.sub(d).abs()).length();
        const weight = smoothstep(0.17, 0.87, contrast).mul(0.34);
        rgb = mix(rgb, surround, weight);
      }
      if (o.bloom && !cinematic) {
        // The exhaust and fire already draw soft additive sleeves. Spread only hot cores.
        rgb = rgb.add(surround.sub(2.2).max(0).mul(cfg.bloom.strength * 0.48));
      }
      color = vec4(rgb, color.a);
    }
    if (o.ambientOcclusion) {
      const c = cfg.ambientOcclusion;
      const normals = scenePass.getTextureNode('normal');
      const depth = scenePass.getTextureNode('depth');
      const normal = sample((uv) => unpackRGBToNormal(normals.sample(uv)));
      const aoPass = ao(depth, normal, camera);
      attachments.push(aoPass);
      aoPass.resolutionScale = c.resolutionScale;
      aoPass.radius.value = c.radiusM;
      aoPass.thickness.value = c.thicknessM;
      aoPass.distanceExponent.value = c.distanceExponent;
      aoPass.samples.value = aoSamples(o.tier, c);
      // GTAO is noisy at few samples: depth/normal-aware denoise before use
      const smooth = denoise(aoPass.getTextureNode(), depth, normal, camera);
      attachments.push(smooth);
      const light = mix(float(1), (smooth as unknown as Node<'vec4'>).r, c.strength);
      color = vec4(color.rgb.mul(light), color.a);
    }
    if (cinematic) {
      const glow = bloom(scenePass.getTextureNode('emissive'), cfg.bloom.strength, cfg.bloom.radius, cfg.bloom.threshold);
      glow.setResolutionScale(0.25);
      attachments.push(glow);
      color = color.add(glow);
    }
    p.outputNode = color;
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
    for (const attachment of attachments.splice(0)) attachment.dispose();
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
      for (const attachment of attachments.splice(0)) attachment.dispose();
      pipeline = null;
    },
  };
}

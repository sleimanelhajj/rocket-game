import { QUALITY_TIERS, getGraphicsSettings, type GraphicsQualitySettings } from '@/config/graphics';
import type { PerspectiveCamera } from 'three';
import type { RenderContext } from '@/render/core/render-context';
import type { SandboxEnvironment } from '@/render/environment/sandbox-environment';
import type { ScenePresenter } from '@/render/effects/post-processing';
import type { startGame } from './app';

interface AdapterInfo {
  vendor?: string;
  architecture?: string;
}
export function adapterName(info?: AdapterInfo) {
  return [info?.vendor, info?.architecture].filter(Boolean).join(' ') || 'undisclosed';
}
export function benchmarkPlan(search: string) {
  return new URLSearchParams(search).get('power') === 'low'
    ? ({ tiers: ['medium'], powerPreference: 'low-power' } as const)
    : { tiers: QUALITY_TIERS, powerPreference: undefined };
}

export interface Benchmark {
  distance: boolean;
  powerPreference?: 'low-power';
  graphics: GraphicsQualitySettings;
  run(
    ctx: RenderContext,
    env: SandboxEnvironment,
    camera: PerspectiveCamera,
    presenter: ScenePresenter,
  ): Promise<void>;
}

export const benchmarkSize = { width: 1280, height: 720 } as const;
export const VIEWS = [
  { name: 'pad', eye: [22, 17, 2606], target: [0, 15, 2600] },
  { name: 'meadow', eye: [520, 59, 2420], target: [520, 54, 2350] },
  { name: 'island', eye: [0, 1650, 3050], target: [0, 120, 0] },
] as const;

const DISTANCE_VIEWS = [
  { name: 'pad', eye: [6, 17, 52018], target: [0, 16, 52000] },
  { name: 'foothills', eye: [0, 220, 51000], target: [0, 120, 48800] },
  { name: 'ridges', eye: [0, 1100, 48400], target: [0, 200, 45900] },
] as const;

export function benchmarkViews(search: string) {
  return new URLSearchParams(search).get('course') === 'distance' ? DISTANCE_VIEWS : VIEWS;
}

export const routeZ = (frame: number) => 52000 - 17 * frame;

function sortedTimes(values: number[]) {
  if (!values.length || values.some((v) => !Number.isFinite(v) || v <= 0))
    throw Error('GPU timer unavailable');
  return [...values].sort((a, b) => a - b);
}

export function benchmarkP95(values: number[]): number {
  return sortedTimes(values)[Math.ceil(values.length * 0.95) - 1]!;
}

export function benchmarkMedian(values: number[]): number {
  const sorted = sortedTimes(values);
  const middle = Math.floor(sorted.length / 2);
  return sorted.slice(values.length % 2 ? middle : middle - 1, middle + 1).reduce((a, b) => (a + b) / 2);
}

interface Queue {
  onSubmittedWorkDone(): Promise<void>;
}
export async function timeSubmission(render: () => void, queue: Queue) {
  const start = performance.now();
  render();
  await queue.onSubmittedWorkDone();
  return performance.now() - start;
}
function timer({ renderer }: RenderContext, presenter: ScenePresenter) {
  const backend = renderer.backend as unknown as { device?: { queue: Queue; adapterInfo?: AdapterInfo } };
  const queue = backend.device?.queue;
  if (!queue) throw Error('GPU timer requires WebGPU');
  return {
    label: adapterName(backend.device?.adapterInfo) + ' • queue wall time',
    sample: (update?: () => void) =>
      timeSubmission(() => {
        update?.();
        presenter.render();
      }, queue),
  };
}
export async function runBenchmark(root: HTMLElement, start: typeof startGame) {
  const { width, height } = benchmarkSize;
  root.style.width = width + 'px';
  root.style.height = height + 'px';
  const panel = document.createElement('section');
  panel.style.cssText =
    'position:fixed;inset:0;z-index:9;padding:12px;background:#0b1422;color:white;font:16px monospace;overflow:auto';
  const status = document.createElement('p');
  panel.append(status);
  document.body.append(panel);
  try {
    const { tiers, powerPreference } = benchmarkPlan(location.search);
    const views = benchmarkViews(location.search);
    const distance = views === DISTANCE_VIEWS;
    for (const tier of tiers) {
      status.textContent = 'Loading ' + tier;
      await start(root, {
        distance,
        powerPreference,
        graphics: getGraphicsSettings(tier),
        async run(ctx, env, camera, presenter) {
          const { renderer } = ctx;
          const gpu = timer(ctx, presenter);
          const row = document.createElement('div');
          row.append(
            Object.assign(document.createElement('header'), {
              textContent: tier + ' • ' + ctx.backend + ' • ' + gpu.label,
            }),
          );
          panel.append(row);
          for (const view of views) {
            status.textContent = tier + ' / ' + view.name;
            await new Promise(requestAnimationFrame);
            renderer.setPixelRatio(1);
            renderer.setSize(width, height, false);
            camera.aspect = width / height;
            camera.fov = 60;
            camera.position.fromArray(view.eye);
            camera.lookAt(view.target[0], view.target[1], view.target[2]);
            camera.updateProjectionMatrix();
            for (let i = 0; i < 120; i++) env.update(camera.position, camera);
            for (let i = 0; i < 8; i++) await gpu.sample();
            const samples = [];
            for (let i = 0; i < 30; i++) samples.push(await gpu.sample());
            if (
              renderer.domElement.width !== width ||
              renderer.domElement.height !== height ||
              camera.aspect !== width / height
            )
              throw Error('Size changed during benchmark, reload to retry');
            const figure = document.createElement('figure');
            figure.style.cssText = 'display:inline-grid;width:30%;margin:1%';
            figure.textContent = view.name + ' ' + benchmarkMedian(samples).toFixed(2) + ' ms';
            const img = new Image();
            presenter.render();
            img.src = renderer.domElement.toDataURL('image/jpeg', 0.95);
            img.style.width = '100%';
            img.onclick = () => {
              figure.style.width = figure.style.width === '30%' ? '96%' : '30%';
            };
            figure.append(img);
            row.append(figure);
          }
          if (distance) {
            status.textContent = tier + ' / moving';
            camera.position.set(0, 550, routeZ(0));
            camera.lookAt(0, 0, routeZ(0) - 1800);
            for (let i = 0; i < 120; i++) env.update(camera.position, camera);
            for (let i = 0; i < 8; i++) await gpu.sample();
            const times: number[] = [];
            const update = () => {
              camera.position.z = routeZ(times.length);
              env.update(camera.position, camera);
            };
            for (let i = 0; i < 120; i++) times.push(await gpu.sample(update));
            const result = document.createElement('div');
            result.textContent =
              'Moving median / p95: ' +
              benchmarkMedian(times).toFixed(2) +
              ' / ' +
              benchmarkP95(times).toFixed(2) +
              ' ms';
            row.append(result);
          }
        },
      });
    }
    status.textContent = 'GPU benchmark • 1280×720 • median of 30 • click to enlarge';
  } catch (error) {
    status.textContent = String(error);
    throw error;
  }
}

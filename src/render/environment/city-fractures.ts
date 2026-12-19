/** Incremental preparation of immutable city meshes only. See city-view.md. */
import { Mesh, type BufferGeometry, type Group } from 'three/webgpu';
import { CITY_BOXES } from '@/config/city-sites';
import { cutLayout, type FractureLayout } from './fracture-layout';
import { instantiateBreakup } from './building-breakup';

const FRAME_MS = 0.75;
const MAX_STEPS = 3;
interface Job {
  source: BufferGeometry;
  task: ReturnType<typeof cutLayout>;
  layout?: FractureLayout;
}
const normal = new WeakMap<BufferGeometry, Job>();
const headquarters = new WeakMap<BufferGeometry, Job>();

function step(job: Job) {
  if (job.layout) return job.layout;
  const result = job.task.next();
  if (result.done) job.layout = result.value;
  return job.layout;
}

export function createCityFractures(kit: Group, hasHeadquarters: boolean, models: ReadonlySet<string>) {
  const jobs: Job[] = [];
  function add(name: string, hq = false) {
    const part = kit.getObjectByName(name);
    if (!(part instanceof Mesh)) return;
    const source: BufferGeometry = part.geometry;
    const store = hq ? headquarters : normal;
    if (store.has(source)) return;
    const task = cutLayout(source, false, false, 'civilian', hq ? 'headquarters' : undefined, true);
    const job = { source, task };
    jobs.push(job);
    store.set(source, job);
  }
  if (hasHeadquarters) add('Pinnacle', true);
  for (const suffix of ['', 'Far']) {
    for (const [name, box] of Object.entries(CITY_BOXES))
      if (box[1] > 6 && models.has(name)) add(name + suffix);
  }
  let next = 0;
  return {
    advance() {
      if (next === jobs.length) return;
      const end = performance.now() + FRAME_MS;
      for (let i = 0; i < MAX_STEPS && next < jobs.length; i++) {
        if (step(jobs[next]!)) next++;
        if (performance.now() >= end) break;
      }
    },
    dispose() {
      for (const { source } of jobs) {
        normal.delete(source);
        headquarters.delete(source);
      }
      jobs.length = next = 0;
    },
  };
}

/** A direct seek can arrive before the approach has finished preparing a model. */
export function sceneryBreakup(source: BufferGeometry, simulate: boolean, hq = false, limit = Infinity) {
  const sequence = hq ? 'headquarters' : undefined;
  const job = (hq ? headquarters : normal).get(source) ?? {
    source,
    task: cutLayout(source, false, false, 'civilian', sequence),
  };
  let layout = step(job);
  while (!layout) layout = step(job);
  if (layout.positions.length / 3 > limit) return;
  return instantiateBreakup(source, layout, simulate, sequence);
}

/** Audio envelope only. Use the height already sampled by the run, including old craters. */
import type { ArcRun } from '@/sim/arc-run';

type Descent = Pick<ArcRun, 'phase' | 'altitudeM' | 'position' | 'velocity' | 'interceptProgress'>;

export function approachCue(run: Descent, seaLevel: number): number {
  if (run.phase !== 'cruise' && run.phase !== 'coast') return 0;
  const height = run.altitudeM;
  const drop = -run.velocity.y;
  if (run.interceptProgress > 0 || drop <= 1 || run.position.y - height <= seaLevel + 0.01) return 0;
  // A small onset margin lets the starter's short arc build up to an audible finish.
  const lead = 1.25 * drop + 4;
  return Math.max(0, 1 - height / lead) * Math.min(1, (drop - 1) / 3);
}

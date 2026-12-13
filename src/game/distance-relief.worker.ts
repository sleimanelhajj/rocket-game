/** One startup job per worker. Spec: terrain-authoring.md §2.1. */
import { distanceRelief, type DistanceReliefSource } from '@/sim/world/distance-relief';
import { HORIZONTAL_SCALE } from '@/sim/world/distance-world';

self.onmessage = ({ data }: MessageEvent<DistanceReliefSource>) => {
  const heights = distanceRelief(data, HORIZONTAL_SCALE);
  self.postMessage(heights, { transfer: [heights.buffer] });
};

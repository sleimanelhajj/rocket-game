import { benchmarkEnabled } from './benchmark-flag';
import {
  adapterName,
  benchmarkPlan,
  benchmarkSize,
  benchmarkMedian,
  VIEWS,
  timeSubmission,
  benchmarkViews,
  benchmarkP95,
  routeZ,
} from './perf';

it('uses fixed Distance Run cameras and a 120-frame route only for its explicit benchmark', () => {
  expect(benchmarkViews('?perf=1')).toBe(VIEWS);
  expect(benchmarkViews('?perf=1&course=distance-test')).toBe(VIEWS);
  const views = benchmarkViews('?perf=1&course=distance');
  expect(views.map((v) => v.eye)).toEqual([
    [6, 17, 17568],
    [0, 220, 16550],
    [0, 1100, 13950],
  ]);
  expect(routeZ(0)).toBe(17550);
  expect(routeZ(119)).toBe(15527);
});

it('uses nearest rank p95 without masking invalid moving frame times', () => {
  const values = Array.from({ length: 120 }, (_, i) => 120 - i);
  expect(benchmarkP95(values)).toBe(114);
  expect(values[0]).toBe(120);
  expect(() => benchmarkP95([NaN, 4])).toThrow();
});

it('uses three fixed distinct views', () => {
  expect(VIEWS.map((v) => v.name)).toEqual(['pad', 'meadow', 'island']);
  expect(new Set(VIEWS.map((v) => v.eye.join())).size).toBe(3);
});
it('reports the middle pair for 30 frames without treating missing timers as fast', () => {
  const samples = Array.from({ length: 30 }, (_, i) => 30 - i);
  expect(benchmarkMedian(samples)).toBe(15.5);
  expect(benchmarkMedian([0.3, 0.2, 0.4])).toBe(0.3);
  for (const bad of [0, NaN, Infinity, -1]) expect(() => benchmarkMedian([...samples, bad])).toThrow();
});
it('waits for the submitted GPU queue after rendering', async () => {
  const order: string[] = [];
  await timeSubmission(() => order.push('frame'), {
    async onSubmittedWorkDone() {
      order.push('GPU');
    },
  });
  expect(order).toEqual(['frame', 'GPU']);
});
it('keeps the canvas independent of the preview pane size', () => {
  expect(benchmarkSize).toEqual({ width: 1280, height: 720 });
});
it('enables the benchmark only in development on an explicit request', () => {
  expect(benchmarkEnabled(false, '?perf=1')).toBe(false);
  expect(benchmarkEnabled(true, '?perf=0')).toBe(false);
  expect(benchmarkEnabled(true, '?perf=1')).toBe(true);
});
it('reports the actual adapter separately from the optional low power request', () => {
  expect(adapterName({ vendor: 'amd', architecture: 'rdna' })).toBe('amd rdna');
  expect(adapterName({})).toBe('undisclosed');
  expect(benchmarkPlan('?perf=1&power=low')).toEqual({ tiers: ['medium'], powerPreference: 'low-power' });
  expect(benchmarkPlan('?perf=1').tiers).toHaveLength(4);
});

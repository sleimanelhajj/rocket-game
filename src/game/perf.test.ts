import { benchmarkEnabled } from './benchmark-flag';
import { adapterName, benchmarkPlan, benchmarkSize, benchmarkMedian, VIEWS, timeSubmission } from './perf';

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

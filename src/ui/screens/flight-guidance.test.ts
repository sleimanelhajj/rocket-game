import { signal } from '@preact/signals';
import { angleHint, workshopGuidance } from './flight-guidance';
import { DEFAULT_CAREER } from '@/config/career';
import { TARGETS } from '@/config/target-course';
import type { CareerView } from '../app-shell/types';
import { emptyCourseView } from '../course-view.fixture';
function mock() {
  return {
    ...emptyCourseView(),
    targets: [{ ...TARGETS[1], range: 250 }],
    practice: signal(false),
    runPractice: signal(false),
    career: signal({ ...DEFAULT_CAREER, cash: 20 }),
    distance: signal(126),
    angle: signal(27),
    outcome: signal('ground'),
  } as unknown as CareerView;
}
it('gives a range deficit in the selected units and a relevant next choice', () => {
  const view = mock();
  expect(workshopGuidance(view, 'metric').message).toContain('124 m');
  expect(workshopGuidance(view, 'imperial').message).toContain('407 ft');
  expect(workshopGuidance(view, 'metric').recommend).toBe('fuel');
  expect(angleHint(view)).toContain('38°');
});
it('distinguishes stopping an incoming threat from missing the campaign objective', () => {
  const view = mock();
  const result = workshopGuidance({ ...view, hit: signal({ ...view.targets[0]!, id: -2 }) }, 'metric');
  expect(result.message).toContain('Launcher defended');
  expect(result.won).toBe(false);
});
it('does not treat an interception or a failed constraint as a career clear', () => {
  const view = mock();
  for (const cause of ['protect', 'direct', 'shield', 'platform']) {
    const advice = workshopGuidance({ ...view, outcome: signal(cause) }, 'metric');
    expect(advice.won).toBe(false);
    expect(advice.message).not.toContain('124 m');
  }
  expect(workshopGuidance({ ...view, hit: signal(view.targets[0]!) }, 'metric').won).toBe(true);
});

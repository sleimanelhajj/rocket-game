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
it('gives a range deficit in the selected units without picking a purchase', () => {
  const view = mock();
  expect(workshopGuidance(view, 'metric').message).toContain('124 m');
  expect(workshopGuidance(view, 'imperial').message).toContain('407 ft');
  expect(workshopGuidance(view, 'metric').message).toBe('124 m short');
  expect(angleHint(view)).toContain('38°');
});
it('does not treat an interception or a failed constraint as a career clear', () => {
  const view = mock();
  for (const cause of ['protect', 'direct', 'shield']) {
    const advice = workshopGuidance({ ...view, outcome: signal(cause) }, 'metric');
    expect(advice.won).toBe(false);
    expect(advice.message).not.toContain('124 m');
  }
  expect(workshopGuidance({ ...view, hit: signal(view.targets[0]!) }, 'metric').won).toBe(true);
});

it('updates the final objective hint as Warhead, ownership and equipment change', () => {
  const view = mock();
  const career = signal({ ...DEFAULT_CAREER, vehicle: 4, nuclearOwned: false });
  const nuclear = signal(false);
  const targets = [{ ...TARGETS.at(-1)!, x: 0, y: 0, z: 0, range: 12000 }];
  const message = () => workshopGuidance({ ...view, career, nuclear, targets }, 'metric').message;
  expect(message()).toContain('Warhead 40');
  career.value = { ...career.value, levels: { ...career.value.levels, warhead: 40 } };
  expect(message()).not.toMatch(/max warhead|equip nuclear/i);
  career.value = { ...career.value, nuclearOwned: true };
  expect(message()).toContain('Equip Nuclear');
  nuclear.value = true;
  expect(message()).toMatch(/amber zone/i);
  expect(message()).not.toMatch(/equip nuclear/i);
  nuclear.value = false;
  expect(message()).toContain('Equip Nuclear');
});

it('lets the vehicle card announce availability and preserves loss advice', () => {
  const view = mock();
  const career = signal({
    ...DEFAULT_CAREER,
    cash: 100,
    levels: {
      fuel: 8,
      controls: 8,
      propulsion: 8,
      income: 8,
      warhead: 8,
      radius: 8,
      structure: 0,
    },
  });
  expect(workshopGuidance({ ...view, career }, 'metric').message).not.toMatch(/ready to buy/i);
  expect(workshopGuidance({ ...view, career, outcome: signal('water') }, 'metric').message).toContain(
    'Water',
  );
});

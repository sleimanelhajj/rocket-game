import { toPropulsionVisual } from './propulsion';

it('shows the attached booster on the pad and through departure only', () => {
  expect(toPropulsionVisual(true, true, false)).toEqual({ propulsion: 'off', boosterAttached: true });
  expect(toPropulsionVisual(false, true, true)).toEqual({ propulsion: 'booster', boosterAttached: true });
  expect(toPropulsionVisual(false, false, true)).toEqual({ propulsion: 'cruise', boosterAttached: false });
  expect(toPropulsionVisual(false, false, false)).toEqual({ propulsion: 'off', boosterAttached: false });
});

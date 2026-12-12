import { toPropulsionVisual } from './propulsion';

describe('toPropulsionVisual', () => {
  it('maps each phase', () => {
    expect(toPropulsionVisual('onLauncher', 100)).toEqual({ propulsion: 'off', boosterAttached: true });
    expect(toPropulsionVisual('boost', 100)).toEqual({ propulsion: 'booster', boosterAttached: true });
    expect(toPropulsionVisual('flight', 100)).toEqual({ propulsion: 'cruise', boosterAttached: false });
    expect(toPropulsionVisual('flight', 0)).toEqual({ propulsion: 'off', boosterAttached: false });
    expect(toPropulsionVisual('falling', 0)).toEqual({ propulsion: 'off', boosterAttached: false });
    expect(toPropulsionVisual('crashed', 10)).toEqual({ propulsion: 'off', boosterAttached: false });
  });
});

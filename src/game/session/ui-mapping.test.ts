import { toHudPhase, toUiCrashCause } from './ui-mapping';

describe('sim → UI mapping', () => {
  it('maps missile phases to HUD phase ids', () => {
    expect(toHudPhase('onLauncher')).toBe('prelaunch');
    expect(toHudPhase('boost')).toBe('boost');
    expect(toHudPhase('flight')).toBe('cruise');
    expect(toHudPhase('falling')).toBe('coast');
    expect(toHudPhase('crashed')).toBe('crashed');
  });

  it('maps crash causes, reporting fuel starvation as fuel', () => {
    expect(toUiCrashCause('ground', false)).toBe('terrain');
    expect(toUiCrashCause('water', false)).toBe('water');
    expect(toUiCrashCause('outOfBounds', false)).toBe('bounds');
    expect(toUiCrashCause('ground', true)).toBe('fuel');
    expect(toUiCrashCause('outOfBounds', true)).toBe('bounds');
  });
});

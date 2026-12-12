import { createCrashDelay } from './crash-delay';

describe('createCrashDelay', () => {
  it('fires once after the delay', () => {
    const d = createCrashDelay<string>(1);
    d.start('ground');
    expect(d.tick(0.5)).toBeNull();
    expect(d.tick(0.6)).toBe('ground');
    expect(d.tick(1)).toBeNull();
  });
  it('does nothing until started, and cancel stops it', () => {
    const d = createCrashDelay<string>(0.2);
    expect(d.tick(5)).toBeNull();
    d.start('water');
    d.cancel();
    expect(d.tick(5)).toBeNull();
  });
  it('zero delay fires on the next tick', () => {
    const d = createCrashDelay<string>(0);
    d.start('x');
    expect(d.tick(0)).toBe('x');
  });
});

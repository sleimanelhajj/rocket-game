import { EdgeDetector, PressLatch } from './edge';

describe('PressLatch', () => {
  it('reports a press exactly once', () => {
    const latch = new PressLatch();
    latch.press();
    expect(latch.consume()).toBe(true);
    expect(latch.consume()).toBe(false);
  });

  it('ignores repeated presses while held (auto-repeat)', () => {
    const latch = new PressLatch();
    latch.press();
    latch.press();
    expect(latch.consume()).toBe(true);
    latch.press();
    expect(latch.consume()).toBe(false);
  });

  it('latches a quick tap released before the next sample', () => {
    const latch = new PressLatch();
    latch.press();
    latch.release();
    expect(latch.consume()).toBe(true);
    expect(latch.consume()).toBe(false);
  });

  it('fires again after release and re-press', () => {
    const latch = new PressLatch();
    latch.press();
    latch.consume();
    latch.release();
    latch.press();
    expect(latch.consume()).toBe(true);
  });
});

describe('EdgeDetector', () => {
  it('returns true only on the rising edge of a level', () => {
    const edge = new EdgeDetector();
    expect([false, true, true, false, true].map((l) => edge.update(l))).toEqual([false, true, false, false, true]);
  });
});

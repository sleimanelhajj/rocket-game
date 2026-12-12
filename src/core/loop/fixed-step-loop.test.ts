import { createFixedStepLoop } from './fixed-step-loop';

describe('fixed-step loop', () => {
  it('runs one sim step per dt of elapsed time', () => {
    const steps: number[] = [];
    const loop = createFixedStepLoop({ stepSeconds: 1 / 60, maxStepsPerFrame: 10, onStep: (dt) => steps.push(dt), onRender: () => {} });
    loop.advance(1 / 60);
    loop.advance(1 / 60);
    expect(steps).toHaveLength(2);
    expect(steps[0]).toBeCloseTo(1 / 60);
  });

  it('accumulates partial frames and reports interpolation alpha', () => {
    const alphas: number[] = [];
    let steps = 0;
    const loop = createFixedStepLoop({ stepSeconds: 0.1, maxStepsPerFrame: 10, onStep: () => steps++, onRender: (a) => alphas.push(a) });
    loop.advance(0.05);
    expect(steps).toBe(0);
    expect(alphas[0]).toBeCloseTo(0.5);
    loop.advance(0.07);
    expect(steps).toBe(1);
    expect(alphas[1]).toBeCloseTo(0.2);
  });

  it('caps steps per frame to avoid a spiral of death', () => {
    let steps = 0;
    const loop = createFixedStepLoop({ stepSeconds: 0.1, maxStepsPerFrame: 3, onStep: () => steps++, onRender: () => {} });
    loop.advance(5);
    expect(steps).toBe(3);
  });

  it('does not step while paused', () => {
    let steps = 0;
    const loop = createFixedStepLoop({ stepSeconds: 0.1, maxStepsPerFrame: 3, onStep: () => steps++, onRender: () => {} });
    loop.setPaused(true);
    loop.advance(1);
    expect(steps).toBe(0);
  });
});

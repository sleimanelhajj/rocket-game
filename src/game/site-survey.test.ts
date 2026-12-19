import { captureSurvey, surveyRange } from './site-survey';
it('shows small impacts up close and keeps tall buildings inside the portrait crop', () => {
  expect(surveyRange(10, 18, 1.8)).toBeLessThan(14);
  expect(surveyRange(10, 180, 1.8)).toBeGreaterThan(100);
  expect(surveyRange(240, 380, 0.5)).toBe(2 * surveyRange(240, 380, 1.8));
});
it('copies matching centre crops in order and discards incomplete pairs', () => {
  const draw = vi.fn();
  const source = { width: 1200, height: 800 } as HTMLCanvasElement;
  const make = () => ({ getContext: () => ({ drawImage: draw }) }) as unknown as HTMLCanvasElement;
  const render = vi.fn();
  const next = captureSurvey(source, render, make);
  expect(next()).toBeUndefined();
  expect(draw).toHaveBeenCalledOnce();
  const pair = next();
  expect(render.mock.calls).toEqual([[true], [false]]);
  expect(draw).toHaveBeenCalledTimes(2);
  expect(draw).toHaveBeenCalledWith(source, 200, 0, 800, 800, 0, 0, 256, 256);
  expect(pair?.[0]).not.toBe(pair?.[1]);
  expect(
    captureSurvey(source, render, () => ({ getContext: () => null }) as unknown as HTMLCanvasElement)(),
  ).toBeNull();
  draw.mockImplementationOnce(() => {
    throw new Error('canvas unavailable');
  });
  expect(captureSurvey(source, render, make)()).toBeNull();
});

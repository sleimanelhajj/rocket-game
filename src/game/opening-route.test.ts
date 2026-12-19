// @vitest-environment jsdom
import { showRoute } from './opening-route';
import { ROUTE_SECONDS } from '@/render/camera/opening-route';
it('counts down in player units and hands off exactly once', () => {
  const done = vi.fn();
  const tour = showRoute('imperial', false, done);
  tour.update(0, 30000, 30000);
  expect(document.body.textContent).toContain('18.6 mi');
  expect(tour.duration).toBe(6);
  tour.update(1.5, 29900, 30000);
  expect(document.body.textContent).toContain('Return to base');
  tour.update(3, 15000, 30000);
  expect(document.body.textContent).toContain('9.3 mi');
  tour.update(ROUTE_SECONDS, 0, 30000);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(document.querySelector('.opening-route')).toBeNull();
  expect(done).toHaveBeenCalledOnce();
});
it('supports skip, disposal and reduced motion', () => {
  const done = vi.fn();
  const tour = showRoute('metric', true, done);
  expect(tour.duration).toBeLessThan(ROUTE_SECONDS);
  tour.update(0, 30000, 30000);
  expect(document.body.textContent).toContain('30.0 km');
  document.querySelector('button')!.click();
  expect(done).toHaveBeenCalledOnce();
  const disposed = showRoute('metric', false, done);
  disposed.dispose();
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  expect(done).toHaveBeenCalledOnce();
});

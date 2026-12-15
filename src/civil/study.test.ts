import { studyCsv } from './report';
import { createStudy, localGravity, scaleForce } from './study';

it('runs the flight clock independently of the frame interval and clamps at touchdown', () => {
  const a = createStudy(609),
    b = createStudy(609);
  for (const s of [a, b]) {
    s.start();
    s.rate.value = 8;
  }
  for (let i = 0; i < 30; i++) a.tick(1 / 30);
  for (let i = 0; i < 120; i++) b.tick(1 / 120);
  expect(a.time.value).toBeCloseTo(b.time.value);
  expect(a.time.value).toBeCloseTo(8);
  a.seek(599);
  a.tick(3);
  expect(a.time.value).toBe(599);
  a.toggle();
  a.tick(3);
  expect(a.time.value).toBe(609);
  expect(a.running.value).toBe(false);
  a.toggle();
  expect(a.time.value).toBe(0);
  a.home();
  expect(a.mode.value).toBe('home');
  expect(a.running.value).toBe(false);
});

it('limits orbit and zoom and retains only an allowed livery', () => {
  let val = 'bad-key';
  const store = {
    getItem: () => val,
    setItem: (_k: string, v: string) => {
      val = v;
    },
  };
  const a = createStudy(609, store);
  expect(a.paint.value).toBe('Reference');
  a.finish('Copper');
  a.orbit(1, 900);
  a.zoom(100);
  expect(a.pitch.value).toBeLessThan(1.45);
  expect(a.distance.value).toBeLessThanOrEqual(2);
  expect(createStudy(609, store).paint.value).toBe('Copper');
  expect(() =>
    createStudy(609, {
      getItem() {
        throw Error();
      },
      setItem() {
        throw Error();
      },
    }).finish('Reference'),
  ).not.toThrow();
});
it('distinguishes falling freely from the strength of local gravity', () => {
  const g = localGravity(105755);
  expect(g).toBeGreaterThan(9);
  expect(g).toBeLessThan(9.6);
  expect(scaleForce(2, 105755, -g)).toBeCloseTo(0);
  expect(scaleForce(2, 0, 0)).toBeCloseTo(19.61, 1);
});
it('exports a reconstructed sample for each second plus the exact turning point', () => {
  const rows = studyCsv(2).trim().split('\r\n');
  expect(rows).toHaveLength(612);
  expect(rows[0]).toContain('NS13_reconstructed_s');
  const peak = rows.find((sample) => sample.includes('105754.63'));
  expect(peak?.split(',').slice(5, 7)).toEqual(['2', '0.000']);
});

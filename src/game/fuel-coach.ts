/** Show one short tip on actual launches 1, 6, 11, ... */
export function createFuelCoach() {
  let launches = 0,
    steady = 0,
    previous = 0,
    eligible = false;
  return {
    launch() {
      eligible = launches++ % 5 === 0;
      steady = previous = 0;
    },
    update(dt: number, throttle: number, speed: number, cap: number) {
      if (!eligible) return false;
      const plateau =
        throttle >= 0.999 && speed >= 0.965 * cap && Math.abs(speed - previous) <= cap * dt * 0.045;
      previous = speed;
      if (!plateau && steady >= 0.35) eligible = false;
      steady = plateau ? steady + dt : 0;
      if (steady > 3.8) eligible = false;
      return eligible && steady >= 0.35;
    },
  };
}

import { describe, expect, it } from 'vitest';
import {
  APOGEE_M,
  APOGEE_S,
  CHUTE_S,
  CUTOFF_S,
  DROGUE_S,
  EVENTS,
  FLIGHT_SECONDS,
  MAX_SPEED_MPS,
  SEPARATION_S,
  SITE_MSL_M,
  sampleFlight,
} from './profile';

describe('NS-13 capsule reconstruction', () => {
  it('matches published duration, capsule heights and peak ascent speed', () => {
    expect(FLIGHT_SECONDS).toBe(609);
    expect(APOGEE_M).toBeCloseTo(105754.6272, 4);
    expect(MAX_SPEED_MPS).toBeCloseTo(997.79328, 5);
    const peak = sampleFlight(APOGEE_S);
    expect(peak.speedMps).toBeCloseTo(0);
    expect(peak.altitudeM).toBeCloseTo(APOGEE_M);
    expect((peak.altitudeM + SITE_MSL_M) / 0.3048).toBeCloseTo(350611);
    expect(sampleFlight(CUTOFF_S).speedMps).toBeCloseTo(MAX_SPEED_MPS);
  });

  it('holds the endpoints outside the replay and orders mission events', () => {
    for (const t of [0, FLIGHT_SECONDS]) {
      expect(sampleFlight(t)).toMatchObject({ altitudeM: 0, speedMps: 0 });
    }
    expect(sampleFlight(-1)).toEqual(sampleFlight(0));
    expect(sampleFlight(610)).toEqual(sampleFlight(609));
    const times = EVENTS.map((event) => event.seconds);
    expect(times).toEqual([0, CUTOFF_S, SEPARATION_S, APOGEE_S, DROGUE_S, CHUTE_S, FLIGHT_SECONDS]);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(new Set(times.map((t) => sampleFlight(t).phase)).size).toBe(times.length);
  });

  it('rises and falls only once and stays within ascent and reentry acceleration limits', () => {
    for (let t = 0.25; t < FLIGHT_SECONDS; t += 0.25) {
      const { altitudeM, speedMps, accelerationMps2 } = sampleFlight(t);
      expect(altitudeM).toBeGreaterThan(0);
      expect(altitudeM).toBeLessThanOrEqual(APOGEE_M);
      expect(Math.sign(speedMps)).toBe(Math.sign(APOGEE_S - t));
      expect(speedMps).toBeLessThanOrEqual(MAX_SPEED_MPS + 1e-8);
      expect(accelerationMps2).toBeGreaterThan(-9.81);
      expect(accelerationMps2).toBeLessThan(t < CUTOFF_S ? 19.6 : 44);
    }
  });

  it('keeps the derivatives consistent on both sides of the peak and through joins', () => {
    const step = 0.0001;
    const samples = Array.from({ length: 608 }, (_, i) => i + 1);
    for (const t of [...samples, APOGEE_S, 608.5, 608.8]) {
      const before = sampleFlight(t - step);
      const after = sampleFlight(t + step);
      const at = sampleFlight(t);
      expect((after.altitudeM - before.altitudeM) / (2 * step)).toBeCloseTo(at.speedMps, 2);
      if (t !== CUTOFF_S) {
        expect((after.speedMps - before.speedMps) / (2 * step)).toBeCloseTo(at.accelerationMps2, 2);
      }
    }
  });

  it('approximates inverse-square gravity during free fall', () => {
    for (let t = CUTOFF_S; t <= 341; t++) {
      const { altitudeM, accelerationMps2 } = sampleFlight(t);
      const gravity = 9.80665 / (1 + (altitudeM + SITE_MSL_M) / 6371000) ** 2;
      expect(Math.abs(accelerationMps2 + gravity)).toBeLessThan(0.01);
    }
  });

  it('slows through parachute deployment and settles at touchdown', () => {
    expect(sampleFlight(DROGUE_S).speedMps).toBeLessThan(sampleFlight(CHUTE_S).speedMps);
    expect(sampleFlight(CHUTE_S).speedMps).toBeLessThan(sampleFlight(550).speedMps);
    expect(sampleFlight(550).speedMps).toBeCloseTo(-7.2);
    for (let t = DROGUE_S; t < FLIGHT_SECONDS; t += 0.125) {
      expect(sampleFlight(t).accelerationMps2).toBeGreaterThanOrEqual(-1e-10);
    }
    expect(sampleFlight(608.999).speedMps).toBeCloseTo(0);
    expect(sampleFlight(FLIGHT_SECONDS - 1e-6).altitudeM).toBeGreaterThan(0);
  });
});

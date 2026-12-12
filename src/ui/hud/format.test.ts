import { describe, expect, it } from 'vitest';
import { formatAltitude, formatDistance, formatGLoad, formatPercent, formatSpeed, fuelTone, gLoadTone, phaseLabel } from './format';
import { CRITICAL_FUEL_FRACTION, HIGH_G_WARNING, LOW_FUEL_FRACTION } from './hud-config';

describe('formatSpeed', () => {
  it('shows km/h in metric', () => {
    expect(formatSpeed(100, 'metric')).toEqual({ value: '360', unit: 'km/h' });
  });
  it('shows mph in imperial', () => {
    expect(formatSpeed(100, 'imperial')).toEqual({ value: '224', unit: 'mph' });
  });
  it('renders a dash for non-finite input', () => {
    expect(formatSpeed(Number.NaN, 'metric').value).toBe('—');
  });
});

describe('formatDistance', () => {
  it('uses the altitude unit and groups thousands for personal records and results', () => {
    expect(formatDistance(1234, 'metric')).toBe('1,234 m');
    expect(formatDistance(1000, 'imperial')).toBe('3,281 ft');
    expect(formatDistance(0, 'imperial')).toBe('0 ft');
    expect(formatDistance(Infinity, 'metric')).toBe('—');
  });
});

describe('formatAltitude', () => {
  it('shows meters in metric', () => {
    expect(formatAltitude(1234.4, 'metric')).toEqual({ value: '1234', unit: 'm' });
  });
  it('shows feet in imperial', () => {
    expect(formatAltitude(1000, 'imperial')).toEqual({ value: '3281', unit: 'ft' });
  });
  it('keeps negative altitude (below sea level)', () => {
    expect(formatAltitude(-3, 'metric').value).toBe('-3');
  });
  it('never shows negative zero', () => {
    expect(formatAltitude(-0.2, 'metric').value).toBe('0');
  });
});

describe('formatGLoad / formatPercent', () => {
  it('formats g with one decimal', () => {
    expect(formatGLoad(4.25)).toEqual({ value: '4.3', unit: 'G' });
  });
  it('formats a fraction as an integer percent, clamped', () => {
    expect(formatPercent(0.456)).toEqual({ value: '46', unit: '%' });
    expect(formatPercent(1.4).value).toBe('100');
  });
});

describe('tones and labels', () => {
  it('fuel tone follows thresholds', () => {
    expect(fuelTone(LOW_FUEL_FRACTION + 0.01)).toBe('normal');
    expect(fuelTone(LOW_FUEL_FRACTION)).toBe('warning');
    expect(fuelTone(CRITICAL_FUEL_FRACTION)).toBe('danger');
  });
  it('g tone warns at high |g|', () => {
    expect(gLoadTone(HIGH_G_WARNING)).toBe('warning');
    expect(gLoadTone(-HIGH_G_WARNING)).toBe('warning');
    expect(gLoadTone(1)).toBe('normal');
  });
  it('maps known phases and upper-cases unknown ones', () => {
    expect(phaseLabel('prelaunch')).toBe('READY');
    expect(phaseLabel('spin')).toBe('SPIN');
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import type { UnitSystem } from '@/config/settings-defaults';
import { Hud } from './hud';
import type { HudView } from './types';

afterEach(cleanup);

function makeHud() {
  return {
    speedMps: signal(100),
    altitudeM: signal(1000),
    fuelFraction: signal(0.5),
    throttle: signal(0.75),
    gLoad: signal(2),
    phase: signal('boost'),
    fps: signal(60),
  } satisfies HudView;
}

const readout = (name: string) => screen.getByRole('group', { name }).textContent ?? '';

describe('Hud', () => {
  it('shows metric values with units', () => {
    render(<Hud hud={makeHud()} units={signal<UnitSystem>('metric')} showFps={signal(false)} onPause={() => undefined} />);
    expect(readout('Speed')).toContain('360');
    expect(readout('Speed')).toContain('km/h');
    expect(readout('Altitude')).toContain('1000');
    expect(readout('Altitude')).toContain('m');
    expect(readout('G-load')).toContain('2.0');
    expect(screen.getByRole('meter', { name: 'Fuel' }).getAttribute('aria-valuenow')).toBe('50');
    expect(screen.getByRole('meter', { name: 'Throttle' }).getAttribute('aria-valuenow')).toBe('75');
    expect(screen.getByText('BOOST')).toBeTruthy();
  });

  it('converts to imperial when units change', () => {
    const units = signal<UnitSystem>('metric');
    render(<Hud hud={makeHud()} units={units} showFps={signal(false)} onPause={() => undefined} />);
    act(() => {
      units.value = 'imperial';
    });
    expect(readout('Speed')).toContain('224');
    expect(readout('Speed')).toContain('mph');
    expect(readout('Altitude')).toContain('3281');
    expect(readout('Altitude')).toContain('ft');
  });

  it('updates when hud signals change', () => {
    const hud = makeHud();
    render(<Hud hud={hud} units={signal<UnitSystem>('metric')} showFps={signal(false)} onPause={() => undefined} />);
    act(() => {
      hud.speedMps.value = 200;
    });
    expect(readout('Speed')).toContain('720');
  });

  it('warns on low fuel', () => {
    const hud = makeHud();
    hud.fuelFraction.value = 0.1;
    render(<Hud hud={hud} units={signal<UnitSystem>('metric')} showFps={signal(false)} onPause={() => undefined} />);
    expect(screen.getByText('LOW FUEL')).toBeTruthy();
  });

  it('shows FPS only when enabled', () => {
    const showFps = signal(false);
    render(<Hud hud={makeHud()} units={signal<UnitSystem>('metric')} showFps={showFps} onPause={() => undefined} />);
    expect(screen.queryByRole('group', { name: 'FPS' })).toBeNull();
    act(() => {
      showFps.value = true;
    });
    expect(readout('FPS')).toContain('60');
  });

  it('calls onPause and renders the controls slot', () => {
    const onPause = vi.fn();
    render(
      <Hud
        hud={makeHud()}
        units={signal<UnitSystem>('metric')}
        showFps={signal(false)}
        onPause={onPause}
        controlsSlot={<div data-testid="touch" />}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onPause).toHaveBeenCalled();
    expect(screen.getByTestId('touch')).toBeTruthy();
  });
});

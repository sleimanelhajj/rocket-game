// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { createStudy } from '@/civil/study';
import { FLIGHT_SECONDS } from '@/civil/profile';
import { DEFAULT_SETTINGS } from '@/config/settings-defaults';
import { FlightStudy } from './flight-study';
afterEach(cleanup);
it('opens a non-steerable study, seeks to apogee, switches finish, then preserves arcade play', () => {
  const study = createStudy(FLIGHT_SECONDS);
  const play = vi.fn();
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  render(
    <FlightStudy
      study={study}
      settings={signal({ ...DEFAULT_SETTINGS, masterVolume: 0 })}
      onPlay={play}
      onSettings={vi.fn()}
    />,
  );
  click('Launch study');
  expect(study.running.value).toBe(true);
  click('Apogee');
  expect(study.running.value).toBe(false);
  expect(screen.getByText('105.75')).toBeTruthy();
  click('Scale experiment');
  expect(screen.getByText('0.00 N')).toBeTruthy();
  click('Main menu');
  click('Inspect');
  click('Capsule');
  expect(study.focus.value).toBe('Capsule');
  click('Booster');
  expect(study.focus.value).toBe('Booster');
  click('Copper');
  expect(study.paint.value).toBe('Copper');
  click('Main menu');
  click('Play');
  expect(play).toHaveBeenCalledOnce();
});

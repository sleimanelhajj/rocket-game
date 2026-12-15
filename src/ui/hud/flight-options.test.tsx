// @vitest-environment jsdom
import { fireEvent, render, screen, cleanup, within } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { FlightOptions, ReplayBar, Instrument } from './flight-options';
import { sanitizeOptions } from '@/config/flight-options';

afterEach(cleanup);
it('switches individual options and dismisses the menu', () => {
  const options = signal(sanitizeOptions(null));
  expect(options.value.ambient).toBe(true);
  expect(sanitizeOptions({ ambient: false }).ambient).toBe(false);
  render(
    <FlightOptions
      view={{
        options,
        update: (patch) => {
          options.value = { ...options.value, ...patch };
        },
      }}
    />,
  );
  const viewButton = screen.getByRole('button', { name: 'View' });
  expect(fireEvent.mouseDown(viewButton)).toBe(false);
  fireEvent.click(viewButton);
  fireEvent.click(screen.getByRole('button', { name: 'Profile' }));
  fireEvent.click(screen.getByRole('button', { name: 'Heavy rain' }));
  fireEvent.click(screen.getByRole('button', { name: 'Morning' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cockpit instruments' }));
  fireEvent.click(screen.getByRole('button', { name: 'Environmental audio' }));
  expect(options.value).toEqual({
    camera: 'profile',
    time: 'morning',
    weather: 'rain',
    cockpit: true,
    ambient: false,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByText('Profile')).toBeNull();
});

it('round-trips all eight weather choices and the saved sunset key under their display names', () => {
  const options = signal(sanitizeOptions({ weather: 'cloudy', time: 'sunset' }));
  const update = (patch: Partial<typeof options.value>) => {
    options.value = sanitizeOptions({ ...options.value, ...patch });
  };
  render(<FlightOptions view={{ options, update }} />);
  fireEvent.click(screen.getByRole('button', { name: 'View' }));
  expect(screen.getByRole('button', { name: 'Golden hour', pressed: true })).toBeTruthy();
  const weather = within(screen.getByRole('group', { name: 'Weather' }));
  expect(weather.getByRole('button', { name: 'Overcast', pressed: true })).toBeTruthy();
  expect(weather.getAllByRole('button')).toHaveLength(8);
  for (const [name, key] of Object.entries({
    Auto: 'auto',
    Clear: 'clear',
    'Partly cloudy': 'partly',
    Overcast: 'cloudy',
    'Valley mist': 'mist',
    Drizzle: 'drizzle',
    'Heavy rain': 'rain',
    'After rain': 'after',
  })) {
    fireEvent.click(weather.getByRole('button', { name }));
    expect(options.value.weather).toBe(key);
    expect(options.value.time).toBe('sunset');
  }
});

it('keeps a digital value on each instrument', () => {
  render(<Instrument label="Altitude" fraction={0.33} reading={{ value: '1700', unit: 'ft' }} />);
  expect(screen.getByRole('group', { name: 'Altitude' }).textContent).toContain('1700');
  expect(screen.getByText('ft')).toBeTruthy();
});

it('provides independent camera, transport and exit controls', () => {
  const view = {
    paused: signal(false),
    duration: signal(5),
    cursor: signal(1),
    replayCamera: signal<'orbit'>('orbit'),
    changeAngle: vi.fn(),
    togglePause: vi.fn(),
    seek: vi.fn(),
    startReplay: vi.fn(),
    stopReplay: vi.fn(),
  };
  render(<ReplayBar view={view} />);
  fireEvent.click(screen.getByText('Wide'));
  fireEvent.click(screen.getByText('Pause'));
  fireEvent.click(screen.getByText('Results'));
  expect(view.changeAngle).toHaveBeenCalledWith('wide');
  expect(view.togglePause).toHaveBeenCalledOnce();
  expect(view.stopReplay).toHaveBeenCalledOnce();
});

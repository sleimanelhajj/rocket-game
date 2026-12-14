// @vitest-environment jsdom
import { fireEvent, render, screen, cleanup } from '@testing-library/preact';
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
  fireEvent.click(screen.getByRole('button', { name: 'Rain' }));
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

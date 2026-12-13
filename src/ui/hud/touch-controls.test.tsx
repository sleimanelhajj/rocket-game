// @vitest-environment jsdom
import { render } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { TouchControls, type TouchControlsVisual } from './touch-controls';

const zones = {
  stick: { x0: 0, y0: 0.25, x1: 0.5, y1: 1 },
  throttle: { x0: 0.85, y0: 0.15, x1: 1, y1: 0.65 },
  launch: { x0: 0.62, y0: 0.7, x1: 0.84, y1: 1 },
};
const idle: TouchControlsVisual = { stick: null, throttleActive: false, launchPressed: false, throttle: 0.5, showLaunch: true };

describe('TouchControls', () => {
  it('renders throttle track and launch zone, but no stick while idle', () => {
    const { container } = render(<TouchControls visual={signal(idle)} zones={zones} />);
    expect(container.querySelector('.touch__throttle')).not.toBeNull();
    expect(container.querySelector('.touch__launch')).not.toBeNull();
    expect(container.querySelector('.touch__stick')).toBeNull();
    expect(container.textContent).toContain('Drag');
    expect(container.textContent).toContain('50%');
  });

  it('shows stick base and knob at pointer positions', () => {
    const v = signal<TouchControlsVisual>({ ...idle, stick: { originX: 100, originY: 200, knobX: 130, knobY: 180 } });
    const { container } = render(<TouchControls visual={v} zones={zones} />);
    const knob = container.querySelector<HTMLElement>('.touch__stick-knob');
    expect(knob?.style.left).toBe('130px');
    expect(knob?.style.top).toBe('180px');
  });

  it('hides the launch zone once launched and fills throttle to its value', () => {
    const v = signal<TouchControlsVisual>({ ...idle, showLaunch: false, throttle: 0.75 });
    const { container } = render(<TouchControls visual={v} zones={zones} />);
    expect(container.querySelector('.touch__launch')).toBeNull();
    expect(container.querySelector<HTMLElement>('.touch__throttle-fill')?.style.height).toBe('75%');
  });

  it('is aria-hidden (purely decorative; input comes from pointer events)', () => {
    const { container } = render(<TouchControls visual={signal(idle)} zones={zones} />);
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });
});

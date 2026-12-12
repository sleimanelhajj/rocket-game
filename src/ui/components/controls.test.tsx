// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { Button, Gauge, IconButton, IconPause, SegmentedControl, Slider, StatReadout, Toggle } from './index';

afterEach(cleanup);

describe('Button', () => {
  it('calls onClick when clicked', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Launch</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Launch' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not call onClick when disabled', () => {
    const onClick = vi.fn();
    render(
      <Button onClick={onClick} disabled>
        Launch
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Launch' });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('applies variant and size classes and defaults to type=button', () => {
    render(
      <Button variant="danger" size="lg">
        Abort
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Abort' });
    expect(btn.className).toContain('ui-btn--danger');
    expect(btn.className).toContain('ui-btn--lg');
    expect(btn.getAttribute('type')).toBe('button');
  });
});

describe('IconButton', () => {
  it('uses label as accessible name', () => {
    const onClick = vi.fn();
    render(<IconButton label="Pause" icon={<IconPause />} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onClick).toHaveBeenCalled();
  });
});

describe('Slider', () => {
  it('calls onChange with a number', () => {
    const onChange = vi.fn();
    render(<Slider label="Sensitivity" value={1} min={0} max={3} step={0.5} onChange={onChange} />);
    const input = screen.getByLabelText('Sensitivity');
    fireEvent.input(input, { target: { value: '2.5' } });
    expect(onChange).toHaveBeenCalledWith(2.5);
  });

  it('shows the formatted value', () => {
    render(<Slider label="Volume" value={0.5} min={0} max={1} onChange={() => undefined} formatValue={(v) => `${v * 100}%`} />);
    expect(screen.getByText('50%')).toBeTruthy();
  });
});

describe('Toggle', () => {
  it('reports state and toggles', () => {
    const onChange = vi.fn();
    render(<Toggle label="Invert Y" checked={false} onChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Invert Y' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('does not toggle when disabled', () => {
    const onChange = vi.fn();
    render(<Toggle label="FPS" checked onChange={onChange} disabled />);
    fireEvent.click(screen.getByRole('switch', { name: 'FPS' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('SegmentedControl', () => {
  const options = [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
  ] as const;

  it('marks the selected option and selects on click', () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Quality" options={options} value="medium" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Medium' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'High' }));
    expect(onChange).toHaveBeenCalledWith('high');
  });

  it('moves selection with arrow keys', () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Quality" options={options} value="medium" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Medium' }), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('high');
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Medium' }), { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('low');
  });
});

describe('StatReadout', () => {
  it('renders label, value and unit', () => {
    render(<StatReadout label="Speed" value="720" unit="km/h" />);
    const group = screen.getByRole('group', { name: 'Speed' });
    expect(group.textContent).toContain('720');
    expect(group.textContent).toContain('km/h');
  });
});

describe('Gauge', () => {
  it('clamps value and exposes percent', () => {
    const { rerender } = render(<Gauge label="Fuel" value={1.7} />);
    expect(screen.getByRole('meter', { name: 'Fuel' }).getAttribute('aria-valuenow')).toBe('100');
    rerender(<Gauge label="Fuel" value={0.25} />);
    expect(screen.getByRole('meter', { name: 'Fuel' }).getAttribute('aria-valuenow')).toBe('25');
  });
});

describe('Screen', () => {
  it('focuses the autofocus element on mount', async () => {
    const { Screen } = await import('./index');
    render(
      <Screen title="Menu">
        <Button>Other</Button>
        <Button autoFocus>Play</Button>
      </Screen>,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Play' }));
  });
});

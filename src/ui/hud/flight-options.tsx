import { useState } from 'preact/hooks';
import { CAMERAS, TIMES, WEATHER } from '@/config/flight-options';
import type { PresentationView } from '@/ui/app-shell/types';
import type { Formatted } from './format';
import './flight-options.css';

const timeLabels: Record<(typeof TIMES)[number], string> = {
  auto: 'Auto',
  morning: 'Morning',
  day: 'Day',
  sunset: 'Golden hour',
};

const weatherLabels: Record<(typeof WEATHER)[number], string> = {
  auto: 'Auto',
  clear: 'Clear',
  partly: 'Partly cloudy',
  cloudy: 'Overcast',
  mist: 'Valley mist',
  drizzle: 'Drizzle',
  rain: 'Heavy rain',
  after: 'After rain',
};

function Choices<T extends string>({
  label,
  list,
  labels,
  value,
  choose,
}: {
  label: string;
  list: readonly T[];
  labels?: Record<T, string>;
  value: T;
  choose: (v: T) => void;
}) {
  return (
    <div class="view-choices" role="group" aria-label={label}>
      {list.map((v) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => choose(v)}>
          {labels?.[v] ?? v[0]!.toUpperCase() + v.slice(1)}
        </button>
      ))}
    </div>
  );
}

export function FlightOptions({ view }: { view: Pick<PresentationView, 'options' | 'update'> }) {
  const [open, setOpen] = useState(false);
  const o = view.options.value;
  return (
    <div
      class="view-picker hud__interactive"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.preventDefault()}
    >
      <button
        class="view-button"
        type="button"
        aria-expanded={open}
        aria-label="View"
        onClick={() => setOpen(!open)}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path d="M2 7h5l2-3h6l2 3h5v13H2Z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
        <span>View</span>
      </button>
      {open && (
        <section class="view-panel" aria-label="Flight options">
          <header>
            Flight options
            <button type="button" onClick={() => setOpen(false)}>
              Done
            </button>
          </header>
          <h3>Camera</h3>
          <Choices
            label="Camera"
            list={CAMERAS}
            value={o.camera}
            choose={(camera) => view.update({ camera })}
          />
          <h3>Time of day</h3>
          <Choices
            label="Time of day"
            list={TIMES}
            labels={timeLabels}
            value={o.time}
            choose={(time) => view.update({ time })}
          />
          <h3>Weather</h3>
          <Choices
            label="Weather"
            list={WEATHER}
            labels={weatherLabels}
            value={o.weather}
            choose={(weather) => view.update({ weather })}
          />
          <div class="view-toggles">
            <button
              type="button"
              aria-pressed={o.cockpit}
              onClick={() => view.update({ cockpit: !o.cockpit })}
            >
              Cockpit instruments
            </button>
            <button
              type="button"
              aria-pressed={o.ambient}
              onClick={() => view.update({ ambient: !o.ambient })}
            >
              Environmental audio
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

const clock = (s: number) =>
  Math.floor(s / 60) +
  ':' +
  (Math.floor(s) % 60).toString().padStart(2, '0') +
  '.' +
  (Math.floor(s * 10) % 10);
type Transport = Pick<
  PresentationView,
  | 'paused'
  | 'cursor'
  | 'duration'
  | 'replayCamera'
  | 'changeAngle'
  | 'seek'
  | 'startReplay'
  | 'stopReplay'
  | 'togglePause'
>;
export function ReplayBar({ view }: { view: Transport }) {
  const t = view.cursor.value,
    end = view.duration.value;
  return (
    <section class="replay-bar" aria-label="Flight replay">
      <header>
        <b>Replay</b>
        <output>
          {clock(t)} / {clock(end)}
        </output>
        <button type="button" onClick={view.stopReplay}>
          Results
        </button>
      </header>
      <div class="replay-scrub">
        <button type="button" onClick={view.togglePause}>
          {t >= end ? 'Again' : view.paused.value ? 'Play' : 'Pause'}
        </button>
        <input
          type="range"
          min={0}
          max={end}
          step="any"
          value={t}
          aria-label="Replay time"
          onInput={(e) => view.seek(Number(e.currentTarget.value))}
        />
        <button type="button" onClick={view.startReplay}>
          Restart
        </button>
      </div>
      <Choices
        label="Replay camera"
        list={CAMERAS}
        value={view.replayCamera.value}
        choose={view.changeAngle}
      />
    </section>
  );
}

const marks = Array.from({ length: 31 }, (_, i) => (
  <path
    key={i}
    transform={'rotate(' + (i * 9 - 135) + ' 60 60)'}
    d={i % 5 === 0 ? 'M60 10v8' : 'M60 10v4'}
    stroke-width={i % 5 === 0 ? 2 : 1}
  />
));
export function Instrument({
  label,
  reading,
  fraction,
}: {
  label: string;
  reading: Formatted;
  fraction: number;
}) {
  const amount = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0;
  return (
    <div class="instrument" role="group" aria-label={label}>
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <circle cx="60" cy="60" r="55" stroke="#48616a" />
        <g stroke="#94aeb9">{marks}</g>
        <path
          d="M23.23 96.77a52 52 0 1 1 73.54 0"
          pathLength="1"
          stroke="currentColor"
          stroke-width="3"
          stroke-dasharray={amount + ' 1'}
        />
        <path transform={'rotate(' + (270 * amount - 135) + ' 60 60)'} d="M60 6l-4 16h8Z" fill="#ffbb55" />
      </svg>
      <span>{label}</span>
      <strong>{reading.value}</strong>
      <small>{reading.unit}</small>
    </div>
  );
}

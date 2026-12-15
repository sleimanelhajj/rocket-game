import { useEffect, useRef } from 'preact/hooks';
import type { ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import { APOGEE_M, EVENTS, FLIGHT_SECONDS, MAX_SPEED_MPS, SITE_MSL_M, sampleFlight } from '@/civil/profile';
import { type Finish, PAINTS, type Study, scaleForce, localGravity } from '@/civil/study';
import { downloadCsv, formatTime, plot } from '@/civil/report';
import { studySound } from '@/civil/audio';
import type { MainMenuProps } from './main-menu';
import './flight-study.css';

interface Props extends MainMenuProps {
  study: Study;
  settings: ReadonlySignal<Settings>;
}
const source = 'https://www.blueorigin.com/news/new-shepard-mission-ns-13-launch-updates';
function Brand() {
  return (
    <span class="ns-brand">
      <svg viewBox="0 0 36 36" width="34" height="34" fill="none" aria-hidden="true">
        <circle cx="18" cy="18" r="14.4" stroke="currentColor" stroke-width="1.4" />
        <path d="M2 28 Q18 27 30 4 Q25 27 12 29Z" fill="#ffc05b" />
        <path d="M5 24 L9 17 14 17 18 10 20 14" stroke="currentColor" stroke-width="1.8" />
      </svg>
      Flight Lab
    </span>
  );
}

function Home({ study, onSettings, onDistance, onDrive, onPlay }: Props) {
  return (
    <>
      <header>
        <Brand />
        <button onClick={onSettings} class="ns-button">
          Settings
        </button>
      </header>
      <div class="ns-hero">
        <span class="ns-eyebrow">NS-13 &nbsp; / &nbsp; 13 OCT 2020</span>
        <h1>
          New <br />
          Shepard
        </h1>
        <p>
          Blue Origin’s uncrewed research flight
          <br />
          from West Texas to the edge of space.
        </p>
        <div class="ns-actions">
          <button class="ns-primary" onClick={study.start}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 0L13 7L2 14Z" fill="currentColor" />
            </svg>{' '}
            Launch study
          </button>
          <button
            class="ns-button"
            onClick={() => {
              study.mode.value = 'inspect';
            }}
          >
            Inspect
          </button>
        </div>
      </div>
      <footer class="ns-footer">
        <span>Arcade</span>
        <button onClick={onPlay} aria-label="Play">
          Play <small>Sandbox</small>
        </button>
        {onDistance && <button onClick={onDistance}>Distance Run</button>}
        {onDrive && (
          <button onClick={onDrive}>
            Highland Drive <small>4×4</small>
          </button>
        )}
      </footer>
    </>
  );
}

function Inspect({ study: s }: { study: Study }) {
  return (
    <div class="ns-hero ns-details">
      <span class="ns-eyebrow">Exterior study &nbsp; / &nbsp; NS-13</span>
      <h2>New Shepard</h2>
      <p>Drag to orbit the model. Use + or − to zoom in on the capsule and booster.</p>
      <div class="ns-framing" role="group" aria-label="Inspection camera">
        {(['Full stack', 'Capsule', 'Booster'] as const).map((section) => (
          <button
            key={section}
            aria-pressed={s.focus.value === section}
            onClick={() => {
              s.resetCamera();
              s.focus.value = section;
            }}
          >
            {section}
          </button>
        ))}
      </div>
      <div class="ns-options" role="group" aria-label="Paint finish">
        {(Object.keys(PAINTS) as Finish[]).map((name) => (
          <button key={name} aria-pressed={name === s.paint.value} onClick={() => s.finish(name)}>
            <i style={{ background: PAINTS[name] }} />
            {name}
          </button>
        ))}
      </div>
      <small>Reference restores the mission colours. Other finishes are cosmetic.</small>
      <button class="ns-primary" onClick={s.start}>
        Launch study
      </button>
    </div>
  );
}

function Scale({ study: s }: { study: Study }) {
  const sample = sampleFlight(s.time.value);
  const h = sample.altitudeM + SITE_MSL_M;
  const a = sample.accelerationMps2;
  const mass = s.mass.value;
  return (
    <section class="ns-reading ns-experiment">
      <div class="ns-row">
        <strong>Scale experiment</strong>
        <button class="ns-close" aria-label="Close experiment" onClick={() => (s.lab.value = false)}>
          ×
        </button>
      </div>
      <label>
        Test mass <b>{mass.toFixed(1)} kg</b>
        <input
          aria-label="Test mass"
          type="range"
          min=".5"
          max="10"
          step=".5"
          value={mass}
          onInput={(e) => (s.mass.value = Number(e.currentTarget.value))}
        />
      </label>
      <div class="ns-row">
        Local gravity <b>{localGravity(h).toFixed(2)} m/s²</b>
      </div>
      <div class="ns-row">
        Vertical acceleration <b>{a.toFixed(2)} m/s²</b>
      </div>
      <div class="ns-row">
        Scale reading <b>{scaleForce(mass, h, a).toFixed(2)} N</b>
      </div>
      <p>
        At apogee, the mass and capsule fall together. The floor exerts almost no force even though gravity is
        still strong.
      </p>
      <small>
        Ideal floor scale, vertical motion only. Changing the mass tests the scale without altering the
        flight.
      </small>
      <button class="ns-button" onClick={() => downloadCsv(mass)}>
        Export study CSV
      </button>
    </section>
  );
}

function Transport({ study: s }: { study: Study }) {
  const t = s.time.value,
    current = sampleFlight(t);
  const pointY = 46 - (43 * current.altitudeM) / APOGEE_M;
  const button = t === FLIGHT_SECONDS ? 'Replay' : s.running.value ? 'Pause' : 'Resume';
  return (
    <>
      {s.lab.value ? (
        <Scale study={s} />
      ) : (
        <section class="ns-reading">
          <span class="ns-eyebrow">{t === 0 ? 'Liftoff' : current.phase}</span>
          <div class="ns-value">
            <b>{(current.altitudeM / 1000).toFixed(2)}</b> km
          </div>
          <small>Above launch ground</small>
          <div class="ns-row">
            Vertical speed<b>{Math.round(current.speedMps)} m/s</b>
          </div>
          <div class="ns-row">
            Acceleration<b>{current.accelerationMps2.toFixed(2)} m/s²</b>
          </div>
          <button
            class="ns-button"
            onClick={() => {
              s.running.value = false;
              s.lab.value = true;
            }}
          >
            Scale experiment
          </button>
        </section>
      )}
      <section class="ns-transport">
        <div class="ns-row">
          <button class="ns-primary" onClick={s.toggle}>
            {button}
          </button>
          <strong>T+{formatTime(t)}</strong>
          <label class="ns-rate">
            <span>Playback</span>{' '}
            <select
              aria-label="Playback speed"
              value={s.rate.value}
              onChange={(e) => (s.rate.value = Number(e.currentTarget.value))}
            >
              {[1, 2, 4, 8, 16, 32].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </label>
          <b class="ns-mission">NS-13 &nbsp; / &nbsp; Reconstruction</b>
          <button class="ns-export" onClick={() => downloadCsv(s.mass.value)}>
            CSV ↓
          </button>
        </div>
        <div class="ns-plot">
          <svg
            viewBox={'0 0 ' + FLIGHT_SECONDS + ' 48'}
            preserveAspectRatio="none"
            role="img"
            aria-label="Capsule altitude over time"
          >
            <defs>
              <linearGradient id="ns-curve" x1="0" y1="0" x2="0" y2="1">
                <stop stop-color="#77cdfa" stop-opacity=".32" />
                <stop offset="1" stop-color="#77cdfa" stop-opacity="0" />
              </linearGradient>
            </defs>
            <polygon points={plot} fill="url(#ns-curve)" />
            <polyline
              fill="none"
              stroke="#91d0ef"
              stroke-width="1.6"
              points={plot}
              vector-effect="non-scaling-stroke"
            />
            <path
              d={'M' + t + ' 0V48'}
              stroke="#ffbd54"
              stroke-width="1.4"
              vector-effect="non-scaling-stroke"
            />
          </svg>
          <i style={{ left: (t / FLIGHT_SECONDS) * 100 + '%', top: (pointY / 48) * 100 + '%' }} />
          <input
            type="range"
            min="0"
            max={FLIGHT_SECONDS}
            step=".01"
            aria-label="Mission time"
            aria-valuetext={formatTime(t)}
            value={t}
            onInput={(e) => s.seek(Number(e.currentTarget.value))}
          />
        </div>
        <div class="ns-events">
          {EVENTS.map((ev, i) => (
            <button
              key={ev.label}
              aria-pressed={t >= ev.seconds && t < (EVENTS[i + 1]?.seconds ?? Infinity)}
              onClick={() => s.seek(ev.seconds)}
            >
              {ev.label}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

function Evidence({ study: s }: { study: Study }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        class="ns-button"
        onClick={() => {
          s.running.value = false;
          ref.current?.showModal();
        }}
      >
        Flight data
      </button>
      <dialog ref={ref} aria-label="Mission data">
        <div class="ns-row">
          <span class="ns-eyebrow">NS-13 &nbsp; / &nbsp; 13 Oct 2020</span>
          <button class="ns-close" aria-label="Close flight data" onClick={() => ref.current?.close()}>
            ×
          </button>
        </div>
        <h2>Flight data</h2>
        <p>Blue Origin reported three benchmarks for the uncrewed mission.</p>
        <div class="ns-row">
          Capsule apogee <b>{(APOGEE_M / 1000).toFixed(2)} km AGL</b>
        </div>
        <div class="ns-row">
          Peak ascent speed <b>{MAX_SPEED_MPS.toFixed(1)} m/s</b>
        </div>
        <div class="ns-row">
          Mission duration <b>10 min 9 s</b>
        </div>
        <p>
          The model assumes vertical motion. We fit curves to the ascent and recovery and approximate changing
          gravity during coast. Event times, the exterior and the landscape are estimates.
        </p>
        <p>
          The CSV contains reconstructed samples. Positive speed and acceleration point upward. AGL means
          above launch ground.
        </p>
        <a href={source} target="_blank" rel="noreferrer">
          Blue Origin mission report ↗
        </a>
      </dialog>
    </>
  );
}

export function FlightStudy(props: Props) {
  const { study: s, settings } = props;
  const mode = s.mode.value;
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  useEffect(() => studySound(s, settings), [s, settings]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector('.ns-study dialog[open]') || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        s.home();
        return;
      }
      if (e.target instanceof HTMLElement && e.target.closest('input,button,a,select')) return;
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (s.mode.peek() === 'flight') s.toggle();
        else s.start();
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') s.orbit(e.key === 'ArrowLeft' ? -0.17 : 0.17, 0);
      if (e.key === '+' || e.key === '-') s.zoom(e.key === '+' ? 0.9 : 1.1);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [s]);
  return (
    <main class={'ns-study ns-' + mode} aria-label={mode === 'home' ? 'Main menu' : 'New Shepard'}>
      <div
        class="ns-orbit"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          s.orbit((e.clientX - d.x) * 0.008, (e.clientY - d.y) * 0.006);
          d.x = e.clientX;
          d.y = e.clientY;
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onWheel={(e) => {
          if (mode !== 'home') s.zoom(Math.exp(Math.sign(e.deltaY) * 0.09));
        }}
      />
      {mode === 'home' ? (
        <Home {...props} />
      ) : (
        <>
          <header>
            <button class="ns-button" onClick={s.home}>
              Main menu
            </button>
            <Evidence study={s} />
          </header>
          {mode === 'inspect' ? <Inspect study={s} /> : <Transport study={s} />}
          <div class="ns-zoom">
            <button aria-label="Zoom in" onClick={() => s.zoom(0.84)}>
              +
            </button>
            <button aria-label="Zoom out" onClick={() => s.zoom(1.19)}>
              −
            </button>
            <button aria-label="Reset camera" onClick={s.resetCamera}>
              ↺
            </button>
          </div>
        </>
      )}
    </main>
  );
}

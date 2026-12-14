/** Loaded only when the player enters Highland Drive. */
import { render } from 'preact';
import { signal } from '@preact/signals';
import type { PerspectiveCamera, Scene } from 'three/webgpu';
import type { SandboxWorld } from '@/sim/world';
import { createHighlandView } from '@/render/environment/highland-view';
import { circuit, HighlandRun } from './highland';
import type { EffectsLevel } from '@/config/graphics';
import type { UiStore } from './stores';
import { driveSound } from './drive-sound';
import './drive.css';

const recordKey = 'highland:wind-pass:1';
const mapLine = circuit.samples.map((p) => p.x + ',' + p.z).join(' ');
const clock = (s: number) => {
  const cs = Math.round(s * 100);
  return Math.floor(cs / 6000) + ':' + ((cs % 6000) / 100).toFixed(2).padStart(5, '0');
};
const keys: Record<string, string> = {
  ArrowUp: 'go',
  KeyW: 'go',
  ArrowDown: 'back',
  KeyS: 'back',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'brake',
};
function record() {
  try {
    const v = Number(localStorage.getItem(recordKey));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}
export async function createDrive(
  scene: Scene,
  course: SandboxWorld,
  ui: UiStore,
  layer: HTMLElement,
  volume: number,
  level: EffectsLevel,
) {
  if (course.source !== 'authored' || !course.targets?.length) throw Error('Island unavailable');
  const world = { ...course, roadClearance: (x: number, z: number) => circuit.onRoad(x, z, 16) };
  const view = await createHighlandView(scene, world, level);
  const run = new HighlandRun(world);
  const sound = driveSound(volume);
  let best = record(),
    saved = true,
    newBest = false;
  const el = document.createElement('div');
  const held = new Map<string, string>();
  const active = (name: string) => {
    for (const v of held.values()) if (v === name) return true;
    return false;
  };
  const tick = signal(0);
  let nextTick = 0;
  function refresh() {
    tick.value = tick.peek() + 1;
  }
  function pause() {
    if (run.finished) return;
    held.clear();
    sound.mute();
    run.paused = !run.paused;
    refresh();
  }
  function restart() {
    held.clear();
    sound.mute();
    run.restart();
    nextTick = 0;
    newBest = false;
    refresh();
  }
  function recover() {
    held.clear();
    run.recover();
    refresh();
  }
  function blur() {
    held.clear();
    sound.mute();
    if (!run.paused && run.time && !run.finished) pause();
  }
  function visibility() {
    if (document.hidden) blur();
  }
  function down(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!e.repeat && e.code === 'Escape') pause();
    if (!e.repeat && e.code === 'KeyR') recover();
    const control = keys[e.code];
    if (!control || run.paused || run.finished) return;
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))
      return;
    if (!e.repeat) sound.start();
    e.preventDefault();
    held.set(e.code, control);
  }
  function up(e: KeyboardEvent) {
    held.delete(e.code);
  }
  function pad(name: string, label: string, icon: string) {
    return (
      <button
        type="button"
        aria-label={label}
        onPointerDown={(e) => {
          e.preventDefault();
          sound.start();
          e.currentTarget.setPointerCapture(e.pointerId);
          held.set('p' + e.pointerId, name);
        }}
        onLostPointerCapture={(e) => held.delete('p' + e.pointerId)}
      >
        {icon}
      </button>
    );
  }
  function HUD() {
    void tick.value;
    const g = run.next,
      angle = Math.atan2(g.x - run.x, run.z - g.z) - run.heading;
    return (
      <section class="drive" aria-label="Highland Drive">
        <div class="drive-title">
          <small>
            HIGHLAND <em>DRIVE</em>
          </small>
          <strong>{clock(run.time)}</strong>
          <span>
            {best ? 'BEST  ' + clock(best) : 'WIND PASS  /  ' + (circuit.length / 1000).toFixed(1) + ' KM'}
          </span>
        </div>
        {!run.finished && (
          <div class="drive-nav">
            <b style={{ transform: 'rotate(' + angle + 'rad)' }}>↑</b>
            <div>
              <small>
                {run.passed === 11 ? 'FINISH' : 'GATE ' + String(run.passed + 1).padStart(2, '0') + ' / 12'}
              </small>
              <strong>{Math.round(Math.hypot(g.x - run.x, g.z - run.z))} m</strong>
            </div>
          </div>
        )}
        <div class="drive-menu">
          <button onClick={pause} aria-label="Pause drive">
            Ⅱ
          </button>
        </div>
        <svg class="drive-map" viewBox="500 49560 1180 1480" aria-label="Route map">
          <polygon points={mapLine} fill="none" stroke="#07121a" stroke-width="55" />
          <polygon points={mapLine} fill="none" stroke="#cbd8da" stroke-width="22" />
          {circuit.gates.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.z}
              r={i === run.passed ? 61 : 26}
              fill={i === run.passed ? '#ffb100' : i < run.passed ? '#7dffb4' : 'white'}
            />
          ))}
          <path
            d="M0 -78 L53 58 L0 35 L-53 58Z"
            fill="#55eaff"
            stroke="#031525"
            stroke-width="13"
            transform={'translate(' + run.x + ' ' + run.z + ') rotate(' + (run.heading * 180) / Math.PI + ')'}
          />
        </svg>
        <div class="drive-speed">
          <strong>{Math.round(Math.abs(run.speed) * 3.6)}</strong>
          <span>
            KM/H
            <br />
            {run.speed < 0 ? 'REV' : run.road ? 'ROAD' : 'DIRT'}
          </span>
        </div>
        <div class="drive-hint">{run.notice || (!run.time ? 'Follow the gold gates' : '')}</div>
        <div class="drive-keys">WASD / Arrows · Drive　 Space · Brake　 R · Recover　 Esc · Pause</div>
        <div class="drive-pads">
          <div>
            {pad('left', 'Steer left', '◀')}
            {pad('right', 'Steer right', '▶')}
          </div>
          <div>
            {pad('back', 'Brake or reverse', '▼')}
            {pad('go', 'Accelerate', '▲')}
          </div>
        </div>
        {(run.paused || run.finished) && (
          <div class="drive-overlay">
            <div role="dialog" aria-label="Drive options">
              <small>WIND PASS　 /　{run.passed} OF 12</small>
              <h2>{run.finished ? (newBest ? 'New best!' : 'Lap complete') : 'Drive paused'}</h2>
              <p>
                {clock(run.time)}
                {!saved ? ' · Session only' : best ? ' · Best ' + clock(best) : ''}
              </p>
              {!run.finished && <button onClick={pause}>Resume</button>}
              {!run.finished && (
                <button
                  onClick={() => {
                    pause();
                    recover();
                  }}
                >
                  Recover at gate (+3 s)
                </button>
              )}
              <button onClick={restart}>Restart lap</button>
              <button
                onClick={() => {
                  ui.toMenu();
                  ui.play();
                }}
              >
                Switch to flight
              </button>
              <button onClick={ui.toMenu}>Main menu</button>
            </div>
          </div>
        )}
      </section>
    );
  }
  return {
    world,
    mount() {
      layer.append(el);
      render(<HUD />, el);
      window.addEventListener('keydown', down);
      window.addEventListener('keyup', up);
      window.addEventListener('blur', blur);
      document.addEventListener('visibilitychange', visibility);
    },
    step(dt: number) {
      if (document.hidden || run.paused || run.finished) return;
      const passed = run.passed;
      run.step(
        dt,
        Number(active('go')) - Number(active('back')),
        Number(active('right')) - Number(active('left')),
        active('brake'),
      );
      if (run.time) sound.update(run.speed, active('go'), run.passed !== passed);
      if (run.finished) {
        sound.mute();
        held.clear();
        if (!best || run.time < best) {
          best = run.time;
          newBest = true;
          try {
            localStorage.setItem(recordKey, String(best));
          } catch {
            saved = false;
          }
        }
        refresh();
      } else if (run.time >= nextTick) {
        nextTick = run.time + 0.065;
        refresh();
      }
    },
    get moving() {
      return !run.paused && !run.finished;
    },
    draw(camera: PerspectiveCamera, dt: number, rain: number) {
      return view.draw(run, camera, dt, active('brake') || active('back'), rain);
    },
    dispose() {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
      sound.dispose();
      render(null, el);
      el.remove();
      view.dispose();
    },
  };
}

/** Career lifecycle and gate controls. Spec: arc-run.md §2. */
import { batch, computed, effect, signal, type Signal } from '@preact/signals';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { computeLauncherPose, toUiCrashCause } from './session';
import { GAME_CONFIG } from '@/config/game';
import { ARC } from '@/config/arc-run';
import { PRICES, TRACKS, type Career } from '@/config/career';
import type { ControlState } from '@/core';
import { ArcRun } from '@/sim/arc-run';
import type { WorldQuery } from '@/sim/world/types';
import type { CareerView } from '@/ui/app-shell/types';
import { SkyRings } from './sky-rings';
import { createCareerStore } from './career';
import { createFlightHistory } from './flight-history';
import { createFlightPresentation } from './flight-presentation';
import type { CourseTarget, TargetMarker } from '@/config/target-course';
import type { HudStore, UiStore } from './stores';

const SHOP_ABOVE = [0, 0.46] as const;
const SHOP_BESIDE = [0.22, 0] as const;

type Course = WorldQuery & {
  launchPad: { x: number; z: number; heightM: number };
  targets?: readonly CourseTarget[];
};

export function createArcSession(
  world: Course,
  ui: UiStore,
  publishHud?: HudStore['publish'],
  presentation = createFlightPresentation(),
) {
  const wallet = createCareerStore();
  const rings = new SkyRings(world.launchPad, world.groundHeightAt);
  const history = createFlightHistory(wallet.career.peek().best);
  const targets = world.targets ?? [];
  const hit = signal<CourseTarget | null>(null);
  const marker = signal<TargetMarker | null>(null);
  const selected = signal(0);
  const followRings = signal(false);
  const ringTarget = computed<CourseTarget | undefined>(() => {
    const index = rings.cursor.value;
    const g = rings.gates[index];
    if (!g) return undefined;
    const multiplier = Math.min(rings.score.value.combo + 1, 3);
    const north = world.launchPad.z - g.z,
      east = g.x - world.launchPad.x;
    return {
      id: index + 1,
      name: 'Sky ring',
      model: 'Ring',
      x: g.x,
      y: g.y,
      z: g.z,
      north,
      east,
      range: Math.hypot(north, east),
      reward: g.reward * multiplier,
      size: [g.radius * 2, 0, 1],
    };
  });
  function closeAttempt() {
    wallet.finish();
    history.close();
    marker.value = null;
  }
  const angle = signal<number>(ARC.startAngle);
  const start = computeLauncherPose(world.launchPad, LAUNCHER_CONFIG);
  const practiceLevels = signal<Career['levels'] | null>(null);
  const testUpgrades = computed(() => practiceLevels.value !== null);
  const unlimitedFuel = signal(false);
  const practice = computed(() => testUpgrades.value || unlimitedFuel.value);
  const runPractice = signal(false);
  const practiceClears = signal<readonly number[]>([]);
  // The results screen can change the next run's options while the old scene is still visible.
  const cleared = (testing: boolean) => (testing ? practiceClears.value : wallet.completedIds.value);
  const completedIds = computed(() =>
    cleared(ui.screen.value === 'garage' ? practice.value : runPractice.value),
  );
  const remaining = computed(() => {
    const ids = cleared(practice.value);
    return targets.filter((t) => !ids.includes(t.id));
  });
  const practiceDistance = signal(0);
  const career = computed(() => {
    const owned = wallet.career.value;
    const levels = practiceLevels.value;
    return levels ? { ...owned, levels } : owned;
  });
  const fresh = () =>
    new ArcRun(
      { ...world, targets: remaining.peek() },
      world.launchPad,
      career.peek().levels,
      angle.peek(),
      start,
      unlimitedFuel.peek(),
    );
  let run = fresh();
  const previous = run.position.clone();
  let queued = false;
  let runId = 0;
  let impactTime: number | null = null;
  const inGarage = () => ui.screen.value === 'garage' || ui.screen.value === 'crashed';
  function setOption<T>(option: Signal<T>, next: T) {
    if (!ui.distanceMode.value || !inGarage()) return false;
    if (option.peek() === next) return true;
    const wasPractice = practice.peek();
    batch(() => {
      option.value = next;
      if (wasPractice !== practice.peek()) {
        if (practice.peek()) practiceClears.value = [];
        selected.value = 0;
        marker.value = null;
      }
    });
    if (ui.screen.value === 'garage') run = fresh();
    return true;
  }
  function changeProgress(action: () => boolean) {
    if (!ui.distanceMode.value || ui.screen.value !== 'garage' || practice.peek()) return false;
    return batch(() => {
      if (!action()) return false;
      selected.value = 0;
      marker.value = null;
      hit.value = null;
      rings.reset();
      run = fresh();
      return true;
    });
  }
  const view: CareerView = {
    ...wallet,
    rings: rings.score,
    ringTarget,
    followRings,
    trackRings() {
      followRings.value = true;
      marker.value = null;
    },
    ...history.view,
    replayAvailable: presentation.replayAvailable,
    startReplay: presentation.startReplay,
    get targets() {
      return remaining.value;
    },
    selected,
    marker,
    hit,
    selectTarget(index) {
      if (!remaining.peek()[index]) return;
      followRings.value = false;
      selected.value = index;
      marker.value = null;
    },
    targetBonus: computed(() => (runPractice.value ? 0 : wallet.targetBonus.value)),
    dailyBonus: computed(() => (runPractice.value ? 0 : wallet.dailyBonus.value)),
    career,
    testUpgrades,
    unlimitedFuel,
    practice,
    runPractice,
    setTestUpgrades(enabled) {
      const levels = enabled ? (practiceLevels.peek() ?? { ...wallet.career.peek().levels }) : null;
      return setOption(practiceLevels, levels);
    },
    setPracticeLevel(track, level) {
      const levels = practiceLevels.peek();
      if (!levels || !TRACKS.includes(track)) return false;
      if (!Number.isInteger(level) || level < 0 || level > PRICES[track].length) return false;
      return setOption(practiceLevels, levels[track] === level ? levels : { ...levels, [track]: level });
    },
    setUnlimitedFuel: (enabled) => setOption(unlimitedFuel, enabled),
    distance: computed(() => (runPractice.value ? practiceDistance.value : wallet.distance.value)),
    earned: computed(() => (runPractice.value ? 0 : wallet.earned.value)),
    resetProgress: () => changeProgress(wallet.resetProgress),
    undoReset: () => changeProgress(wallet.undoReset),
    active: ui.distanceMode,
    openGarage: ui.openGarage,
    angle,
    launch() {
      if (ui.distanceMode.value && ui.screen.value === 'flight' && run.phase === 'prelaunch') queued = true;
    },
    setAngle(value) {
      if (!ui.distanceMode.value || ui.screen.value !== 'flight') return;
      run.aim(value);
      angle.value = run.angle;
    },
    buy(track) {
      if (!ui.distanceMode.value || !inGarage() || practice.peek() || !wallet.buy(track)) return false;
      if (ui.screen.value === 'garage') run = fresh();
      return true;
    },
  };

  const stop = effect(() => {
    const id = ui.runId.value;
    if (!ui.distanceMode.value) {
      runId = id;
      impactTime = null;
      closeAttempt();
      if (practice.peek()) selected.value = 0;
      practiceLevels.value = null;
      unlimitedFuel.value = false;
      runPractice.value = false;
      queued = false;
      return;
    }
    if (id !== runId) {
      runId = id;
      impactTime = null;
      closeAttempt();
      hit.value = null;
      rings.reset();
      // Practice never opens the wallet, even briefly. This also preserves reset undo.
      runPractice.value = practice.peek();
      if (runPractice.peek()) practiceDistance.value = 0;
      else wallet.begin();
      run = fresh();
      publishHud?.(run.hud());
      history.begin(wallet.career.peek().best, runPractice.peek());
      queued = false;
    }
    if (ui.screen.value === 'garage') {
      closeAttempt();
      wallet.refreshDaily();
      run = fresh();
      queued = false;
    }
  });
  const leave = () => {
    if (!ui.distanceMode.value) return;
    closeAttempt();
    if (ui.screen.value === 'flight') ui.pause();
    // A page restored from the browser's back/forward cache must not resume a closed wallet.
    if (!inGarage()) ui.toMenu();
  };
  window.addEventListener('pagehide', leave);
  return {
    view,
    rings,
    start,
    marker,
    completedIds,
    get ghost() {
      return history.ghost;
    },
    shopOffset(portrait: boolean) {
      if (!ui.distanceMode.value || ui.screen.value !== 'garage') return null;
      return portrait ? SHOP_ABOVE : SHOP_BESIDE;
    },
    /** Advance the effect and its results clock together, starting at the first visible frame. */
    presentationDelta(frameS: number, visible: boolean) {
      if (!visible || !ui.distanceMode.value) return 0;
      if (ui.screen.value === 'garage') return frameS;
      if (ui.screen.value !== 'flight') return 0;
      if (run.phase !== 'crashed') return frameS;
      if (impactTime === null) {
        impactTime = 0;
        return 0;
      }
      const impact = GAME_CONFIG.distanceImpact;
      const dt = Math.min(frameS, impact.maxFrameS);
      impactTime += dt;
      if (impactTime >= impact.durationS - 1e-9) {
        ui.crash(
          run.cause === 'shockwave'
            ? 'shockwave'
            : run.damaged
              ? 'structure'
              : toUiCrashCause(run.cause, run.fuelFraction === 0),
        );
      }
      return dt * impact.playbackRate;
    },
    get run() {
      return run;
    },
    // Once results open, only the settled completion list should affect the scenery.
    get impactHit() {
      return ui.screen.peek() === 'crashed' ? null : run.hit;
    },
    step(controls: ControlState, dt: number) {
      if (!ui.distanceMode.value || ui.screen.value !== 'flight' || run.phase === 'crashed') return;
      previous.copy(run.position);
      const event = run.step(queued ? { ...controls, launch: true } : controls, dt);
      queued = false;
      rings.advance(previous, run.position);
      if (runPractice.peek()) {
        practiceDistance.value = Math.max(practiceDistance.peek(), Math.floor(run.distance));
      } else {
        wallet.advance(run.distance);
      }
      if (event === 'finished') {
        const target = run.hit;
        batch(() => {
          hit.value = target;
          if (!runPractice.peek())
            wallet.finish({ targetId: target?.id, ringBonus: rings.score.peek().bonus });
          else if (target) practiceClears.value = [...practiceClears.peek(), target.id];
          if (target) {
            selected.value = Math.max(
              0,
              remaining.peek().findIndex((t) => t.id > target.id),
            );
            marker.value = null;
          }
        });
      }
      // Persist the wallet before the optional replay if browser storage is almost full.
      history.record(run);
      return event;
    },
    dispose() {
      window.removeEventListener('pagehide', leave);
      stop();
      closeAttempt();
    },
  };
}

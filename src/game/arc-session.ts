/** Career lifecycle and gate controls. Spec: arc-run.md §2. */
import { computed, effect, signal, type Signal } from '@preact/signals';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { computeLauncherPose, toUiCrashCause } from './session';
import { GAME_CONFIG } from '@/config/game';
import { ARC } from '@/config/arc-run';
import { PRACTICE_LEVELS } from '@/config/career';
import type { ControlState } from '@/core';
import { ArcRun } from '@/sim/arc-run';
import type { WorldQuery } from '@/sim/world/types';
import type { CareerView } from '@/ui/app-shell/types';
import { createCareerStore } from './career';
import type { UiStore } from './stores';

const SHOP_ABOVE = [0, 0.46] as const;
const SHOP_BESIDE = [0.22, 0] as const;

type Course = WorldQuery & { launchPad: { x: number; z: number; heightM: number } };

export function createArcSession(world: Course, ui: UiStore) {
  const wallet = createCareerStore();
  const angle = signal<number>(ARC.startAngle);
  const start = computeLauncherPose(world.launchPad, LAUNCHER_CONFIG);
  const maxUpgrades = signal(false);
  const unlimitedFuel = signal(false);
  const practice = computed(() => maxUpgrades.value || unlimitedFuel.value);
  const runPractice = signal(false);
  const practiceDistance = signal(0);
  const career = computed(() => {
    const owned = wallet.career.value;
    return maxUpgrades.value ? { ...owned, levels: PRACTICE_LEVELS } : owned;
  });
  const fresh = () =>
    new ArcRun(world, world.launchPad, career.peek().levels, angle.peek(), start, unlimitedFuel.peek());
  let run = fresh();
  let queued = false;
  let runId = 0;
  let impactTime: number | null = null;
  const inGarage = () => ui.screen.value === 'garage' || ui.screen.value === 'crashed';
  function setOption(option: Signal<boolean>, enabled: boolean) {
    if (!ui.distanceMode.value || !inGarage()) return false;
    option.value = enabled;
    if (ui.screen.value === 'garage') run = fresh();
    return true;
  }
  function changeProgress(action: () => boolean) {
    if (!ui.distanceMode.value || ui.screen.value !== 'garage' || practice.peek() || !action()) return false;
    run = fresh();
    return true;
  }
  const view: CareerView = {
    ...wallet,
    career,
    maxUpgrades,
    unlimitedFuel,
    practice,
    runPractice,
    setMaxUpgrades: (enabled) => setOption(maxUpgrades, enabled),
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
      wallet.finish();
      maxUpgrades.value = false;
      unlimitedFuel.value = false;
      runPractice.value = false;
      queued = false;
      return;
    }
    if (id !== runId) {
      runId = id;
      impactTime = null;
      wallet.finish();
      // Practice never opens the wallet, even briefly. This also preserves reset undo.
      runPractice.value = practice.peek();
      if (runPractice.peek()) practiceDistance.value = 0;
      else wallet.begin();
      run = fresh();
      queued = false;
    }
    if (ui.screen.value === 'garage') {
      wallet.finish();
      run = fresh();
      queued = false;
    }
  });
  const leave = () => {
    if (!ui.distanceMode.value) return;
    wallet.finish();
    if (ui.screen.value === 'flight') ui.pause();
    // A page restored from the browser's back/forward cache must not resume a closed wallet.
    if (!inGarage()) ui.toMenu();
  };
  window.addEventListener('pagehide', leave);
  return {
    view,
    start,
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
    step(controls: ControlState, dt: number) {
      if (!ui.distanceMode.value || ui.screen.value !== 'flight' || run.phase === 'crashed') return;
      const event = run.step(queued ? { ...controls, launch: true } : controls, dt);
      queued = false;
      if (runPractice.peek()) {
        practiceDistance.value = Math.max(practiceDistance.peek(), Math.floor(run.distance));
      } else {
        wallet.advance(run.distance);
        if (event === 'finished') wallet.finish();
      }
      return event;
    },
    dispose() {
      window.removeEventListener('pagehide', leave);
      stop();
      wallet.finish();
    },
  };
}

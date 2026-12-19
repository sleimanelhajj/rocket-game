/** Career lifecycle and gate controls. Spec: arc-run.md §2. */
import { batch, computed, effect, signal, type Signal } from '@preact/signals';
import { citySites, type CitySite } from '@/config/city-sites';
import { assessMission, protectSite } from '@/config/campaign-regions';
import { canEquip, finaleReady, outerZone, VICTORY_HOLD_S, COURSE_RANGE } from '@/config/finale';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { computeLauncherPose, toUiCrashCause } from './session';
import { GAME_CONFIG } from '@/config/game';
import { ARC } from '@/config/arc-run';
import { PRICES, TRACKS, VEHICLES, type Career } from '@/config/career';
import type { ControlState } from '@/core';
import {
  damageAfter,
  damagedTarget,
  NO_DAMAGE,
  NO_STRIKES,
  recordStrike,
  type DamageMap,
} from '@/sim/world/building-damage';
import { impactStyle } from '@/config/effects';
import { ArcRun } from '@/sim/arc-run';
import type { WorldQuery } from '@/sim/world/types';
import { craterGround } from '@/sim/world/craters';
import type { CareerView } from '@/ui/app-shell/types';
import { loaner, type PlayMode } from '@/config/scenarios';
import { createScenarios } from './scenarios';
import { createDefence } from './defence';
import { clearedCourseIds, targetUnlocked } from '@/config/target-course';
import type { Track } from '@/config/career';
import { createCareerStore } from './career';
import { createFlightHistory } from './flight-history';
import { createFlightPresentation } from './flight-presentation';
import type { CourseTarget, TargetMarker } from '@/config/target-course';
import type { HudStore, UiStore } from './stores';

const SHOP_ABOVE = [0, 0.3] as const;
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
  rewarded?: () => Promise<boolean>,
) {
  const wallet = createCareerStore();
  const defence = createDefence(world);
  const trackingIncoming = signal(false);
  const preview = signal<{ track: Track | 'vehicle' | null }>({ track: null });
  let adPending = false;
  const history = createFlightHistory();
  const targets = world.targets ?? [];
  const base = targets.find((t) => t.id === 30 && t.model === 'Headquarters');
  const zone = base && outerZone(base, world.groundHeightAt);
  const nuclear = signal(!!wallet.career.peek().nuclearOwned);
  const outcome = signal<string | null>(null);
  const mode = signal<PlayMode>(null);
  const sandboxUnlocked = computed(() => wallet.completedIds.value.includes(30));
  const scenarios = createScenarios();
  const { scenario, scenarioScoreM } = scenarios;
  function refreshDaily() {
    wallet.refreshDaily();
    if (mode.peek() !== 'daily' || ui.screen.peek() === 'garage') {
      const previousDay = scenario.peek().day;
      scenarios.refresh();
      if (mode.peek() === 'daily' && previousDay !== scenario.peek().day) {
        clearPractice();
        equipment.value = loaner(scenario.peek().vehicle, true);
      }
    }
  }
  const canCompare = signal(false);
  const landmarkMarker = signal<TargetMarker | null>(null);
  function clearResultView() {
    canCompare.value = false;
    outcome.value = null;
    landmarkMarker.value = null;
  }
  const interception = signal(false);
  const previewMission = signal<number | null>(null);
  const incomingMarker = signal<TargetMarker | null>(null);
  const blocked = signal(false);
  const hit = signal<CourseTarget | null>(null);
  const marker = signal<TargetMarker | null>(null);
  const selected = signal(0);
  const cities = citySites(world);
  const cityPreview = signal<CitySite | null>(null);
  function closeAttempt() {
    wallet.finish();
    history.close();
    marker.value = null;
  }
  const angle = signal<number>(ARC.startAngle);
  const start = computeLauncherPose(world.launchPad, LAUNCHER_CONFIG);
  const equipment = signal<Pick<Career, 'vehicle' | 'levels'> | null>(null);
  const testUpgrades = computed(() => equipment.value !== null);
  const unlimitedFuel = signal(false);
  const practice = computed(() => testUpgrades.value || unlimitedFuel.value);
  const runPractice = signal(false);
  const practiceDamage = signal<DamageMap>(NO_DAMAGE);
  const practiceTrees = signal(NO_STRIKES);
  const treeStrikes = computed(() =>
    (ui.screen.value === 'garage' ? practice.value : runPractice.value)
      ? practiceTrees.value
      : wallet.treeStrikes.value,
  );
  const damage = computed(() =>
    (ui.screen.value === 'garage' ? practice.value : runPractice.value)
      ? practiceDamage.value
      : wallet.damage.value,
  );
  const practiceClears = signal<readonly number[]>([]);
  // The results screen can change the next run's options while the old scene is still visible.
  const credited = computed(() => clearedCourseIds(wallet.completedIds.value));
  const cleared = (testing: boolean) => (testing ? practiceClears.value : credited.value);
  const completedIds = computed(() =>
    cleared(ui.screen.value === 'garage' ? practice.value : runPractice.value),
  );
  const remaining = computed(() => {
    if (mode.value) return [];
    const ids = cleared(practice.value);
    const open = targets.filter((t) => !ids.includes(t.id));
    const previewId = previewMission.value;
    const visible =
      previewId !== null
        ? targets.filter((t) => t.id === previewId)
        : practice.value
          ? open
          : open.slice(0, 1);
    const scars = practice.value ? practiceDamage.value : wallet.damage.value;
    return visible.map((goal) =>
      goal === base && zone ? zone : scars.size ? damagedTarget(goal, scars) : goal,
    );
  });
  const landmark = computed(() => {
    const goal = remaining.value[selected.value];
    return goal
      ? protectSite(goal, cities, practice.value ? practiceDamage.value : wallet.damage.value)
      : undefined;
  });
  const practiceDistance = signal(0);
  const career = computed(() => {
    const owned = wallet.career.value;
    return equipment.value ? { ...owned, ...equipment.value } : owned;
  });
  const contacts: CourseTarget[] = [];
  const fresh = () => {
    contacts.length = 0;
    const c = career.peek();
    const open = remaining.peek();
    const finale =
      !mode.peek() && base && zone && !completedIds.peek().includes(base.id)
        ? {
            base,
            zone,
            active: open.includes(zone),
            armed: finaleReady(c) && nuclear.peek() && (practice.peek() || !!c.nuclearOwned),
          }
        : undefined;
    if (mode.peek() === 'sandbox')
      contacts.push(...targets.filter((t) => !completedIds.peek().includes(t.id)));
    for (const goal of open)
      if (goal !== zone && (practice.peek() || targetUnlocked(c, goal))) contacts.push(goal);
    const wrecks = targets.filter((t) => t.model === 'Safehouse' && completedIds.peek().includes(t.id));
    return new ArcRun(
      {
        ...world,
        groundHeightAt: craterGround(world, treeStrikes.peek()),
        nuclear: nuclear.peek() && canEquip(c) && (practice.peek() || !!c.nuclearOwned),
        rangeLimit: COURSE_RANGE,
        finale,
        targets: contacts,
        wrecks,
        damage: damage.peek(),
      },
      world.launchPad,
      career.peek().levels,
      angle.peek(),
      start,
      unlimitedFuel.peek(),
      c.vehicle,
    );
  };
  let run = fresh();
  const flightTarget = () => (!practice.peek() && remaining.peek().length ? defence.target : undefined);
  function advanceDefence(dt: number, workshop: boolean) {
    if (practice.peek() || !remaining.peek().length || adPending || presentation.replaying.peek())
      return false;
    const breached = defence.tick(dt, career.peek().vehicle, workshop);
    if (!defence.target && trackingIncoming.peek()) {
      trackingIncoming.value = false;
      marker.value = null;
    }
    return breached;
  }
  let queued = false;
  let runId = 0;
  let impactTime: number | null = null;
  const inGarage = () => ui.screen.value === 'garage' || ui.screen.value === 'crashed';
  function setOption<T>(option: Signal<T>, next: T) {
    if (!inGarage() || mode.peek() === 'daily' || previewMission.peek() !== null) return false;
    if (option.peek() === next) return true;
    const wasPractice = practice.peek();
    batch(() => {
      option.value = next;
      if (wasPractice !== practice.peek() || !canEquip(career.peek()))
        nuclear.value = !practice.peek() && !!wallet.career.peek().nuclearOwned;
      if (wasPractice !== practice.peek()) {
        if (practice.peek()) {
          practiceDamage.value = NO_DAMAGE;
          practiceTrees.value = NO_STRIKES;
          practiceClears.value = [];
        }
        selected.value = 0;
        marker.value = null;
      }
    });
    if (ui.screen.value === 'garage') run = fresh();
    return true;
  }
  function changeProgress(action: () => boolean) {
    if (!inGarage() || practice.peek() || adPending || presentation.replaying.peek()) return false;
    return batch(() => {
      if (!action()) return false;
      clearResultView();
      nuclear.value = !!wallet.career.peek().nuclearOwned;
      blocked.value = false;
      if (ui.screen.peek() === 'crashed') {
        presentation.reset();
        ui.openGarage();
      }
      preview.value = { track: null };
      angle.value = ARC.startAngle;
      selected.value = 0;
      marker.value = null;
      hit.value = null;
      defence.reset();
      trackingIncoming.value = false;
      run = fresh();
      return true;
    });
  }
  function clearPractice() {
    practiceClears.value = [];
    practiceDamage.value = NO_DAMAGE;
    practiceTrees.value = NO_STRIKES;
    practiceDistance.value = 0;
    scenarioScoreM.value = 0;
  }
  function switchMode(next: PlayMode, mission: number | null = null) {
    if (!inGarage() || adPending || presentation.replaying.peek()) return false;
    return batch(() => {
      if (ui.screen.peek() === 'crashed') ui.openGarage();
      clearResultView();
      clearPractice();
      scenarios.refresh();
      const vehicle =
        mode.peek() === 'sandbox' && next === 'sandbox' ? career.peek().vehicle : VEHICLES.length - 1;
      mode.value = next;
      previewMission.value = mission;
      const testing = next !== null || mission !== null;
      equipment.value =
        next === 'daily' ? loaner(scenario.peek().vehicle, true) : testing ? loaner(vehicle) : null;
      unlimitedFuel.value = false;
      runPractice.value = testing;
      nuclear.value = testing ? mission === base?.id : !!wallet.career.peek().nuclearOwned;
      selected.value = 0;
      hit.value = null;
      blocked.value = false;
      marker.value = null;
      trackingIncoming.value = false;
      cityPreview.value = null;
      preview.value = { track: null };
      run = fresh();
      return true;
    });
  }
  const view: CareerView = {
    cityNames: cities.map((c) => c.name),
    previewCity(index) {
      cityPreview.value = index !== null && inGarage() ? (cities[index] ?? null) : null;
    },
    ...wallet,
    ...history.view,
    nuclear,
    previewMission,
    canCompare,
    outcome,
    landmarkMarker,
    protecting: computed(() => !!landmark.value),
    incomingMarker,
    interception,
    buyNuclear() {
      if (!inGarage() || practice.peek() || !wallet.buyNuclear()) return false;
      return view.setNuclear!(true);
    },
    mode,
    sandboxUnlocked,
    scenario,
    scenarioScoreM,
    refreshDaily,
    startSandbox: () => sandboxUnlocked.peek() && switchMode('sandbox'),
    startScenario: () => switchMode('daily'),
    exitMode: () => mode.peek() !== null && switchMode(null),
    skipTo: (id) => targets.some((t) => t.id === id) && switchMode(null, id),
    exitPreview: () => previewMission.peek() !== null && switchMode(null),
    intercepted: blocked,
    setNuclear(enabled) {
      if (mode.peek() === 'daily') return false;
      if (
        !inGarage() ||
        (enabled && (!canEquip(career.peek()) || (!practice.peek() && !wallet.career.peek().nuclearOwned)))
      )
        return false;
      nuclear.value = enabled;
      if (ui.screen.peek() === 'garage') run = fresh();
      return true;
    },
    previewUpgrade(track) {
      preview.value = { track };
    },
    trackingIncoming,
    incoming: computed(() => (practice.value || !remaining.value.length ? null : defence.incoming.value)),
    trackIncoming() {
      if (flightTarget()) {
        trackingIncoming.value = true;
        marker.value = null;
      }
    },
    buyVehicle() {
      if (!inGarage() || practice.peek() || !wallet.buyVehicle()) return false;
      if (ui.screen.peek() === 'garage') run = fresh();
      return true;
    },
    requestReward: rewarded
      ? async (kind, track) => {
          if (
            adPending ||
            !wallet.rewardAvailable.peek() ||
            practice.peek() ||
            runPractice.peek() ||
            ui.screen.peek() !== 'crashed'
          )
            return false;
          const id = ui.runId.peek();
          adPending = true;
          try {
            if (
              !(await rewarded()) ||
              id !== ui.runId.peek() ||
              ui.screen.peek() !== 'crashed' ||
              practice.peek()
            )
              return false;
            return wallet.grantReward(kind, track);
          } finally {
            adPending = false;
          }
        }
      : undefined,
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
      trackingIncoming.value = false;
      selected.value = index;
      landmarkMarker.value = null;
      marker.value = null;
    },
    waveBonus: computed(() => (runPractice.value ? 0 : wallet.waveBonus.value)),
    rewardBonus: computed(() => (runPractice.value ? 0 : wallet.rewardBonus.value)),
    rewardAvailable: computed(() => !runPractice.value && wallet.rewardAvailable.value),
    targetBonus: computed(() => (runPractice.value ? 0 : wallet.targetBonus.value)),
    dailyBonus: computed(() => (runPractice.value ? 0 : wallet.dailyBonus.value)),
    career,
    testUpgrades,
    unlimitedFuel,
    practice,
    runPractice,
    setTestUpgrades(enabled) {
      if (mode.peek()) return false;
      const { vehicle, levels } = wallet.career.peek();
      return setOption(equipment, enabled ? (equipment.peek() ?? { vehicle, levels }) : null);
    },
    setPracticeVehicle(vehicle) {
      const current = equipment.peek();
      if (!current || !Number.isInteger(vehicle) || !VEHICLES[vehicle]) return false;
      return setOption(equipment, current.vehicle === vehicle ? current : { ...current, vehicle });
    },
    setPracticeLevel(track, level) {
      if (mode.peek()) return false;
      const current = equipment.peek();
      if (!current || !TRACKS.includes(track)) return false;
      if (!Number.isInteger(level) || level < 0 || level > PRICES[track].length) return false;
      const { levels, vehicle } = current;
      return setOption(
        equipment,
        levels[track] === level ? current : { vehicle, levels: { ...levels, [track]: level } },
      );
    },
    setUnlimitedFuel: (enabled) => setOption(unlimitedFuel, enabled),
    distance: computed(() => (runPractice.value ? practiceDistance.value : wallet.distance.value)),
    earned: computed(() => (runPractice.value ? 0 : wallet.earned.value)),
    resetProgress: () => changeProgress(wallet.resetProgress),
    undoReset: () => changeProgress(wallet.undoReset),
    openGarage: ui.openGarage,
    angle,
    launch() {
      if (ui.screen.value === 'flight' && run.phase === 'prelaunch') queued = true;
    },
    setAngle(value) {
      if (ui.screen.value !== 'flight') return;
      run.aim(value);
      angle.value = run.angle;
    },
    buy(track) {
      if (!inGarage() || practice.peek() || !wallet.buy(track)) return false;
      if (ui.screen.value === 'garage') run = fresh();
      return true;
    },
  };

  const stop = effect(() => {
    const id = ui.runId.value;
    if (!inGarage()) cityPreview.value = null;
    if (!ui.inSession.value) {
      runId = id;
      clearResultView();
      impactTime = null;
      closeAttempt();
      if (practice.peek()) selected.value = 0;
      practiceDamage.value = NO_DAMAGE;
      practiceTrees.value = NO_STRIKES;
      mode.value = null;
      equipment.value = null;
      previewMission.value = null;
      nuclear.value = !!wallet.career.peek().nuclearOwned;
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
      blocked.value = false;
      clearResultView();
      interception.value = false;
      incomingMarker.value = null;
      trackingIncoming.value = false;
      preview.value = { track: null };
      // Practice never opens the wallet, even briefly. This also preserves reset undo.
      runPractice.value = practice.peek();
      if (mode.peek() === 'daily') {
        scenarios.refresh();
        equipment.value = loaner(scenario.peek().vehicle, true);
        clearPractice();
      }
      if (runPractice.peek()) practiceDistance.value = 0;
      else wallet.begin();
      run = fresh();
      publishHud?.(run.hud());
      history.begin();
      queued = false;
    }
    if (ui.screen.value === 'garage') {
      closeAttempt();
      refreshDaily();
      run = fresh();
      queued = false;
    }
  });
  const showEnding = () => run.wonFinale && (!runPractice.peek() || previewMission.peek() === base?.id);
  const leave = () => {
    if (!ui.inSession.value) return;
    closeAttempt();
    if (ui.screen.value === 'flight') ui.pause();
    // A page restored from the browser's back/forward cache must not resume a closed wallet.
    if (!inGarage()) ui.toMenu();
  };
  window.addEventListener('pagehide', leave);
  return {
    view,
    cityPreview,
    landmark,
    landmarkMarker,
    preview,
    get showEnding() {
      return showEnding();
    },
    get volley() {
      return defence.volley;
    },
    incomingMarker,
    get attacker() {
      return flightTarget();
    },
    start,
    marker,
    completedIds,
    damage,
    treeStrikes,
    tickWorkshop(frameS: number) {
      if (inGarage() && !document.hidden) advanceDefence(frameS, true);
    },
    shopOffset(portrait: boolean) {
      if (!inGarage()) return null;
      return portrait ? SHOP_ABOVE : SHOP_BESIDE;
    },
    /** Advance the effect and its results clock together, starting at the first visible frame. */
    presentationDelta(frameS: number, visible: boolean) {
      if (!visible) return 0;
      if (inGarage()) return frameS;
      if (ui.screen.value !== 'flight') return 0;
      if (run.phase !== 'crashed') return frameS;
      if (impactTime === null) {
        impactTime = 0;
        return 0;
      }
      const impact = GAME_CONFIG.distanceImpact;
      const dt = Math.min(frameS, impact.maxFrameS);
      impactTime += dt;
      if (impactTime >= (showEnding() ? VICTORY_HOLD_S : impact.durationS) - 1e-9) {
        ui.crash(
          run.cause === 'shield'
            ? 'shield'
            : run.cause === 'platform'
              ? 'platform'
              : run.cause === 'shockwave'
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
      if (ui.screen.value !== 'flight' || run.phase === 'crashed') return;
      const breach = run.phase !== 'prelaunch' && advanceDefence(dt, false);
      const raider = flightTarget();
      if (contacts.at(-1)?.id && contacts.at(-1)!.id < 0) contacts.pop();
      if (raider) contacts.push(raider);

      const powered =
        !queued && controls.throttle === 1
          ? controls
          : { ...controls, throttle: 1, launch: queued || controls.launch };
      const event = breach ? run.breach() : run.step(powered, dt);
      if (run.phase !== 'prelaunch') interception.value = run.interceptProgress > 0 && !run.intercepted;
      if (event === 'launched' && !runPractice.peek() && remaining.peek().length) defence.begin();
      queued = false;

      if (runPractice.peek()) {
        if (mode.peek() === 'daily') scenarios.advance(run.distance, run.altitudeM);
        practiceDistance.value = Math.max(practiceDistance.peek(), Math.floor(run.distance));
      } else {
        wallet.advance(run.distance);
      }
      if (event === 'finished') {
        const target = run.hit;
        const style = impactStyle(run.levels, run.nuclear);
        const trees =
          run.cause === 'ground'
            ? recordStrike(treeStrikes.peek(), run.position, style.reach, style.power, run.terrainContact)
            : treeStrikes.peek();
        const after =
          run.cause === 'ground'
            ? damageAfter(world, damage.peek(), run.position, style.reach, style.power, target)
            : damage.peek();
        const prior = damage.peek();
        const selectedGoal = remaining.peek()[selected.peek()];
        const guard =
          target && target.id !== selectedGoal?.id ? protectSite(target, cities, prior) : landmark.peek();
        const failed = mode.peek()
          ? null
          : target
            ? assessMission(target.id, run.directHit, guard, after)
            : guard && after.get(guard.key)?.full
              ? 'protect'
              : null;
        const creditedTarget = failed ? null : target;
        batch(() => {
          outcome.value = failed ?? (run.damaged && !target ? 'structure' : run.cause);
          canCompare.value =
            run.cause === 'ground' &&
            !run.wonFinale &&
            (trees !== treeStrikes.peek() || after !== prior || !!target);
          blocked.value = run.intercepted;
          hit.value = mode.peek() ? null : creditedTarget;
          if (mode.peek() === 'daily') scenarios.finish(run.cause === 'ground');
          if (!runPractice.peek()) {
            const intercepted = target && target.id < 0;
            wallet.finish({
              damage: after,
              treeStrikes: trees,
              targetId: intercepted ? undefined : creditedTarget?.id,
              waveBonus: intercepted ? defence.hit() : 0,
            });
            if (!remaining.peek().length) defence.reset();
          } else {
            practiceDamage.value = after;
            practiceTrees.value = trees;
            if (creditedTarget && previewMission.peek() === null)
              practiceClears.value = [...practiceClears.peek(), creditedTarget.id];
          }
          if (target) {
            selected.value = 0;
            trackingIncoming.value = false;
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

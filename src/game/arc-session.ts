/** Career lifecycle and gate controls. Spec: arc-run.md §2. */
import { batch, computed, effect, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { citySites, type CitySite } from '@/config/city-sites';
import { isPortalBuild } from '@/config/distribution';
import { assessMission, protectSite } from '@/config/campaign-regions';
import { canEquip, finaleReady, outerZone, VICTORY_HOLD_S, COURSE_RANGE } from '@/config/finale';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { computeLauncherPose, toUiCrashCause } from './session';
import { GAME_CONFIG } from '@/config/game';
import { ARC } from '@/config/arc-run';
import { PRICES, TRACKS, VEHICLES, vehiclesFor, type Career } from '@/config/career';
import type { ControlState } from '@/core';
import {
  damageAfter,
  baseIntegrity,
  buildingKey,
  recordBaseHit,
  damagedTarget,
  NO_DAMAGE,
  NO_STRIKES,
  recordStrike,
  type DamageMap,
} from '@/sim/world/building-damage';
import { impactStyle } from '@/config/effects';
import { ArcRun } from '@/sim/arc-run';
import { createSkyRoute, createRingCrossings, type SkyRoute } from '@/sim/sky-rings';
import { isDefended, type DefencePhase } from '@/sim/base-defence';
import type { WorldQuery } from '@/sim/world/types';
import { craterGround } from '@/sim/world/craters';
import type { CareerView } from '@/ui/app-shell/types';
import { sandboxSite } from '@/sim/world/sandbox-site';
import { loadLayout, saveLayout } from '@/config/sandbox-layout';
import { loaner, type PlayMode } from '@/config/scenarios';
import { coursePieces } from '@/sim/world/target-course';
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
  rewardReady?: ReadonlySignal<boolean>,
  dronePreview = false,
) {
  const reviewTools = !isPortalBuild();
  const wallet = createCareerStore(reviewTools && dronePreview);
  const preview = signal<{ track: Track | 'vehicle' | null }>({ track: null });
  let adPending = false;
  const history = createFlightHistory();
  const targets = world.targets ?? [];
  const base = targets.find((t) => t.id === 30 && t.model === 'Headquarters');
  const zone = base && outerZone(base, world.groundHeightAt);
  const nuclear = signal(!!wallet.career.peek().nuclearOwned);
  const outcome = signal<string | null>(null);
  const mode = signal<PlayMode>(null);
  const layout = signal(loadLayout());
  const landmarkMarker = signal<TargetMarker | null>(null);
  function clearResultView() {
    outcome.value = null;
    landmarkMarker.value = null;
  }
  const interception = signal(false);
  const payloadReleased = signal(false);
  const payloadReady = signal(false);
  const canReleasePayload = computed(
    () => payloadReady.value && ui.screen.value === 'flight' && !presentation.replaying.value,
  );
  const defence = signal<DefencePhase>('idle');
  const previewMission = signal<number | null>(null);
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
  let islandAngle: number = ARC.startAngle;
  let droneAngle: number = ARC.startAngle;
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
  const waitingForSarmat = computed(() => {
    if (mode.value || practice.value || previewMission.value !== null) return false;
    const next = targets.find((t) => !credited.value.includes(t.id));
    return !!next && !targetUnlocked(wallet.career.value, next);
  });
  const remaining = computed(() => {
    if (mode.value || waitingForSarmat.value) return [];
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
  const playground = computed(() => {
    if (mode.value !== 'sandbox' || !layout.value.length) return world;
    const custom = sandboxSite(layout.value, world);
    return { ...world, cities: [...cities, ...custom.cities], targets: [...targets, ...custom.targets] };
  });
  let rings: SkyRoute | undefined;
  let replayRings: SkyRoute | undefined;
  let crossRings: ReturnType<typeof createRingCrossings> | undefined;
  const beforeStep = start.position.clone();
  const fresh = () => {
    defence.value = 'idle';
    payloadReleased.value = false;
    payloadReady.value = false;
    const contacts: CourseTarget[] = [];
    const c = career.peek();
    const open = remaining.peek();
    const objective = open[selected.peek()];
    const defendedSite = isDefended(objective?.id) ? objective : undefined;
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
      contacts.push(...(playground.peek().targets ?? []).filter((t) => !completedIds.peek().includes(t.id)));
    for (const goal of open)
      if (goal !== zone && (practice.peek() || targetUnlocked(c, goal))) contacts.push(goal);
    const wrecks = targets.filter((t) => t.model === 'Safehouse' && completedIds.peek().includes(t.id));
    const attempt = new ArcRun(
      {
        ...playground.peek(),
        groundHeightAt: craterGround(world, treeStrikes.peek()),
        nuclear: nuclear.peek() && canEquip(c) && (practice.peek() || !!c.nuclearOwned),
        rangeLimit: COURSE_RANGE,
        defendedSite,
        finale,
        targets: coursePieces(contacts),
        wrecks,
        damage: damage.peek(),
      },
      world.launchPad,
      career.peek().levels,
      angle.peek(),
      start,
      unlimitedFuel.peek(),
      c.vehicle,
      c.drone,
    );
    rings =
      objective && ui.screen.peek() === 'flight'
        ? createSkyRoute(attempt.position, objective, world, Math.min(c.vehicle, VEHICLES.length - 1))
        : undefined;
    crossRings = rings && !practice.peek() ? createRingCrossings(rings) : undefined;
    return attempt;
  };
  let run = fresh();
  let queued = false;
  // Reconnecting in the workshop must not begin an attempt and invalidate reset undo.
  let runId = ui.screen.peek() === 'garage' ? ui.runId.peek() : 0;
  let impactTime: number | null = null;
  const inGarage = () => ui.screen.value === 'garage' || ui.screen.value === 'crashed';
  function setOption<T>(option: Signal<T>, next: T) {
    if (!inGarage() || previewMission.peek() !== null) return false;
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
      droneAngle = ARC.startAngle;
      selected.value = 0;
      marker.value = null;
      hit.value = null;
      run = fresh();
      return true;
    });
  }
  function clearPractice() {
    practiceClears.value = [];
    practiceDamage.value = NO_DAMAGE;
    practiceTrees.value = NO_STRIKES;
    practiceDistance.value = 0;
  }
  function switchMode(next: PlayMode, mission: number | null = null) {
    if (!inGarage() || adPending || presentation.replaying.peek()) return false;
    return batch(() => {
      if (ui.screen.peek() === 'crashed') ui.openGarage();
      clearResultView();
      clearPractice();

      const vehicle =
        mode.peek() === 'sandbox' && next === 'sandbox'
          ? career.peek().vehicle
          : vehiclesFor(career.peek()).length - 1;
      mode.value = next;
      previewMission.value = mission;
      const testing = next !== null || mission !== null;
      equipment.value = testing ? loaner(vehicle) : null;
      unlimitedFuel.value = false;
      runPractice.value = testing;
      nuclear.value = testing ? mission === base?.id : !!wallet.career.peek().nuclearOwned;
      selected.value = 0;
      hit.value = null;
      blocked.value = false;
      marker.value = null;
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
    outcome,
    landmarkMarker,
    protecting: computed(() => !!landmark.value),
    interception,
    payloadReleased,
    canReleasePayload,
    releasePayload() {
      if (!canReleasePayload.peek() || !run.releasePayload()) return false;
      batch(() => {
        payloadReady.value = run.canReleasePayload;
        payloadReleased.value = run.payloadReleased;
      });
      return true;
    },
    defence,
    buyNuclear() {
      if (!inGarage() || practice.peek() || !wallet.buyNuclear()) return false;
      return view.setNuclear!(true);
    },
    mode,
    layout,
    setLayout(pieces) {
      if (mode.peek() !== 'sandbox' || !inGarage() || presentation.replaying.peek()) return false;
      if (ui.screen.peek() === 'crashed') ui.openGarage();
      const changed = new Set(
        [...layout.peek(), ...pieces].filter(
          (p) =>
            !layout.peek().some((q) => p.id === q.id && p.x === q.x && p.z === q.z && p.model === q.model) ||
            !pieces.some((q) => p.id === q.id && p.x === q.x && p.z === q.z && p.model === q.model),
        ),
      );
      const scars = new Map(practiceDamage.peek());
      const ids = new Set<number>();
      for (const p of changed) {
        scars.delete(buildingKey(p.x, p.z));
        scars.delete('target:' + p.id);
        ids.add(p.id);
      }
      practiceDamage.value = scars;
      practiceClears.value = practiceClears.peek().filter((id) => !ids.has(id));
      layout.value = pieces;
      saveLayout(pieces);
      run = fresh();
      return true;
    },
    waitingForSarmat,
    baseIntegrity: computed(() => baseIntegrity(damage.value)),
    startSandbox: () => wallet.sandboxUnlocked.peek() && switchMode('sandbox'),
    exitMode: () => mode.peek() !== null && switchMode(null),
    reviewTools,
    skipTo: reviewTools ? (id) => targets.some((t) => t.id === id) && switchMode(null, id) : undefined,
    exitPreview: () => previewMission.peek() !== null && switchMode(null),
    intercepted: blocked,
    setNuclear(enabled) {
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
    buyVehicle() {
      if (!inGarage() || practice.peek() || !wallet.buyVehicle()) return false;
      if (ui.screen.peek() === 'garage') run = fresh();
      return true;
    },
    requestReward: rewarded
      ? async (kind, track) => {
          if (
            adPending ||
            rewardReady?.peek() === false ||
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
      selected.value = index;
      if (run.phase === 'prelaunch') run = fresh();
      landmarkMarker.value = null;
      marker.value = null;
    },
    rewardBonus: computed(() => (runPractice.value ? 0 : wallet.rewardBonus.value)),
    ringBonus: computed(() => (runPractice.value ? 0 : wallet.ringBonus.value)),
    rewardAvailable: computed(
      () => !runPractice.value && wallet.rewardAvailable.value && rewardReady?.value !== false,
    ),
    targetBonus: computed(() => (runPractice.value ? 0 : wallet.targetBonus.value)),
    career,
    testUpgrades,
    unlimitedFuel,
    practice,
    runPractice,
    setTestUpgrades(enabled) {
      if (!reviewTools || mode.peek()) return false;
      const { vehicle, levels } = wallet.career.peek();
      return setOption(equipment, enabled ? (equipment.peek() ?? { vehicle, levels }) : null);
    },
    setPracticeVehicle(vehicle) {
      const current = equipment.peek();
      if (!current || !Number.isInteger(vehicle) || !vehiclesFor(career.peek())[vehicle]) return false;
      return setOption(equipment, current.vehicle === vehicle ? current : { ...current, vehicle });
    },
    setPracticeLevel(track, level) {
      const current = equipment.peek();
      if (!current || !TRACKS.includes(track)) return false;
      if (!Number.isInteger(level) || level < 0 || level > PRICES[track].length) return false;
      const { levels, vehicle } = current;
      return setOption(
        equipment,
        levels[track] === level ? current : { vehicle, levels: { ...levels, [track]: level } },
      );
    },
    setUnlimitedFuel: (enabled) =>
      (reviewTools || mode.peek() === 'sandbox') && setOption(unlimitedFuel, enabled),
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
      defence.value = 'idle';
      runId = id;
      clearResultView();
      impactTime = null;
      closeAttempt();
      const returning = wallet.drone.peek() && wallet.switchChapter(false);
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
      if (returning) {
        droneAngle = angle.peek();
        angle.value = islandAngle;
        run = fresh();
      }
      return;
    }
    if (id !== runId) {
      replayRings = undefined;
      runId = id;
      impactTime = null;
      closeAttempt();
      hit.value = null;
      blocked.value = false;
      clearResultView();
      interception.value = false;
      preview.value = { track: null };
      // Practice never opens the wallet, even briefly. This also preserves reset undo.
      runPractice.value = practice.peek();
      if (runPractice.peek()) practiceDistance.value = 0;
      else wallet.begin();
      run = fresh();
      publishHud?.(run.hud());
      history.begin();
      queued = false;
    }
    if (ui.screen.value === 'garage') {
      closeAttempt();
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
    enterDrones() {
      if (ui.screen.peek() !== 'menu') return false;
      return batch(() => {
        if (!wallet.switchChapter(true)) return false;
        islandAngle = angle.peek();
        angle.value = droneAngle;
        nuclear.value = !!wallet.career.peek().nuclearOwned;
        ui.openGarage();
        ui.play();
        return true;
      });
    },
    layout,
    cityPreview,
    landmark,
    landmarkMarker,
    preview,
    get showEnding() {
      return showEnding();
    },
    start,
    marker,
    completedIds,
    damage,
    treeStrikes,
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
          run.cause === 'shield' || run.cause === 'defence'
            ? run.cause
            : run.cause === 'shockwave'
              ? 'shockwave'
              : run.damaged
                ? 'structure'
                : toUiCrashCause(run.cause, run.fuelFraction === 0),
        );
      }
      return dt * impact.playbackRate;
    },
    get replayRings() {
      return replayRings;
    },
    get rings() {
      return rings;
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

      const powered =
        !queued && controls.throttle === 1
          ? controls
          : { ...controls, throttle: 1, launch: queued || controls.launch };
      if (crossRings) beforeStep.copy(run.position);
      const event = run.step(powered, dt);
      payloadReady.value = run.canReleasePayload;
      defence.value = run.defence.hudPhase;
      if (run.phase !== 'prelaunch') interception.value = run.interceptProgress > 0 && !run.intercepted;
      queued = false;

      if (runPractice.peek()) {
        practiceDistance.value = Math.max(practiceDistance.peek(), Math.floor(run.distance));
      } else {
        wallet.advance(run.distance);
        if (crossRings && run.phase !== 'prelaunch') {
          const hits = crossRings(beforeStep, run.position);
          for (let i = 0; i < hits; i++) wallet.collectRing();
        }
      }
      if (event === 'finished') {
        replayRings = rings;
        const target = run.hit;
        const style = impactStyle(run.levels, run.nuclear);
        const trees =
          run.cause === 'ground'
            ? recordStrike(treeStrikes.peek(), run.position, style.reach, style.power, run.terrainContact)
            : treeStrikes.peek();
        let after =
          run.cause === 'ground'
            ? damageAfter(playground.peek(), damage.peek(), run.position, style.reach, style.power, target)
            : damage.peek();
        if (target?.id === 43)
          after = recordBaseHit(
            after,
            {
              x: run.position.x,
              y: run.position.y,
              z: run.position.z,
              radius: style.reach,
              power: style.power,
            },
            run.levels.warhead,
          );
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
        const creditedTarget = failed || (target?.id === 43 && baseIntegrity(after) > 0) ? null : target;
        batch(() => {
          outcome.value =
            run.cause === 'defence'
              ? run.cause
              : target?.id === 43 && !creditedTarget
                ? 'base'
                : (failed ?? (run.damaged && !target ? 'structure' : run.cause));
          blocked.value = run.intercepted;
          hit.value = mode.peek() ? null : creditedTarget;
          if (!runPractice.peek()) {
            wallet.finish({
              damage: after,
              treeStrikes: trees,
              targetId: creditedTarget?.id,
            });
          } else {
            practiceDamage.value = after;
            practiceTrees.value = trees;
            if (creditedTarget && previewMission.peek() === null)
              practiceClears.value = [...practiceClears.peek(), creditedTarget.id];
          }
          if (target) {
            selected.value = 0;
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

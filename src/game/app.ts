/**
 * Composition root: wires settings, world, renderer, input, sim session, UI. Spec: docs/specs/game-composition.md
 * The only place that knows about every layer. Keep logic out of here — delegate to modules.
 */
import { effect, signal } from '@preact/signals';
import { assetUrl, setAssetTier, releaseAssetDetails, setStreamingFlight } from '@/core/runtime-assets';
import { DefaultLoadingManager, Vector3 } from 'three/webgpu';
import { starterSurface } from './starter-surface';
import { warmPad } from '@/render/effects/warm-scene';
import { eventMotion } from '@/render/camera/event-motion';
import { droneAirframe } from '@/config/drone-airframes';
import { frameDrone } from '@/render/camera/drone-framing';
import { launchSurface, createDroneRunway, rocketPlume } from '@/render/environment/drone-runway';
import { loadModel } from '@/render/environment/packed-model';
import { apron } from '@/render/missile/apron';
import { flightView } from '@/render/camera/flight-views';
import { frameReplayImpact } from '@/render/camera/replay-impact';
import { aftermathDuration, createReplayImpact, directImpact } from './replay-impact';
import { approachCue } from './approach-cue';
import { createBaseDefenceView } from '@/render/environment/base-defence-view';
import { createRingView } from '@/render/environment/sky-rings';
import { connectPortal } from './portal';
import { needsBriefing, briefing, waitForPad, canShowGame, missionVolume, victoryWash } from './intro';
import { showRoute } from './opening-route';
import { routeCamera } from '@/render/camera/opening-route';
import { inspectVehicle, lengthOf } from '@/render/missile/fleet';
import { createCivilianScenery } from '@/render/environment/civilian-scenery';
import { rainAtHeight } from '@/config/sky-weather';
import { createFlightPresentation } from './flight-presentation';
import { DistanceCamera } from '@/render/camera/distance-camera';
import { projectMarker, projectPoint } from '@/render/camera/course-marker';
import { createCourseView } from '@/render/environment/course-view';
import { setTreeClearance } from '@/render/environment/tree-clearance';
import { createPadArt } from '@/render/missile/pad-art';
import { loadStartupModels } from '@/render/missile/vehicle-models';
import { createStartupDownloads } from './startup-downloads';
import { loadDistanceWorld } from './load-distance-world';
import { createSpeedEffects } from '@/render/effects/speed-effects';
import { createRunAudio } from './run-audio';
import { createFortress } from '@/render/environment/fortress';
import { createFinaleView } from '@/render/environment/finale';
import { createArcSession } from './arc-session';
import { dronePreview } from './campaign-access';
import { createChapterLoader } from './chapter-loader';
import type { MissileView } from '@/render/missile/missile-view';
import { createFixedStepLoop } from '@/core';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { getGraphicsSettings, sameGraphics, suggestQualityTier } from '@/config/graphics';
import { DEFAULT_SETTINGS } from '@/config/settings-defaults';
import { GAME_CONFIG } from '@/config/game';
import { createSandboxView } from '@/render/environment/sandbox-view';
import { createCityView, districtFrame } from '@/render/environment/city-view';
import { setTreeStrikes } from '@/render/environment/tree-strikes';
import { craterGround } from '@/sim/world/craters';
import { CITY_BOXES, citySites } from '@/config/city-sites';
import { impactStyle, effectsSettingsFor } from '@/config/effects';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { loadIsland, loadOuterSurfaces } from './stream-island';
import { GyroSource } from '@/input';
import { createPlayerInput } from './player-input';
import {
  ChaseCameraRig,
  createRenderContext,
  createRocketEffects,
  createIslandEnvironment,
  createScenePresenter,
  loadTerrainTextures,
  createVehicleViews,
  type VehicleModels,
} from '@/render';
import { mountAppShell } from '@/ui';
import { createHudPublisher, createHudStore, createUiStateStore } from '@/game/stores';
import { createIdbSettingsStorage, createSettingsStore } from '@/game/settings';
import { computeLauncherPose, toPropulsionVisual } from '@/game/session';
import type { Benchmark } from './perf';
import { startRafDriver } from '@/game/loop/raf-driver';

export interface GameHandle {
  dispose(): void;
}

function createLayers(root: HTMLElement): { canvasLayer: HTMLElement; uiLayer: HTMLElement } {
  root.classList.add('game-root');
  const canvasLayer = document.createElement('div');
  canvasLayer.className = 'game-root__canvas';
  const uiLayer = document.createElement('div');
  uiLayer.className = 'game-root__ui';
  root.append(canvasLayer, uiLayer);
  return { canvasLayer, uiLayer };
}

/** Loads the GLB vehicle models; on any failure the game falls back to placeholders (missile-view.md §2). */
async function tryLoadVehicleModels(
  downloads: ReturnType<typeof createStartupDownloads>,
): Promise<VehicleModels | null> {
  try {
    return await loadStartupModels(downloads.request, downloads.signal);
  } catch (err) {
    console.warn('[missile-view] GLB models failed to load, using placeholders:', err);
    return null;
  }
}

export async function startGame(root: HTMLElement, benchmark?: Benchmark): Promise<GameHandle> {
  const { canvasLayer, uiLayer } = createLayers(root);
  function progress(label: string, amount: number) {
    const panel = document.getElementById('loading');
    const status = panel?.querySelector('output');
    if (status) status.textContent = label;
    panel?.style.setProperty('--loaded', amount + '%');
  }
  progress('Loading artwork and terrain…', 28);

  DefaultLoadingManager.setURLModifier(assetUrl);
  // --- state stores
  const previewReady = dronePreview();
  const portalReady = connectPortal();
  const suggested = suggestQualityTier({
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  });
  const settingsStore = createSettingsStore(createIdbSettingsStorage(), {
    defaults: { ...DEFAULT_SETTINGS, graphicsQuality: suggested },
  });
  let peak = 0;
  const downloads = createStartupDownloads((bytes, files) => {
    peak = Math.max(peak, files);
    progress(`Loading island and artwork · ${(bytes / 1e6).toFixed(1)} MB`, 28 + 15 * Math.min(3, peak));
  });
  const island = loadIsland(downloads);
  const courseReady = loadDistanceWorld(island.then(({ world }) => world));
  const models = tryLoadVehicleModels(downloads);
  await settingsStore.load();
  let watching = false;
  const ui = createUiStateStore();
  const hud = createHudStore();
  const hudPublisher = createHudPublisher(hud);

  // --- world + rendering
  const initialSettings = settingsStore.settings.value;
  let graphics =
    benchmark?.graphics ??
    getGraphicsSettings(initialSettings.graphicsQuality, initialSettings.graphicsOverrides);
  setAssetTier(graphics.tier);
  if (benchmark) releaseAssetDetails();
  const loadTextures = () => loadTerrainTextures(TERRAIN_MATERIAL_CONFIG);
  const starter = graphics.terrainTextures ? loadTextures().catch(() => null) : undefined;
  const [ctx, vehicleModels, { world, streamed }, course, portal] = await Promise.all([
    createRenderContext(canvasLayer, graphics, { powerPreference: benchmark?.powerPreference }),
    models,
    island,
    courseReady,
    portalReady,
  ])
    .catch((error: unknown) => {
      void portalReady.then(
        (connection) => connection.dispose(),
        () => undefined,
      );
      throw error;
    })
    .finally(downloads.finish);
  const first = needsBriefing();
  const surfaces = new AbortController();
  if (streamed && benchmark) await loadOuterSurfaces(world, surfaces.signal);
  // Download in parallel, but don't dispose the startup material while WebGL
  // is still polling its shader program through KHR_parallel_shader_compile.
  let finishWarmup!: () => void;
  const warmup = new Promise<void>((resolve) => {
    finishWarmup = resolve;
  });
  const terrainTextures = !starter
    ? loadTextures
    : benchmark
      ? await starter
      : await starterSurface(starter, warmup);
  // Only the base-island benchmark uses the unscaled terrain.
  const site = import.meta.env.DEV && benchmark && !benchmark.distance ? world : course;
  progress('Setting up the scene…', 78);
  const env = createIslandEnvironment(ctx.scene, site, graphics, undefined, { terrainTextures });
  let ground = site.groundHeightAt;
  const groundForCamera = (x: number, z: number): number => Math.max(ground(x, z), site.seaLevel);
  const rig = new ChaseCameraRig({ groundHeightAt: groundForCamera });
  const flightNear = rig.camera.near;
  rig.setViewDistance(graphics.viewDistanceM);
  const offResize = ctx.onResize((w, h) => rig.setAspect(w / h));

  // --- sim session + views
  const pad = site.launchPad;
  const launcherPose = computeLauncherPose(pad, LAUNCHER_CONFIG);
  const menuPose = { ...launcherPose, velocity: new Vector3(), ageS: 0 };
  const { missile: rockets, launcher: launcherView } = createVehicleViews(
    vehicleModels,
    launcherPose,
    pad.heightM,
  );
  let missileView = rockets;
  let vehicleLength = lengthOf as (index: number, portraitAspect?: number) => number;
  ctx.scene.add(missileView.object, missileView.debris, launcherView.object);
  const dressing = apron(ctx.scene);
  dressing.place(pad);
  const osMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduce = {
    get matches() {
      return !!osMotion?.matches || settingsStore.settings.peek().reducedMotion;
    },
  };
  const cue = eventMotion(rig.camera);
  const waves = createSpeedEffects(ctx.scene, rig.camera, reduce);
  const camera = new DistanceCamera(rig.camera, groundForCamera, reduce);
  const padArt = createPadArt(launcherView.object, LAUNCHER_CONFIG.elevationDeg);

  // --- effects (flame, smoke, blasts, bloom): rocket-effects.md
  let effectsTier = effectsSettingsFor(graphics);
  missileView.setEffectsTier(effectsTier);
  const fx = createRocketEffects(ctx.scene, effectsTier, undefined, groundForCamera);
  const presenter = createScenePresenter(ctx.renderer, ctx.scene, rig.camera, {
    heat: fx.heat,
    tier: graphics.tier,
    bloom: effectsTier.bloom,
    ambientOcclusion: graphics.ambientOcclusion,
  });
  // Upload the decoded flipbook before it fills the frame for the first time.
  void fx.ready.then(() => {
    requestAnimationFrame(() => {
      if (!surfaces.signal.aborted) ctx.renderer.initTexture(fx.sheet);
    });
  });
  const nozzle = new Vector3();
  const exhaustDir = new Vector3();
  let effectsTimeS = 0;

  const disposeScene = () => {
    portal.dispose();
    surfaces.abort();
    offResize();
    presenter.dispose();
    dressing.dispose();
    waves.dispose();
    fx.dispose();

    rockets.dispose();
    launcherView.dispose();
    env.dispose();
    rig.dispose();
    settingsStore.dispose();
    ctx.dispose();
    root.replaceChildren();
  };

  if (import.meta.env.DEV && benchmark) {
    try {
      if (!terrainTextures || !vehicleModels) throw Error('Benchmark requires all scene assets');
      const snapshot = { ...menuPose, position: menuPose.position.clone() };
      missileView.update({
        snapshot,
        throttle: 0,
        engineOn: false,
        visible: true,
        timeS: 0,
        ...toPropulsionVisual(true, false, false),
      });
      await env.ready();
      await benchmark.run(ctx, env, rig.camera, presenter);
    } finally {
      disposeScene();
    }
    // The benchmark has already released the scene.
    return { dispose: () => undefined };
  }

  // Workshop, flight and replay share a single course and session.
  // Keep the campaign terrain and vegetation warm across menu, workshop and flight.
  const presentation = createFlightPresentation(() => reduce.matches);
  const distance = createArcSession(
    course,
    ui,
    hud.publish,
    presentation,
    portal.rewarded,
    portal.rewardReady,
    await previewReady,
  );
  const districts = citySites(course);
  const sandbox = createSandboxView(ctx.scene, course);
  const columnDeployed = (ids: readonly number[]) =>
    distance.view.runPractice.peek() || distance.view.practice.peek() || ids.includes(28);
  const sandboxActive = () => distance.view.mode?.peek() === 'sandbox';
  const cities = createCityView(ctx.scene, districts, undefined, course.targets);
  const scenery = createCivilianScenery(ctx.scene, course);
  const citadel = createFortress(
    ctx.scene,
    course.targets?.find((t) => t.id === 30),
    vehicleModels?.missile,
  );
  const shieldView = createFinaleView(ctx.scene, course.groundHeightAt);
  const defenceView = createBaseDefenceView(ctx.scene, vehicleModels?.missile);
  const ringView = createRingView(ctx.scene);
  const courseView = createCourseView(ctx.scene, course.targets ?? []);
  const impactPlayback = createReplayImpact(fx, [cities, sandbox]);
  const audio = createRunAudio(
    ui,
    settingsStore.settings,
    () => presentation.options.value.ambient,
    portal.muted,
    () => presentation.replaying.value && !presentation.paused.value,
  );
  const garagePose = { ...distance.start, velocity: new Vector3(), ageS: 0 };
  const portrait = window.matchMedia('(max-width: 760px) and (orientation: portrait)');

  // --- input
  const ready = signal(false);
  const input = createPlayerInput(
    root,
    ctx.renderer.domElement,
    ui,
    settingsStore.settings,
    () => distance.run.phase === 'prelaunch',
    ready,
    (controls) => distance.run.horizonControls(controls),
    () => distance.view.releasePayload?.(),
  );

  // --- UI
  const stopGate = effect(() => {
    const hidden = !canShowGame(first, ready.value, ui.screen.value);
    uiLayer.inert = hidden || watching;
    uiLayer.hidden = hidden;
  });
  const firstPlay = signal(first);
  let padPrepared!: () => void;
  const padReady = new Promise<void>((resolve) => {
    padPrepared = resolve;
  });
  let tour:
    | {
        clock: number;
        reduced: boolean;
        view: ReturnType<typeof showRoute>;
        move: ReturnType<typeof routeCamera>;
      }
    | undefined;
  function enterPad() {
    tour = undefined;
    if (surfaces.signal.aborted) return;
    firstPlay.value = false;
    ui.openGarage();
    ui.play();
    uiLayer.hidden = false;
    uiLayer.inert = false;
  }
  async function showOpening() {
    if (uiLayer.inert || watching || tour) return;
    watching = true;
    uiLayer.inert = true;
    try {
      // Keep the gesture for media playback. An instant skip still waits for the scene.
      await Promise.all([briefing(root, portal.muted, settingsStore.settings.peek().masterVolume), padReady]);
    } finally {
      watching = false;
    }
    if (surfaces.signal.aborted) return;
    const base = course.targets?.find((t) => t.model === 'Headquarters');
    if (!base) return enterPad();
    uiLayer.hidden = true;
    const reduced = reduce.matches;
    tour = {
      clock: 0,
      reduced,
      view: showRoute(settingsStore.settings.peek().units, reduced, enterPad),
      move: routeCamera(new Vector3(base.x, base.y, base.z), distance.start.position, groundForCamera),
    };
  }
  const chapter = createChapterLoader<{
    view: MissileView;
    runway: ReturnType<typeof createDroneRunway>;
    length: typeof vehicleLength;
    dispose(): void;
  }>(root, uiLayer);
  const unmountUi = mountAppShell(uiLayer, {
    onDesert() {
      if (!distance.view.droneUnlocked?.peek() || ui.screen.peek() !== 'menu' || watching || tour) return;
      if (chapter.active) {
        distance.enterDrones();
        return;
      }
      void chapter.open(
        async (cancelled) => {
          await padReady;
          if (cancelled()) throw Error('Chapter closed');
          releaseAssetDetails();
          const { createDroneFleet, droneLength } = await import('@/render/missile/drone-fleet');
          if (cancelled()) throw Error('Chapter closed');
          const [models, strip] = await Promise.allSettled([
            createDroneFleet(),
            loadModel(import.meta.env.BASE_URL + 'assets/models/drone-runway.glb'),
          ]);
          const runway = strip.status === 'fulfilled' ? createDroneRunway(strip.value.scene, pad) : null;
          if (models.status === 'rejected') {
            runway?.dispose();
            throw models.reason;
          }
          const view = models.value;
          if (!runway) {
            view.dispose();
            throw Error('Airstrip unavailable');
          }
          return {
            view,
            runway,
            length: droneLength,
            dispose() {
              view.dispose();
              runway.dispose();
            },
          };
        },
        ({ view, runway }) => {
          view.object.visible = false;
          ctx.scene.add(view.object, view.debris, runway.object);
          distance.enterDrones();
        },
      );
    },
    firstPlay,
    presentation,
    ui,
    actions: {
      ...ui,
      play: () => {
        if (firstPlay.peek() && ui.screen.peek() === 'menu') void showOpening();
        else ui.play();
      },
    },
    career: distance.view,
    hud,
    settings: {
      requestGyro: GyroSource.requestPermission,
      settings: settingsStore.settings,
      update: settingsStore.update,
      reset: settingsStore.reset,
    },
  });

  // The workshop and preferences can be used while Three compiles. Defer the
  // scene reactions until compileAsync releases its render objects (WebGL2).
  const loading = document.getElementById('loading');
  loading?.classList.add('compact');
  canvasLayer.classList.add('preparing');
  performance.mark('highland-menu');
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  progress('Preparing lighting and effects…', 86);
  try {
    await warmPad(
      {
        frame: () => rig.updateLaunch(distance.start, 1 / 60),
        terrain: () => env.update(distance.start.position, rig.camera),
        course: () =>
          courseView.update(true, distance.start.position, 0, null, distance.completedIds.peek(), 0),
      },
      [fx.root, missileView.object],
      presenter.prepare,
    );
  } catch (e) {
    console.warn('Preparing effects on first use', e);
  } finally {
    finishWarmup();
  }

  let previousScreen = ui.screen.peek();
  let wash: HTMLElement | undefined;
  async function afterImpact() {
    const hit = distance.view.hit.peek();
    const victory = distance.showEnding;
    const next = victory
      ? null
      : (distance.view.targets[0] ?? (hit?.id === 28 ? course.targets?.find((t) => t.id === 42) : undefined));
    if (victory || (hit && hit.id > 0 && next)) {
      watching = true;
      uiLayer.inert = true;
      try {
        await briefing(
          root,
          portal.muted,
          missionVolume(settingsStore.settings.peek()),
          next,
          wash,
          !!distance.landmark.peek(),
          reduce.matches,
        );
      } finally {
        if (victory) audio.endFilm();
        wash?.remove();
        wash = undefined;
        watching = false;
        uiLayer.inert = false;
      }
    }
    if (!victory && !surfaces.signal.aborted && ui.screen.peek() === 'crashed') await portal.between();
  }
  const pauseOnBlur = () => {
    if (
      ui.screen.peek() === 'flight' &&
      distance.run.phase !== 'prelaunch' &&
      distance.run.phase !== 'crashed'
    )
      ui.pause();
  };
  const visibility = () => {
    if (document.hidden) pauseOnBlur();
  };
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('blur', pauseOnBlur);
  let lastTerrain = distance.treeStrikes.peek();
  function showTerrain(strikes: typeof lastTerrain) {
    lastTerrain = strikes;
    ground = craterGround(site, strikes);
    env.setCraters(strikes);
  }
  // --- reactions
  const disposers = [
    effect(() => {
      const selected = distance.view.drone?.value ? chapter.active : undefined;
      missileView.object.visible = false;
      missileView.debris.visible = false;
      missileView = selected?.view ?? rockets;
      vehicleLength = selected?.length ?? lengthOf;
      missileView.debris.visible = true;
      missileView.setEffectsTier(effectsTier);
      missileView.reset();
    }),
    effect(() => {
      showTerrain(distance.treeStrikes.value);
    }),
    effect(() => {
      const screen = ui.screen.value;
      const playable = ready.value && screen === 'flight' && !presentation.replaying.value;
      portal.gameplay(playable);
      if (playable) releaseAssetDetails();
      if (
        screen === 'crashed' &&
        previousScreen === 'flight' &&
        (!distance.view.runPractice.peek() || distance.showEnding)
      )
        void afterImpact();
      previousScreen = screen;
    }),
    effect(() => {
      if (!presentation.replaying.value) return;
      // Keep the results camera independent of the replay transport.
      const eye = rig.camera.position.clone();
      const rotation = rig.camera.quaternion.clone();
      const fov = rig.camera.fov;
      rig.camera.clearViewOffset();
      impactPlayback.reset();
      missileView.debris.visible = false;
      return () => {
        impactPlayback.reset();
        showTerrain(distance.treeStrikes.peek());
        setTreeStrikes(ctx.scene, distance.treeStrikes.peek());
        missileView.debris.visible = true;
        rig.camera.position.copy(eye);
        rig.camera.quaternion.copy(rotation);
        rig.camera.fov = fov;
        rig.camera.updateProjectionMatrix();
      };
    }),
    effect(() => {
      if (ui.screen.value === 'menu') presentation.reset();
      if (ui.screen.value === 'crashed' || ui.screen.value === 'garage') {
        cities.reset();
        sandbox.reset();
        fx.reset();
      }
    }),
    effect(() => {
      void ui.runId.value;
      void ui.inSession.value;
      if (!watching) {
        wash?.remove();
        wash = undefined;
      }
      presentation.reset();
      cue.reset();
      waves.reset();
      fx.reset();
      cities.reset();
      sandbox.reset();
      missileView.reset();
      rig.setMode('launch', true);
    }),
    effect(() => {
      const s = settingsStore.settings.value;
      const next = getGraphicsSettings(s.graphicsQuality, s.graphicsOverrides);
      if (!sameGraphics(next, graphics)) {
        graphics = next;
        setAssetTier(next.tier);
        rig.setViewDistance(graphics.viewDistanceM);
        ctx.setQuality(graphics);
        env.setQuality(graphics);
        effectsTier = effectsSettingsFor(graphics);
        missileView.setEffectsTier(effectsTier);
        fx.setTier(effectsTier);
        presenter.setOptions({
          heat: fx.heat,
          tier: graphics.tier,
          bloom: effectsTier.bloom,
          ambientOcclusion: graphics.ambientOcclusion,
        });
      }
    }),
  ];

  // --- loop
  const departureS = 0.72;
  let flightTime = 0,
    previewTime = 0;
  let lastPreview = distance.preview.peek();
  let menuSeconds = 1 / 24;
  let clearedAtLaunch: readonly number[] = [];
  let damageAtLaunch = distance.damage.peek();
  let treesAtLaunch = distance.treeStrikes.peek();
  let treesAfter = treesAtLaunch;
  let layoutAtLaunch = distance.layout.peek();
  let customSite = false;
  let deployed = false;
  let recordedRun = distance.run;
  let recordedSeed = 0;
  let blastAge = 0;
  let framingSize = 0;
  function showDeparture(drone: boolean, vehicle: number, workshop = false) {
    const surface = launchSurface(drone, vehicle);
    chapter.active?.runway.show(surface === 'runway', env);
    const apronVisible = dressing.update(rig.camera, graphics.tier, surface !== 'runway');
    launcherView.object.visible = apronVisible && surface === 'rail' && !workshop;
  }
  function drawReplay(sample: NonNullable<ReturnType<typeof presentation.advance>>) {
    const run = recordedRun;
    const prefs = presentation.options.peek();
    const age = sample.impactAgeS;
    const history = age === null ? treesAtLaunch : treesAfter;
    if (history !== lastTerrain) showTerrain(history);
    const position =
      age !== null
        ? run.position
        : launchSurface(run.drone, run.vehicle) === 'rail'
          ? padArt.update(sample.position, run.angle, sample.t)
          : sample.position;
    const snapshot = { ...sample, position, ageS: sample.t };
    missileView.update({
      snapshot,
      replay: true,
      payloadReleased: sample.payloadReleased,
      payloadAgeS: sample.payloadAgeS,
      vehicle: run.vehicle,
      steering: sample.steering,
      damaged: sample.damageAgeS !== undefined,
      throttle: sample.throttle,
      engineOn: sample.throttle > 0,
      visible: age === null,
      timeS: sample.t,
      boosterAttached: sample.boosterAttached,
      propulsion: sample.boosterAttached ? 'booster' : sample.throttle > 0 ? 'cruise' : 'off',
    });
    const angle = presentation.replayCamera.peek();
    if (age === null) {
      flightView(
        rig.camera,
        snapshot,
        angle,
        sample.t,
        groundForCamera,
        run.drone ? droneAirframe(run.vehicle) : vehicleLength(run.vehicle),
        sample.payloadReleased,
      );
      setTreeClearance(rig.camera, position);
    } else {
      const intercepted = run.cause === 'shield' || run.cause === 'defence';
      frameReplayImpact(
        rig.camera,
        position,
        run.velocity,
        intercepted ? 56 : framingSize,
        age,
        angle,
        groundForCamera,
        reduce.matches,
        intercepted || run.cause === 'shockwave',
        directImpact(run),
      );
    }
    setTreeStrikes(ctx.scene, treesAtLaunch);
    fx.setWeather(env.updateSky(prefs.time, prefs.weather, 0));
    showDeparture(run.drone, run.vehicle);
    env.update(position, rig.camera);
    ringView.update(age === null ? distance.replayRings : undefined, position);
    defenceView.update(
      age === null ? run.defence.target : undefined,
      position,
      sample.defence,
      sample.progress,
      sample.evadedProgress,
    );
    const contact = impactPlayback.update(age, run, recordedSeed, rig.camera.position, (dt, struck) => {
      const hit = struck && !run.wonFinale ? run.hit : null;
      const style = struck && run.cause === 'ground' ? impactStyle(run.levels, run.nuclear) : undefined;
      const reach = style?.reach ?? 0,
        power = style?.power ?? 1;
      cities.update(true, position, sample.t, dt, clearedAtLaunch, damageAtLaunch);
      scenery.update(true, position, sample.t, damageAtLaunch);
      citadel.update(
        position,
        true,
        clearedAtLaunch.includes(30) || (struck && run.wonFinale),
        0,
        courseView.library,
        cities.library,
      );
      courseView.update(
        true,
        position,
        sample.t,
        hit,
        clearedAtLaunch,
        dt,
        reach,
        power,
        damageAtLaunch,
        deployed,
      );
      sandbox.update(
        customSite,
        position,
        sample.t,
        hit,
        clearedAtLaunch,
        dt,
        reach,
        power,
        damageAtLaunch,
        layoutAtLaunch,
      );
    });
    if (!sample.continuous) audio.stopReplaySound();
    else if (age === null) audio.replayApproach(sample.approach, run.vehicle);
    else {
      if (contact) audio.replayContact(run, fx.buildingDamaged);
      audio.replayScene(rig.camera, position, impactPlayback.propBurst);
    }
    presenter.render();
  }
  document.addEventListener('visibilitychange', hudPublisher.resetFrameRate);
  const loop = createFixedStepLoop({
    stepSeconds: GAME_CONFIG.simStepSeconds,
    maxStepsPerFrame: GAME_CONFIG.maxStepsPerFrame,
    onStep(dt) {
      const controls = input.sample(dt);
      if (!controls) return;
      const event = distance.step(controls, dt);
      const run = distance.run;
      const approach = approachCue(run, site.seaLevel);
      if (event === 'launched') {
        flightTime = 0;
        audio.launch(run.position, run);
        if (launchSurface(run.drone, run.vehicle) === 'rail') cue.start('launch', run.position);
        clearedAtLaunch = distance.completedIds.peek();
        damageAtLaunch = distance.damage.peek();
        treesAtLaunch = distance.treeStrikes.peek();
        layoutAtLaunch = distance.layout.peek();
        customSite = sandboxActive();
        deployed = columnDeployed(clearedAtLaunch);
        presentation.record(run.snapshot(0), 0, false, launchSurface(run.drone, run.vehicle) === 'rail');
      }
      if (
        !(run.drone && event === 'launched') &&
        run.phase !== 'prelaunch' &&
        (run.phase !== 'crashed' || event === 'finished')
      ) {
        flightTime += dt;
        presentation.record(
          run.snapshot(1),
          dt,
          event === 'finished',
          run.drone ? run.vehicle === 1 && run.ageS < 0.35 : run.ageS < departureS,
          run.engineOn ? run.throttle : 0,
          run.damageAgeS,
          run.steering,
          event === 'finished' ? aftermathDuration(run.cause) : 0,
          {
            approach,
            payloadReleased: run.payloadReleased,
            defence: run.defence.phase,
            progress: run.defence.progress,
            evadedProgress: run.defence.evadedProgress,
          },
        );
      }
      audio.update(run, distance.view.runPractice.peek() && !distance.showEnding, approach);
      if (event === 'launched') {
        rig.setMode('chase');
        hud.publish(run.hud());
        if (launchSurface(run.drone, run.vehicle) === 'rail')
          fx.launched({ x: site.launchPad.x, y: site.launchPad.heightM, z: site.launchPad.z });
      } else if (event === 'finished') {
        if (distance.showEnding) wash = victoryWash(root, reduce.matches);
        hud.publish(run.hud());
        blastAge = 0;
        framingSize = 0;
        if (run.cause === 'ground') {
          const style = impactStyle(run.levels, run.nuclear);
          const at = run.position;
          const height = Math.max(0, at.y - groundForCamera(at.x, at.z));
          framingSize = Math.max(18 + 15 * (style.scale - 1), height * 1.4);
          if (run.hit) framingSize = Math.max(framingSize, ...run.hit.size);
          for (const city of districts) {
            if (Math.hypot(at.x - city.x, at.z - city.z) > city.radius) continue;
            for (const b of city.objects) {
              const box = CITY_BOXES[b.model];
              if (
                box &&
                box[1] > 6 &&
                Math.abs(b.x - at.x) <= box[0] / 2 + 4 &&
                Math.abs(b.z - at.z) <= box[2] / 2 + 4
              )
                framingSize = Math.max(framingSize, 48, box[1] * 1.32);
            }
          }
        }
        if (run.cause !== 'outOfBounds')
          cue.start('impact', run.position, run.cause === 'ground' ? run.levels : undefined);
        recordedRun = run;
        treesAfter = distance.treeStrikes.peek();
        recordedSeed = impactPlayback.live(run);
        if (fx.buildingDamaged) audio.collapse();
        portal.gameplay(false);
      }
    },
    onRender(alpha, frameS) {
      if (document.hidden || (watching && ready.peek())) return;
      const opening = tour;
      const menu = !opening && ui.screen.peek() === 'menu';
      if (menu) {
        menuSeconds += frameS;
        if (menuSeconds < 1 / 24) return;
        frameS = menuSeconds;
        menuSeconds = 0;
      }
      if (rig.camera.near !== flightNear) {
        rig.camera.near = flightNear;
        rig.camera.updateProjectionMatrix();
      }
      const replay = presentation.advance(document.hidden ? 0 : frameS);
      if (replay) {
        shieldView.update(undefined, false);
        drawReplay(replay);
        return;
      }
      const prefs = presentation.options.peek();
      const active = ui.inSession.value || !!opening;
      const fxDt = active && !opening ? distance.presentationDelta(frameS, !document.hidden) : frameS;
      effectsTimeS += fxDt;
      const run = distance.run;
      const offset = distance.shopOffset(portrait.matches);
      const city = offset ? distance.cityPreview.peek() : null;
      const playingRun = active && !offset ? run : undefined;
      const frame = playingRun?.snapshot(fxDt === 0 ? undefined : alpha);
      const pose = frame ?? garagePose;
      const drone = !!distance.view.drone?.peek();
      const position =
        launchSurface(drone, run.vehicle) === 'rail'
          ? padArt.update(pose.position, playingRun?.angle, frame?.ageS ?? 0)
          : pose.position;
      const snap = position === pose.position ? pose : { ...pose, position };
      const vehicle = playingRun ? run.vehicle : distance.view.career.peek().vehicle;
      const preview = distance.preview.peek();
      if (preview !== lastPreview) {
        previewTime = 0;
        lastPreview = preview;
      }
      if (offset) previewTime += fxDt;
      const previewState = offset
        ? { track: preview.track, time: reduce.matches ? 2 : previewTime }
        : undefined;
      const onPad = !playingRun || run.phase === 'prelaunch';
      const crashed = !!playingRun && run.phase === 'crashed';
      setStreamingFlight(!benchmark && !onPad);
      const engineOn = !!playingRun && run.engineOn;
      const throttle = playingRun?.throttle ?? 1;
      ctx.updateResolution(frameS, ui.screen.value === 'flight');
      const { propulsion, boosterAttached } = toPropulsionVisual(onPad, run.ageS < departureS, engineOn);
      missileView.update({
        snapshot: snap,
        vehicle,
        steering: playingRun?.steering,
        payloadReleased: playingRun?.payloadReleased,
        payloadAgeS: playingRun?.payloadAgeS,
        damaged: playingRun?.damaged,
        preview: previewState,
        throttle,
        engineOn,
        visible: !crashed && !city,
        timeS: effectsTimeS,
        propulsion,
        boosterAttached,
      });
      missileView.exhaust(nozzle, exhaustDir);
      if (playingRun && frame) {
        if (playingRun.phase === 'crashed') {
          camera.impact(playingRun.position, framingSize, blastAge, directImpact(playingRun));
          blastAge += fxDt;
        } else camera.update(distance.start, snap, frame.ageS, fxDt);
      } else rig.updateLaunch(distance.start, frameS);
      if (!onPad && !crashed && prefs.camera !== 'chase') {
        flightView(
          rig.camera,
          snap,
          prefs.camera,
          flightTime,
          groundForCamera,
          drone ? droneAirframe(vehicle) : vehicleLength(vehicle),
          playingRun?.payloadReleased,
        );
      }
      if (playingRun && !crashed && (onPad || prefs.camera === 'chase')) {
        if (drone)
          frameDrone(
            rig.camera,
            snap.position,
            vehicle,
            run.payloadReleased,
            groundForCamera,
            run.payloadAgeS,
            snap.orientation,
          );
        const extra = drone ? 0 : Math.max(0, vehicleLength(vehicle) - 5.6);
        if (extra) rig.camera.translateZ(extra * (1.15 + Math.max(0, 1 / rig.camera.aspect - 1)));
      }
      if (menu) {
        const w = rig.camera.aspect;
        // Bring the subject forward and let the skyline breathe on wide screens.
        rig.camera.fov = w < 1 ? 53 : 34;
        rig.camera.position.y -= 2.25;
        rig.camera.lookAt(site.launchPad.x, site.launchPad.heightM + 3.3, site.launchPad.z);

        rig.camera.setViewOffset(w, 1, w < 1 ? 0 : -0.208 * w, w < 1 ? -0.035 : 0, w, 1);
      } else if (offset) {
        let shiftY: number = offset[1];
        if (city) {
          const y = city.objects[0]!.y;
          const eye = rig.camera;
          const { distanceScale: scale, verticalOffset, near } = districtFrame(eye.aspect, portrait.matches);
          eye.near = near;
          shiftY = verticalOffset;
          eye.fov = 41;
          eye.position.set(city.x + 155 * scale, y + 185 * scale, city.z + 294 * scale);
          eye.lookAt(city.x, y + 19, city.z);
        } else
          inspectVehicle(
            rig.camera,
            missileView.object,
            vehicle,
            preview.track,
            previewTime,
            reduce.matches,
            portrait.matches,
            vehicleLength(vehicle, portrait.matches ? rig.camera.aspect : 0),
          );
        const w = rig.camera.aspect;
        rig.camera.setViewOffset(w, 1, w * offset[0], shiftY, w, 1);
      } else if (rig.camera.view?.enabled) rig.camera.clearViewOffset();
      const route = opening?.move(rig.camera, rig.camera, opening.reduced ? 0 : opening.clock);
      showDeparture(drone, vehicle, !!offset);
      if (ui.screen.peek() === 'flight') audio.scene(rig.camera, snap.position, snap.velocity.length());
      const screen = ui.screen.peek();
      const moving = screen === 'flight' || screen === 'garage' || screen === 'menu';
      const sky = env.updateSky(prefs.time, prefs.weather, moving ? fxDt : 0);
      fx.setWeather(sky);
      const propBurst = fx.update(
        {
          engineOn: engineOn && rocketPlume(drone, vehicle, run.ageS, run.payloadReleased),
          propulsion,
          throttle,
          nozzle,
          exhaustDir,
          velocity: playingRun?.velocity ?? menuPose.velocity,
        },
        fxDt,
        rig.camera.position,
      );
      if (propBurst) audio.propBurst();
      setTreeStrikes(ctx.scene, crashed ? treesAtLaunch : distance.treeStrikes.peek());
      setTreeClearance(rig.camera, playingRun && !onPad ? snap.position : null);
      if (prefs.ambient && ui.screen.peek() === 'flight' && !crashed) {
        audio.environment(snap.velocity.length(), rainAtHeight(sky.rain, rig.camera.position.y));
      }
      const focus = route?.focus ?? (city ? { x: city.x, y: city.objects[0]!.y, z: city.z } : snap.position);
      env.update(focus, rig.camera);
      const seconds = frame?.ageS ?? 0;
      const visibleDamage = crashed ? damageAtLaunch : distance.damage.peek();
      cities.update(
        active,
        focus,
        city ? previewTime : seconds,
        fxDt,
        crashed ? clearedAtLaunch : distance.completedIds.peek(),
        visibleDamage,
      );
      shieldView.update(run.finale, active && !run.wonFinale);
      ringView.update(!onPad && !opening && !crashed ? distance.rings : undefined, snap.position);
      defenceView.update(
        playingRun && !crashed ? run.defence.target : undefined,
        snap.position,
        run.defence.phase,
        run.defence.progress,
        run.defence.evadedProgress,
      );
      citadel.update(
        route?.focus ?? snap.position,
        active,
        distance.completedIds.peek().includes(30) || run.wonFinale,
        playingRun && !crashed ? run.interceptProgress : 0,
        courseView.library,
        cities.library,
      );
      scenery.update(active, focus, seconds, visibleDamage);
      const impact = crashed && run.cause === 'ground' ? impactStyle(run.levels, run.nuclear) : undefined;
      const hit = active ? distance.impactHit : null;
      const completed = crashed ? clearedAtLaunch : distance.completedIds.peek();
      courseView.update(
        active,
        focus,
        seconds,
        hit,
        completed,
        fxDt,
        impact?.reach ?? 0,
        impact?.power ?? 1,
        visibleDamage,
        columnDeployed(completed),
      );
      sandbox.update(
        active && sandboxActive(),
        focus,
        seconds,
        hit,
        completed,
        fxDt,
        impact?.reach ?? 0,
        impact?.power ?? 1,
        visibleDamage,
        distance.layout.peek(),
      );
      waves.update(
        playingRun ? snap : undefined,
        playingRun?.velocity.length() ?? 0,
        fxDt,
        playingRun?.phase === 'crashed',
        playingRun?.crossedMach,
      );
      if (playingRun && !crashed && ui.screen.value === 'flight') {
        const targets = distance.view.targets;
        const target = targets[distance.view.selected.peek()];
        if (target) distance.marker.value = projectMarker(rig.camera, target, seconds, snap.position);
        const landmark = distance.landmark.peek();
        distance.landmarkMarker.value = landmark
          ? projectPoint(rig.camera, landmark.x, landmark.y, landmark.z, snap.position)
          : null;
      }
      try {
        cue.apply(fxDt, reduce.matches);
        presenter.render();
      } finally {
        cue.restore();
        waves.restoreCamera();
      }

      if (opening && route) {
        opening.view.update(opening.clock, route.remaining, route.length);
        opening.clock += frameS;
        return;
      }
      if (active) hudPublisher.maybePublish(performance.now(), () => run.hud());
    },
  });
  progress('Preparing first frame…', 92);
  const stopDriver = startRafDriver(loop);
  if (streamed) {
    void loadOuterSurfaces(world, surfaces.signal).then(() => {
      if (!surfaces.signal.aborted) env.surfaceReady();
    });
  }

  // Leave a paint between the first usable frame and the optional artwork queue.
  let upgrade = requestAnimationFrame(() => {
    canvasLayer.classList.remove('preparing');
    upgrade = requestAnimationFrame(refine);
  });
  function refine() {
    if (surfaces.signal.aborted) return;
    releaseAssetDetails(!distance.view.reviewTools && ui.screen.peek() !== 'flight');
  }

  await waitForPad(undefined);
  stopGate();
  uiLayer.hidden = chapter.pending;
  uiLayer.inert = watching || chapter.pending;
  portal.loadingDone();
  ready.value = true;
  padPrepared();
  return {
    dispose() {
      stopDriver();
      chapter.close();
      tour?.view.dispose();
      wash?.remove();
      setStreamingFlight(false);
      cancelAnimationFrame(upgrade);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', pauseOnBlur);
      document.removeEventListener('visibilitychange', hudPublisher.resetFrameRate);
      disposers.forEach((d) => d());
      unmountUi();
      input.dispose();
      audio.dispose();
      distance.dispose();
      citadel.dispose();
      shieldView.dispose();
      defenceView.dispose();
      ringView.dispose();
      courseView.dispose();
      cities.dispose();
      sandbox.dispose();
      scenery.dispose();
      disposeScene();
    },
  };
}

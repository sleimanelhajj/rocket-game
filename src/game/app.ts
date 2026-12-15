/**
 * Composition root: wires settings, world, renderer, input, sim session, UI. Spec: docs/specs/game-composition.md
 * The only place that knows about every layer. Keep logic out of here — delegate to modules.
 */
import { effect, signal } from '@preact/signals';
import { createElement } from 'preact';
import { assetUrl, setAssetTier, releaseAssetDetails } from '@/core/runtime-assets';
import { DefaultLoadingManager, Vector3 } from 'three/webgpu';
import { warmScene } from '@/render/effects/warm-scene';
import { eventMotion } from '@/render/camera/event-motion';
import { apron } from '@/render/missile/apron';
import { flightView } from '@/render/camera/flight-views';
import { createRingView } from '@/render/environment/sky-rings';
import { createCivilianScenery } from '@/render/environment/civilian-scenery';
import { rainAtHeight } from '@/config/sky-weather';
import { createFlightPresentation } from './flight-presentation';
import { DistanceCamera } from '@/render/camera/distance-camera';
import { projectMarker } from '@/render/camera/course-marker';
import { createCourseView } from '@/render/environment/course-view';
import { createFlightGhost } from '@/render/missile/flight-ghost';
import { setTreeClearance } from '@/render/environment/tree-clearance';
import { createCareerCosmetics } from '@/render/missile/career-cosmetics';
import { createPadArt } from '@/render/missile/pad-art';
import { controlStage } from '@/config/progression';
import { refineHeroFinish } from '@/render/missile/hero-finish';
import { loadStartupModels } from '@/render/missile/vehicle-models';
import { createStartupDownloads } from './startup-downloads';
import { loadDistanceWorld } from './load-distance-world';
import { createSpeedEffects } from '@/render/effects/speed-effects';
import { createRunAudio } from './run-audio';
import { createArcSession } from './arc-session';
import { createFixedStepLoop } from '@/core';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { CONTROLS_CONFIG } from '@/config/controls';
import { getGraphicsSettings, sameGraphics, suggestQualityTier } from '@/config/graphics';
import { DEFAULT_SETTINGS } from '@/config/settings-defaults';
import { GAME_CONFIG } from '@/config/game';
import { effectsSettingsFor } from '@/config/effects';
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
import { mountAppShell, TouchControls, type TouchControlsVisual } from '@/ui';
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
  // first run (nothing saved): device-suggested tier — desktops start on high (renderer.md rule 9)
  const suggested = suggestQualityTier({
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    hardwareConcurrency: navigator.hardwareConcurrency,
  });
  const settingsStore = createSettingsStore(createIdbSettingsStorage(), {
    defaults: { ...DEFAULT_SETTINGS, graphicsQuality: suggested },
  });
  let peak = 0;
  const downloads = createStartupDownloads((bytes, files) => {
    peak = Math.max(peak, files);
    progress(`Loading island and artwork · ${(bytes / 1e6).toFixed(1)} MB`, 28 + 15 * Math.min(3, peak));
  });
  const worlds = loadIsland(downloads.request).then(async ({ world, streamed }) => ({
    world,
    streamed,
    course: await loadDistanceWorld(world),
  }));
  const models = tryLoadVehicleModels(downloads);
  await settingsStore.load();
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
  const [ctx, vehicleModels, { world, course, streamed }] = await Promise.all([
    createRenderContext(canvasLayer, graphics, { powerPreference: benchmark?.powerPreference }),
    models,
    worlds,
  ]).finally(downloads.finish);
  const surfaces = new AbortController();
  if (streamed && benchmark) await loadOuterSurfaces(world, surfaces.signal);
  // Download in parallel, but don't dispose the startup material while WebGL
  // is still polling its shader program through KHR_parallel_shader_compile.
  let finishWarmup!: () => void;
  const warmup = new Promise<void>((resolve) => {
    finishWarmup = resolve;
  });
  const terrainTextures = benchmark
    ? graphics.terrainTextures
      ? await loadTextures()
      : loadTextures
    : async () => (await Promise.all([loadTextures(), warmup]))[0];
  let site = world;
  progress('Setting up the scene…', 78);
  const env = createIslandEnvironment(ctx.scene, world, graphics, undefined, { terrainTextures });
  const groundForCamera = (x: number, z: number): number =>
    Math.max(site.groundHeightAt(x, z), site.seaLevel);
  const rig = new ChaseCameraRig({ groundHeightAt: groundForCamera });
  rig.setViewDistance(graphics.viewDistanceM);
  const offResize = ctx.onResize((w, h) => rig.setAspect(w / h));

  // --- sim session + views
  const pad = world.launchPad;
  const launcherPose = computeLauncherPose(pad, LAUNCHER_CONFIG);
  const menuPose = { ...launcherPose, velocity: new Vector3(), ageS: 0 };
  const { missile: missileView, launcher: launcherView } = createVehicleViews(
    vehicleModels,
    launcherPose,
    pad.heightM,
  );
  ctx.scene.add(missileView.object, missileView.debris, launcherView.object);
  const dressing = apron(ctx.scene);
  dressing.place(pad);
  const launcherOrigin = launcherView.object.position.clone();
  const setSite = (next: typeof world) => {
    site = next;
    dressing.place(site.launchPad);
    env.setWorld(site);
    launcherView.object.position.copy(launcherOrigin);
    launcherView.object.position.x += site.launchPad.x - pad.x;
    launcherView.object.position.z += site.launchPad.z - pad.z;
  };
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
  const cosmetics = createCareerCosmetics(missileView.object);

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
    surfaces.abort();
    offResize();
    presenter.dispose();
    dressing.dispose();
    waves.dispose();
    fx.dispose();
    cosmetics.dispose();
    missileView.dispose();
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
      if (benchmark.distance) {
        setSite(course);
        snapshot.position.x += course.launchPad.x - pad.x;
        snapshot.position.z += course.launchPad.z - pad.z;
      }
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
  const presentation = createFlightPresentation(() => reduce.matches);
  const distance = createArcSession(course, ui, hud.publish, presentation);
  const ringView = createRingView(ctx.scene, distance.rings);
  const scenery = createCivilianScenery(ctx.scene, course);
  const courseView = createCourseView(ctx.scene, course.targets ?? []);
  const ghost = createFlightGhost(ctx.scene, vehicleModels?.missile);
  const audio = createRunAudio(ui, settingsStore.settings, () => presentation.options.value.ambient);
  const garagePose = { ...distance.start, velocity: new Vector3(), ageS: 0 };
  const portrait = window.matchMedia('(max-width: 760px) and (orientation: portrait)');

  // --- input
  const input = createPlayerInput(root, ctx.renderer.domElement, ui, settingsStore.settings);
  const touchVisual = signal<TouchControlsVisual>({
    stick: null,
    throttleActive: false,
    throttle: 1,
  });
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

  // --- UI
  const unmountUi = mountAppShell(uiLayer, {
    presentation,
    ui,
    actions: ui,
    career: distance.view,
    hud,
    settings: {
      requestGyro: GyroSource.requestPermission,
      settings: settingsStore.settings,
      update: settingsStore.update,
      reset: settingsStore.reset,
    },
    controlsSlot: isTouchDevice
      ? createElement(TouchControls, { visual: touchVisual, zones: CONTROLS_CONFIG.touch.zones })
      : undefined,
  });

  // The workshop and preferences can be used while Three compiles. Defer the
  // scene reactions until compileAsync releases its render objects (WebGL2).
  const loading = document.getElementById('loading');
  loading?.classList.add('compact');
  canvasLayer.classList.add('preparing');
  performance.mark('highland-menu');
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  progress('Preparing lighting and effects…', 86);
  rig.updateLaunch(launcherPose, 1 / 60);
  try {
    await warmScene([fx.root, missileView.object], presenter.prepare);
  } catch (e) {
    console.warn('Preparing effects on first use', e);
  } finally {
    finishWarmup();
  }

  // --- reactions
  const disposers = [
    effect(() => {
      if (!presentation.replaying.value) return;
      // Keep the results camera independent of the replay transport.
      const eye = rig.camera.position.clone();
      const rotation = rig.camera.quaternion.clone();
      const fov = rig.camera.fov;
      fx.root.visible = false;
      missileView.debris.visible = false;
      return () => {
        fx.root.visible = true;
        missileView.debris.visible = true;
        rig.camera.position.copy(eye);
        rig.camera.quaternion.copy(rotation);
        rig.camera.fov = fov;
        rig.camera.updateProjectionMatrix();
      };
    }),
    effect(() => {
      if (ui.screen.value === 'menu') presentation.reset();
    }),
    effect(() => {
      void ui.runId.value;
      const active = ui.inSession.value;
      presentation.reset();
      setSite(active ? course : world);
      cue.reset();
      waves.reset();
      fx.reset();
      missileView.reset();
      input.resetThrottle();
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
  let flightTime = 0;
  let menuSeconds = 1 / 24;
  let clearedAtLaunch: readonly number[] = [];
  function drawReplay(sample: NonNullable<ReturnType<typeof presentation.advance>>) {
    const run = distance.run;
    const prefs = presentation.options.peek();
    const position = padArt.update(sample.position, run.angle, sample.t);
    const snapshot = { ...sample, position };
    cosmetics.update(controlStage(run.levels.controls), sample.steering, sample.damageAgeS);
    missileView.update({
      snapshot,
      replay: true,
      throttle: sample.throttle,
      engineOn: sample.throttle > 0,
      visible: true,
      timeS: sample.t,
      boosterAttached: sample.boosterAttached,
      propulsion: sample.boosterAttached ? 'booster' : sample.throttle > 0 ? 'cruise' : 'off',
    });
    flightView(rig.camera, snapshot, presentation.replayCamera.peek(), sample.t, groundForCamera);
    setTreeClearance(rig.camera, position);
    env.updateSky(prefs.time, prefs.weather, 0);
    launcherView.object.visible = dressing.update(rig.camera, graphics.tier);
    env.update(position, rig.camera);
    ringView.update(false);
    scenery.update(true, position, sample.t);
    courseView.update(true, position, sample.t, null, clearedAtLaunch);
    ghost.update(null, 0);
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
      if (event === 'launched') {
        flightTime = 0;
        audio.launch(run.position);
        cue.start('launch', run.position);
        clearedAtLaunch = distance.completedIds.peek();
        presentation.record(run.snapshot(0), 0, false, true);
      }
      if (run.phase !== 'prelaunch' && (run.phase !== 'crashed' || event === 'finished')) {
        flightTime += dt;
        presentation.record(
          run.snapshot(1),
          dt,
          event === 'finished',
          run.ageS < departureS,
          run.engineOn ? run.throttle : 0,
          run.damageAgeS,
          run.steering,
        );
      }
      audio.update(run, distance.rings.score.peek().count);
      if (event === 'launched') {
        rig.setMode('chase');
        hud.publish(run.hud());
        fx.launched({ x: site.launchPad.x, y: site.launchPad.heightM, z: site.launchPad.z });
      } else if (event === 'finished') {
        hud.publish(run.hud());
        if (run.cause !== 'outOfBounds') cue.start('impact', run.position);
        fx.crashed(run.cause, run.position, run.hit);
      }
    },
    onRender(alpha, frameS) {
      if (document.hidden) return;
      const menu = ui.screen.peek() === 'menu';
      if (menu) {
        menuSeconds += frameS;
        if (menuSeconds < 1 / 24) return;
        frameS = menuSeconds;
        menuSeconds = 0;
      }
      const replay = presentation.advance(document.hidden ? 0 : frameS);
      if (replay) {
        drawReplay(replay);
        return;
      }
      const prefs = presentation.options.peek();
      const active = ui.inSession.value;
      const fxDt = active ? distance.presentationDelta(frameS, !document.hidden) : frameS;
      effectsTimeS += fxDt;
      const run = distance.run;
      const offset = distance.shopOffset(portrait.matches);
      const playingRun = active && !offset ? run : undefined;
      const frame = playingRun?.snapshot(fxDt === 0 ? undefined : alpha);
      const pose = frame ?? (offset ? garagePose : menuPose);
      const position = padArt.update(pose.position, playingRun?.angle, frame?.ageS ?? 0);
      const snap = position === pose.position ? pose : { ...pose, position };
      cosmetics.update(
        active ? controlStage(run.levels.controls) : undefined,
        playingRun?.steering,
        playingRun?.damageAgeS,
      );
      const onPad = !playingRun || run.phase === 'prelaunch';
      const crashed = !!playingRun && run.phase === 'crashed';
      const engineOn = !!playingRun && run.engineOn;
      const throttle = playingRun?.throttle ?? 1;
      ctx.updateResolution(frameS, ui.screen.value === 'flight');
      const { propulsion, boosterAttached } = toPropulsionVisual(onPad, run.ageS < departureS, engineOn);
      missileView.update({
        snapshot: snap,
        throttle,
        engineOn,
        visible: !crashed,
        timeS: effectsTimeS,
        propulsion,
        boosterAttached,
      });
      missileView.exhaust(nozzle, exhaustDir);
      if (playingRun && frame) {
        if (playingRun.phase === 'crashed') camera.impact(playingRun.position);
        else camera.update(distance.start, snap, frame.ageS, fxDt);
      } else rig.updateLaunch(active ? distance.start : launcherPose, frameS);
      if (!onPad && !crashed && prefs.camera !== 'chase') {
        flightView(rig.camera, snap, prefs.camera, flightTime, groundForCamera);
      }
      if (menu) {
        const w = rig.camera.aspect;
        // Bring the subject forward and let the skyline breathe on wide screens.
        rig.camera.fov = w < 1 ? 53 : 34;
        rig.camera.position.y -= 2.25;
        rig.camera.lookAt(pad.x, pad.heightM + 3.3, pad.z);

        rig.camera.setViewOffset(w, 1, w < 1 ? 0 : -0.208 * w, w < 1 ? -0.035 : 0, w, 1);
      } else if (offset) {
        const w = rig.camera.aspect;
        rig.camera.setViewOffset(w, 1, w * offset[0], offset[1], w, 1);
      } else if (rig.camera.view?.enabled) rig.camera.clearViewOffset();
      launcherView.object.visible = dressing.update(rig.camera, graphics.tier);
      if (ui.screen.peek() === 'flight') audio.scene(rig.camera, snap.position, snap.velocity.length());
      const screen = ui.screen.peek();
      const moving = screen === 'flight' || screen === 'garage' || screen === 'menu';
      const sky = env.updateSky(prefs.time, prefs.weather, moving ? fxDt : 0);
      fx.setWeather(sky);
      const propBurst = fx.update(
        {
          engineOn,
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
      setTreeClearance(rig.camera, playingRun && !onPad ? snap.position : null);
      if (prefs.ambient && ui.screen.peek() === 'flight' && !crashed) {
        audio.environment(snap.velocity.length(), rainAtHeight(sky.rain, rig.camera.position.y));
      }
      env.update(snap.position, rig.camera);
      const seconds = frame?.ageS ?? 0;
      ringView.update(!!playingRun && playingRun.phase !== 'crashed');
      scenery.update(active, snap.position, seconds);
      courseView.update(
        active,
        snap.position,
        seconds,
        active ? distance.impactHit : null,
        distance.completedIds.peek(),
        fxDt,
      );
      ghost.update(playingRun && !onPad && !crashed ? distance.ghost : null, seconds);
      waves.update(
        playingRun ? snap : undefined,
        playingRun?.velocity.length() ?? 0,
        fxDt,
        playingRun?.phase === 'crashed',
        playingRun?.crossedMach,
      );
      if (playingRun && !crashed && ui.screen.value === 'flight') {
        const targets = distance.view.targets;
        const target =
          ((distance.view.followRings?.peek() || !targets.length) && distance.view.ringTarget?.peek()) ||
          targets[distance.view.selected.peek()];
        if (target) distance.marker.value = projectMarker(rig.camera, target, seconds, snap.position);
      }
      try {
        cue.apply(fxDt, reduce.matches);
        presenter.render();
      } finally {
        cue.restore();
        waves.restoreCamera();
      }

      if (active) hudPublisher.maybePublish(performance.now(), () => run.hud());
      if (isTouchDevice) {
        touchVisual.value = {
          ...input.getVisual(),
          throttle,
        };
      }
    },
  });
  progress('Preparing first frame…', 92);
  const stopDriver = startRafDriver(loop);
  if (streamed) {
    void loadOuterSurfaces(world, surfaces.signal).then(() => {
      if (!surfaces.signal.aborted) env.surfaceReady();
    });
  }
  let stopRefinement: (() => void) | undefined;
  // Leave a paint between the first usable frame and the optional artwork queue.
  let upgrade = requestAnimationFrame(() => {
    canvasLayer.classList.remove('preparing');
    upgrade = requestAnimationFrame(refine);
  });
  function refine() {
    if (surfaces.signal.aborted) return;
    releaseAssetDetails();
    if (vehicleModels && graphics.tier !== 'low') stopRefinement = refineHeroFinish(vehicleModels.missile);
  }

  return {
    dispose() {
      stopDriver();
      cancelAnimationFrame(upgrade);
      stopRefinement?.();
      document.removeEventListener('visibilitychange', hudPublisher.resetFrameRate);
      disposers.forEach((d) => d());
      unmountUi();
      input.dispose();
      audio.dispose();
      distance.dispose();
      courseView.dispose();
      ringView.dispose();
      scenery.dispose();
      ghost.dispose();
      disposeScene();
    },
  };
}

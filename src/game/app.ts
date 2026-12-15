/**
 * Composition root: wires settings, world, renderer, input, sim session, UI. Spec: docs/specs/game-composition.md
 * The only place that knows about every layer. Keep logic out of here — delegate to modules.
 */
import { effect, signal } from '@preact/signals';
import { createElement } from 'preact';
import { Vector3, Quaternion } from 'three/webgpu';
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
import { loadDistanceWorld } from './load-distance-world';
import { createSpeedEffects } from '@/render/effects/speed-effects';
import { createRunAudio } from './run-audio';
import { createArcSession } from './arc-session';
import { createFixedStepLoop } from '@/core';
import { TOMAHAWK } from '@/config/missiles';
import { LAUNCHER_CONFIG } from '@/config/launcher';
import { CONTROLS_CONFIG } from '@/config/controls';
import { getGraphicsSettings, sameGraphics, suggestQualityTier } from '@/config/graphics';
import { DEFAULT_SETTINGS } from '@/config/settings-defaults';
import { GAME_CONFIG } from '@/config/game';
import { effectsSettingsFor } from '@/config/effects';
import { TERRAIN_MATERIAL_CONFIG } from '@/config/terrain-material';
import { loadTerrainWorld } from '@/game/load-terrain';
import { GyroSource } from '@/input';
import { createPlayerInput } from './player-input';
import {
  ChaseCameraRig,
  createRenderContext,
  createRocketEffects,
  createSandboxEnvironment,
  createScenePresenter,
  loadTerrainTextures,
  createVehicleViews,
  loadVehicleModels,
  type VehicleModels,
} from '@/render';
import { mountAppShell, TouchControls, type TouchControlsVisual } from '@/ui';
import { createHudPublisher, createHudStore, createUiStateStore } from '@/game/stores';
import { createIdbSettingsStorage, createSettingsStore } from '@/game/settings';
import {
  createCrashDelay,
  createFlightSession,
  interpolateSnapshot,
  toHudPhase,
  toPropulsionVisual,
  toUiCrashCause,
} from '@/game/session';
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
async function tryLoadVehicleModels(): Promise<VehicleModels | null> {
  try {
    return await loadVehicleModels();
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
  progress('Loading aircraft and terrain…', 28);

  // --- state stores
  // first run (nothing saved): device-suggested tier — desktops start on high (renderer.md rule 9)
  const suggested = suggestQualityTier({
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    hardwareConcurrency: navigator.hardwareConcurrency,
  });
  const settingsStore = createSettingsStore(createIdbSettingsStorage(), {
    defaults: { ...DEFAULT_SETTINGS, graphicsQuality: suggested },
  });
  const worlds = loadTerrainWorld().then(async (world) => ({
    world,
    course: await loadDistanceWorld(world),
  }));
  const models = tryLoadVehicleModels();
  await settingsStore.load();
  progress('Preparing the island…', 48);
  const ui = createUiStateStore();
  const hud = createHudStore();
  const hudPublisher = createHudPublisher(hud);

  // --- world + rendering
  const initialSettings = settingsStore.settings.value;
  let graphics =
    benchmark?.graphics ??
    getGraphicsSettings(initialSettings.graphicsQuality, initialSettings.graphicsOverrides);
  const loadTextures = () => loadTerrainTextures(TERRAIN_MATERIAL_CONFIG);
  const [ctx, vehicleModels, { world, course }, terrainTextures] = await Promise.all([
    createRenderContext(canvasLayer, graphics, { powerPreference: benchmark?.powerPreference }),
    models,
    worlds,
    graphics.terrainTextures ? loadTextures() : loadTextures,
  ]);
  let site = world;
  progress('Setting up the scene…', 78);
  const env = createSandboxEnvironment(ctx.scene, world, graphics, undefined, { terrainTextures });
  const groundForCamera = (x: number, z: number): number =>
    Math.max(site.groundHeightAt(x, z), site.seaLevel);
  const rig = new ChaseCameraRig({ groundHeightAt: groundForCamera });
  rig.setViewDistance(graphics.viewDistanceM);
  const offResize = ctx.onResize((w, h) => rig.setAspect(w / h));

  // --- sim session + views
  const pad = world.launchPad;
  const session = createFlightSession({ world, pad, params: TOMAHAWK, launcher: LAUNCHER_CONFIG });
  const { missile: missileView, launcher: launcherView } = createVehicleViews(
    vehicleModels,
    session.launcherPose,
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
  const nozzle = new Vector3();
  const exhaustDir = new Vector3();
  let effectsTimeS = 0;
  const crashDelay = createCrashDelay<ReturnType<typeof toUiCrashCause>>(GAME_CONFIG.crashScreenDelayS);

  const disposeScene = () => {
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
      const snapshot = interpolateSnapshot(session.missile, 0);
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
        ...toPropulsionVisual('onLauncher', session.missile.fuelKg),
      });
      await env.ready();
      await benchmark.run(ctx, env, rig.camera, presenter);
    } finally {
      disposeScene();
    }
    // The benchmark has already released the scene.
    return { dispose: () => undefined };
  }

  progress('Preparing lighting and effects…', 86);
  rig.updateLaunch(session.launcherPose, 1 / 60);
  try {
    await warmScene([fx.root, missileView.object], presenter.prepare);
  } catch (e) {
    console.warn('Preparing effects on first use', e);
  }

  // Optional distance mode uses the same world and views. Only one session advances.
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
    launchPressed: false,
    throttle: 1,
    showLaunch: true,
  });
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;

  progress('Preparing New Shepard…', 90);
  const civil = await import('@/render/civil/flight-scene')
    .then(({ createFlightScene }) => createFlightScene(ctx))
    .catch((error: unknown) => {
      console.warn('Flight study unavailable', error);
      return undefined;
    });
  // --- UI
  const unmountUi = mountAppShell(uiLayer, {
    study: civil?.study,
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

  // The vehicle chunk and its GLB are fetched only after choosing Highland Drive.
  let drive: Awaited<ReturnType<typeof import('./drive').createDrive>> | undefined;
  const driving = () => ui.screen.value === 'drive';
  function enterDrive() {
    if (!driving()) return;
    let closed = false;
    const waiting = document.createElement('div');
    waiting.className = 'drive-wait';
    const status = document.createElement('span');
    status.textContent = 'Preparing Wind Pass…';
    const cancel = document.createElement('button');
    cancel.textContent = 'Main menu';
    cancel.onclick = ui.toMenu;
    waiting.append(status, cancel);
    root.append(waiting);
    void import('./drive')
      .then((m) =>
        closed
          ? undefined
          : m.createDrive(
              ctx.scene,
              course,
              ui,
              root,
              settingsStore.settings.peek().masterVolume * settingsStore.settings.peek().effectsVolume,
              graphics.effects,
            ),
      )
      .then((next) => {
        if (!next) return;
        if (closed) {
          next.dispose();
          return;
        }
        drive = next;
        setSite(next.world);
        dressing.update(rig.camera, graphics.tier, false);
        rig.camera.clearViewOffset();
        missileView.object.visible =
          launcherView.object.visible =
          missileView.debris.visible =
          fx.root.visible =
            false;
        ringView.update(false);
        courseView.update(false, distance.start.position, 0, null, []);
        ghost.update(null, 0);
        next.mount();
        waiting.remove();
      })
      .catch((err) => {
        if (!closed) {
          status.textContent = 'Could not load the driving course. Return to the menu and try again.';
          console.warn(err);
        }
      });
    return () => {
      closed = true;
      waiting.remove();
      drive?.dispose();
      drive = undefined;
      missileView.object.visible =
        launcherView.object.visible =
        missileView.debris.visible =
        fx.root.visible =
          true;
      setTreeClearance(rig.camera, null);
      setSite(world);
      rig.setMode('launch', true);
    };
  }

  // --- reactions
  const disposers = [
    effect(enterDrive),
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
      const active = ui.distanceMode.value;
      presentation.reset();
      setSite(active ? course : world);
      cue.reset();
      waves.reset();
      session.reset();
      fx.reset();
      missileView.reset();
      crashDelay.cancel();
      input.resetThrottle();
      rig.setMode('launch', true);
    }),
    effect(() => {
      const s = settingsStore.settings.value;
      const next = getGraphicsSettings(s.graphicsQuality, s.graphicsOverrides);
      if (!sameGraphics(next, graphics)) {
        graphics = next;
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
  const sandboxPose = { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3() };
  const departureS = 0.72;
  let flightTime = 0;
  let menuSeconds = 0;
  let clearedAtLaunch: readonly number[] = [];
  function drawReplay(sample: NonNullable<ReturnType<typeof presentation.advance>>) {
    const active = ui.distanceMode.peek();
    const run = active ? distance.run : undefined;
    const prefs = presentation.options.peek();
    const position = padArt.update(sample.position, run?.angle, sample.t);
    const snapshot = { ...sample, position };
    cosmetics.update(run ? controlStage(run.levels.controls) : undefined, sample.steering, sample.damageAgeS);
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
    setTreeClearance(rig.camera, active ? position : null);
    env.updateSky(prefs.time, prefs.weather, 0);
    launcherView.object.visible = dressing.update(rig.camera, graphics.tier);
    env.update(position, rig.camera);
    ringView.update(false);
    scenery.update(active, position, sample.t);
    courseView.update(active, position, sample.t, null, clearedAtLaunch);
    ghost.update(null, 0);
    presenter.render();
  }
  document.addEventListener('visibilitychange', hudPublisher.resetFrameRate);
  const loop = createFixedStepLoop({
    stepSeconds: GAME_CONFIG.simStepSeconds,
    maxStepsPerFrame: GAME_CONFIG.maxStepsPerFrame,
    onStep(dt) {
      if (driving()) {
        drive?.step(dt);
        return;
      }
      const controls = input.sample(dt);
      if (!controls) return;
      if (ui.distanceMode.value) {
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
          fx.crashed(run.cause, run.position, 'distance', run.hit);
        }
        return;
      }
      const events = session.step(controls, dt);
      for (const ev of events) {
        if (ev.type === 'launched') {
          audio.launch(session.missile.position);
          cue.start('launch', session.missile.position);
          flightTime = 0;
          presentation.record(interpolateSnapshot(session.missile, 0, sandboxPose), 0, false, true);
          rig.setMode('chase');
          fx.launched({ x: pad.x, y: pad.heightM, z: pad.z });
        }
        if (ev.type === 'boosterSeparated') {
          const p = session.missile.position;
          fx.boosterSeparated({ x: p.x, y: p.y, z: p.z });
        }
        if (ev.type === 'crashed') {
          audio.impact(ev.crash.position, ev.crash.cause);
          if (ev.crash.cause !== 'outOfBounds') cue.start('impact', ev.crash.position);
          fx.crashed(ev.crash.cause, ev.crash.position);
          crashDelay.start(toUiCrashCause(ev.crash.cause, session.missile.fuelKg <= 0));
        }
      }
      const state = session.missile;
      audio.engine(
        state.phase === 'boost' ? 1 : state.phase === 'flight' && state.fuelKg > 0 ? state.throttle : 0,
      );
      if (state.phase !== 'onLauncher' && (state.phase !== 'crashed' || events.length)) {
        flightTime += dt;
        presentation.record(
          interpolateSnapshot(state, 1, sandboxPose),
          dt,
          state.phase === 'crashed',
          state.phase === 'boost',
          state.fuelKg > 0 ? state.throttle : 0,
        );
      }
    },
    onRender(alpha, frameS) {
      if (driving()) {
        if (!drive || document.hidden) return;
        const dt = drive.moving ? frameS : 0;
        ctx.updateResolution(frameS, drive.moving);
        const sky = env.updateSky('auto', 'auto', dt);
        const focus = drive.draw(rig.camera, dt, sky.rain);
        effectsTimeS += dt;
        setTreeClearance(rig.camera, focus);
        env.update(focus, rig.camera);
        scenery.update(true, focus, effectsTimeS);
        presenter.render();
        return;
      }
      const menu = ui.screen.peek() === 'menu';
      if (menu) {
        if (document.hidden) return;
        if (civil) {
          civil.draw(frameS, reduce.matches);
          return;
        }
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
      const active = ui.distanceMode.value;
      const fxDt = active
        ? distance.presentationDelta(frameS, !document.hidden)
        : ui.screen.value === 'paused'
          ? 0
          : frameS;
      effectsTimeS += fxDt;
      const crashCause = active ? null : crashDelay.tick(fxDt);
      if (crashCause) ui.crash(crashCause);
      const run = active ? distance.run : undefined;
      const m = run ?? session.missile;
      const offset = distance.shopOffset(portrait.matches);
      const playingRun = offset ? undefined : run;
      const frame = playingRun?.snapshot(fxDt === 0 ? undefined : alpha);
      const pose = frame ?? (offset ? garagePose : interpolateSnapshot(session.missile, alpha));
      const position = padArt.update(pose.position, playingRun?.angle, frame?.ageS ?? 0);
      const snap = position === pose.position ? pose : { ...pose, position };
      cosmetics.update(run ? controlStage(run.levels.controls) : undefined, run?.steering, run?.damageAgeS);
      const engineOn = run
        ? run.engineOn
        : (m.phase === 'boost' || m.phase === 'flight') && session.missile.fuelKg > 0;
      const onPad = m.phase === 'prelaunch' || m.phase === 'onLauncher';
      ctx.updateResolution(
        frameS,
        !document.hidden && ui.screen.value === 'flight' && !onPad && m.phase !== 'crashed',
      );
      const { propulsion, boosterAttached } = run
        ? toPropulsionVisual(
            onPad ? 'onLauncher' : run.ageS < departureS ? 'boost' : 'flight',
            engineOn ? 1 : 0,
          )
        : toPropulsionVisual(session.missile.phase, session.missile.fuelKg);
      missileView.update({
        snapshot: snap,
        throttle: m.throttle,
        engineOn,
        visible: m.phase !== 'crashed',
        timeS: effectsTimeS,
        propulsion,
        boosterAttached,
      });
      missileView.exhaust(nozzle, exhaustDir);
      if (playingRun && frame) {
        if (playingRun.phase === 'crashed') camera.impact(playingRun.position);
        else camera.update(distance.start, snap, frame.ageS, fxDt);
      } else if (onPad) rig.updateLaunch(active ? distance.start : session.launcherPose, frameS);
      else if (m.phase !== 'crashed') rig.updateChase(snap, frameS);
      if (!onPad && m.phase !== 'crashed' && prefs.camera !== 'chase') {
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
      const propBurst = fx.update(
        { engineOn, propulsion, throttle: m.throttle, nozzle, exhaustDir, velocity: m.velocity },
        fxDt,
        rig.camera.position,
      );
      if (propBurst) audio.propBurst();
      setTreeClearance(rig.camera, playingRun && !onPad ? snap.position : null);
      const moving =
        !document.hidden &&
        (ui.screen.peek() === 'flight' || ui.screen.peek() === 'garage' || ui.screen.peek() === 'menu');
      const sky = env.updateSky(prefs.time, prefs.weather, moving ? fxDt : 0);
      if (prefs.ambient && ui.screen.peek() === 'flight' && m.phase !== 'crashed') {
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
      ghost.update(playingRun && !onPad && m.phase !== 'crashed' ? distance.ghost : null, seconds);
      waves.update(
        playingRun ? snap : undefined,
        playingRun?.velocity.length() ?? 0,
        fxDt,
        playingRun?.phase === 'crashed',
        playingRun?.crossedMach,
      );
      if (playingRun && m.phase !== 'crashed' && ui.screen.value === 'flight') {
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

      hudPublisher.maybePublish(performance.now(), () => {
        if (run) return run.hud();
        const h = session.hud();
        return { ...h, phase: toHudPhase(h.phase) };
      });
      if (isTouchDevice) {
        touchVisual.value = {
          ...input.getVisual(),
          throttle: m.throttle,
          showLaunch: m.phase === 'onLauncher',
        };
      }
    },
  });
  progress('Preparing first frame…', 92);
  const stopDriver = startRafDriver(loop);

  return {
    dispose() {
      stopDriver();
      document.removeEventListener('visibilitychange', hudPublisher.resetFrameRate);
      disposers.forEach((d) => d());
      unmountUi();
      civil?.dispose();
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

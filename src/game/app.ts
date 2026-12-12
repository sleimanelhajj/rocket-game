/**
 * Composition root: wires settings, world, renderer, input, sim session, UI. Spec: docs/specs/game-composition.md
 * The only place that knows about every layer. Keep logic out of here — delegate to modules.
 */
import { effect, signal } from '@preact/signals';
import { createElement } from 'preact';
import { Vector3 } from 'three/webgpu';
import { DistanceCamera } from '@/render/camera/distance-camera';
import { setTreeClearance } from '@/render/environment/tree-clearance';
import { createCareerCosmetics } from '@/render/missile/career-cosmetics';
import { createPadArt } from '@/render/missile/pad-art';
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

  // --- state stores
  // first run (nothing saved): device-suggested tier — desktops start on high (renderer.md rule 9)
  const suggested = suggestQualityTier({
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    hardwareConcurrency: navigator.hardwareConcurrency,
  });
  const settingsStore = createSettingsStore(createIdbSettingsStorage(), {
    defaults: { ...DEFAULT_SETTINGS, graphicsQuality: suggested },
  });
  await settingsStore.load();
  const ui = createUiStateStore();
  const hud = createHudStore();
  const hudPublisher = createHudPublisher(hud);

  // --- world + rendering
  const world = await loadTerrainWorld();
  const initialSettings = settingsStore.settings.value;
  let graphics =
    benchmark?.graphics ??
    getGraphicsSettings(initialSettings.graphicsQuality, initialSettings.graphicsOverrides);
  const [ctx, vehicleModels] = await Promise.all([
    createRenderContext(canvasLayer, graphics, { powerPreference: benchmark?.powerPreference }),
    tryLoadVehicleModels(),
  ]);
  const terrainTextures = await loadTerrainTextures(TERRAIN_MATERIAL_CONFIG);
  const env = createSandboxEnvironment(ctx.scene, world, graphics, undefined, { terrainTextures });
  const groundForCamera = (x: number, z: number): number =>
    Math.max(world.groundHeightAt(x, z), world.seaLevel);
  const rig = new ChaseCameraRig({ groundHeightAt: groundForCamera });
  rig.camera.far = graphics.viewDistanceM * GAME_CONFIG.cameraFarMultiplier;
  rig.camera.updateProjectionMatrix();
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
  const camera = new DistanceCamera(rig.camera, groundForCamera);
  const padArt = createPadArt(launcherView.object, LAUNCHER_CONFIG.elevationDeg);
  const cosmetics = createCareerCosmetics(missileView.object);

  // --- effects (flame, smoke, blasts, bloom): rocket-effects.md
  let effectsTier = effectsSettingsFor(graphics);
  missileView.setEffectsTier(effectsTier);
  const fx = createRocketEffects(ctx.scene, effectsTier);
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
      missileView.update({
        snapshot: interpolateSnapshot(session.missile, 0),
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

  // Optional distance mode uses the same world and views. Only one session advances.
  const distance = createArcSession(world, ui);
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

  // --- UI
  const unmountUi = mountAppShell(uiLayer, {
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

  // --- reactions
  const disposers = [
    effect(() => {
      void ui.runId.value;
      if (ui.distanceMode.value) hud.publish(distance.run.hud());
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
  document.addEventListener('visibilitychange', hudPublisher.resetFrameRate);
  const loop = createFixedStepLoop({
    stepSeconds: GAME_CONFIG.simStepSeconds,
    maxStepsPerFrame: GAME_CONFIG.maxStepsPerFrame,
    onStep(dt) {
      const controls = input.sample(dt);
      if (!controls) return;
      if (ui.distanceMode.value) {
        const event = distance.step(controls, dt);
        const run = distance.run;
        if (event === 'launched') {
          rig.setMode('chase');
          hud.publish(run.hud());
          fx.launched({ x: pad.x, y: pad.heightM, z: pad.z });
        } else if (event === 'finished') {
          hud.publish(run.hud());
          fx.crashed(run.cause, run.position);
        }
        return;
      }
      for (const ev of session.step(controls, dt)) {
        if (ev.type === 'launched') {
          rig.setMode('chase');
          fx.launched({ x: pad.x, y: pad.heightM, z: pad.z });
        }
        if (ev.type === 'boosterSeparated') {
          const p = session.missile.position;
          fx.boosterSeparated({ x: p.x, y: p.y, z: p.z });
        }
        if (ev.type === 'crashed') {
          fx.crashed(ev.crash.cause, ev.crash.position);
          crashDelay.start(toUiCrashCause(ev.crash.cause, session.missile.fuelKg <= 0));
        }
      }
    },
    onRender(alpha, frameS) {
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
      const pose = frame ?? interpolateSnapshot(session.missile, alpha);
      const position = padArt.update(pose.position, playingRun?.angle, frame?.ageS ?? 0);
      const snap = position === pose.position ? pose : { ...pose, position };
      cosmetics.update(run?.levels.controls, run?.steering, run?.damageAgeS);
      const engineOn = run
        ? run.engineOn
        : (m.phase === 'boost' || m.phase === 'flight') && session.missile.fuelKg > 0;
      const onPad = m.phase === 'prelaunch' || m.phase === 'onLauncher';
      const { propulsion, boosterAttached } = run
        ? toPropulsionVisual(onPad ? 'onLauncher' : 'flight', engineOn ? 1 : 0)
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
      fx.update(
        { engineOn, propulsion, throttle: m.throttle, nozzle, exhaustDir, velocity: m.velocity },
        fxDt,
      );
      if (playingRun && frame) {
        if (playingRun.phase === 'crashed') camera.impact(playingRun.position);
        else camera.update(session.launcherPose, snap, frame.ageS, fxDt);
      } else if (onPad) rig.updateLaunch(session.launcherPose, frameS);
      else if (m.phase !== 'crashed') rig.updateChase(snap, frameS);
      if (offset) {
        const w = rig.camera.aspect;
        rig.camera.setViewOffset(w, 1, w * offset[0], offset[1], w, 1);
      } else if (rig.camera.view?.enabled) rig.camera.clearViewOffset();
      setTreeClearance(rig.camera, playingRun && !onPad ? snap.position : null);
      env.update(snap.position);
      presenter.render();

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
  const stopDriver = startRafDriver(loop);

  return {
    dispose() {
      stopDriver();
      document.removeEventListener('visibilitychange', hudPublisher.resetFrameRate);
      disposers.forEach((d) => d());
      unmountUi();
      input.dispose();
      distance.dispose();
      disposeScene();
    },
  };
}

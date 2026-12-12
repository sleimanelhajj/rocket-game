/**
 * Composition root: wires settings, world, renderer, input, sim session, UI. Spec: docs/specs/game-composition.md
 * The only place that knows about every layer. Keep logic out of here — delegate to modules.
 */
import { effect, signal } from '@preact/signals';
import { createElement } from 'preact';
import { Vector3 } from 'three/webgpu';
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
      void ui.runId.value; // new run → fresh missile on the launcher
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
  let fps = 0;
  const loop = createFixedStepLoop({
    stepSeconds: GAME_CONFIG.simStepSeconds,
    maxStepsPerFrame: GAME_CONFIG.maxStepsPerFrame,
    onStep(dt) {
      const controls = input.sample(dt);
      if (!controls) return;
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
      const m = session.missile;
      const snap = interpolateSnapshot(m, alpha);
      const engineOn = (m.phase === 'boost' || m.phase === 'flight') && m.fuelKg > 0;
      const fxDt = ui.screen.value === 'paused' ? 0 : frameS;
      effectsTimeS += fxDt;
      const crashCause = crashDelay.tick(fxDt);
      if (crashCause) ui.crash(crashCause);
      const { propulsion, boosterAttached } = toPropulsionVisual(m.phase, m.fuelKg);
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
      if (m.phase === 'onLauncher') rig.updateLaunch(session.launcherPose, frameS);
      else if (m.phase !== 'crashed') rig.updateChase(snap, frameS);
      env.update(snap.position);
      presenter.render();

      if (frameS > 0) fps += (1 / frameS - fps) * GAME_CONFIG.fpsSmoothing;
      const now = performance.now();
      hudPublisher.maybePublish(now, () => {
        const h = session.hud();
        return { ...h, phase: toHudPhase(h.phase), fps };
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
      disposers.forEach((d) => d());
      unmountUi();
      input.dispose();
      disposeScene();
    },
  };
}

/** Flight-only input lifetime and UI edges. Specs: controls §9 and game-composition §2. */
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import { keyboardCodes } from '@/config/bindings';
import { CONTROLS_CONFIG } from '@/config/controls';
import {
  GamepadSource,
  GyroSource,
  InputManager,
  isButtonNavigation,
  isRangeAdjustment,
  KeyboardSource,
  MouseSource,
  TouchSource,
  type GamepadLike,
} from '@/input';
import type { UiStore } from './stores';

type PadReader = () => GamepadLike | undefined;
const DIALOG_KEYS = new Set(['Tab', 'Enter', 'NumpadEnter', 'Space']);
function browserPadReader(): PadReader {
  let unavailable = false;
  return () => {
    if (unavailable) return undefined;
    try {
      return navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard') ?? undefined;
    } catch {
      // Permissions Policy can disable this API even when getGamepads exists.
      unavailable = true;
      return undefined;
    }
  };
}

// A newly assigned button may still be down when settings closes. Wait for release before using it.
function releasedButtons(read: PadReader) {
  const blocked = new Set<number>();
  read()?.buttons.forEach((b, i) => {
    if (b.pressed || b.value > CONTROLS_CONFIG.gamepad.triggerDeadZone) blocked.add(i);
  });
  return () => {
    const pad = read();
    if (!pad) {
      blocked.clear();
      return [];
    }
    if (!blocked.size) return [pad];
    const buttons = pad.buttons.map((button, index) => {
      if (!blocked.has(index)) return button;
      if (!button.pressed && button.value <= CONTROLS_CONFIG.gamepad.triggerDeadZone) blocked.delete(index);
      return { pressed: false, value: 0 };
    });
    return [{ axes: pad.axes, buttons }];
  };
}

function flightDevices(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  s: Settings,
  read: PadReader,
  distanceMode: boolean,
) {
  const touch = new TouchSource(root, { launchEnabled: !distanceMode });
  const manager = new InputManager([
    new KeyboardSource(window, keyboardCodes(s.keyboard), { preserveRangeKeys: distanceMode }),
    new GamepadSource({
      config: { ...CONTROLS_CONFIG.gamepad, buttons: s.gamepad },
      getGamepads: releasedButtons(read),
    }),
    touch,
  ]);
  manager.setSettings({
    invertY: s.invertY,
    pitchSensitivity: s.pitchSensitivity,
    yawSensitivity: s.yawSensitivity,
    rollSensitivity: s.rollSensitivity,
    throttleMode: s.throttleMode,
  });
  if (s.mouseEnabled)
    manager.add(
      new MouseSource(window, {
        config: { ...CONTROLS_CONFIG.mouse, enabled: true, sensitivity: s.mouseSensitivity },
        isLocked: () => document.pointerLockElement === canvas,
      }),
    );
  if (s.gyroEnabled) manager.add(new GyroSource(window, { ...CONTROLS_CONFIG.gyro, enabled: true }));
  return { manager, touch };
}

export function createPlayerInput(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  ui: UiStore,
  settings: ReadonlySignal<Settings>,
  read: PadReader = browserPadReader(),
) {
  let devices: ReturnType<typeof flightDevices> | undefined;
  let throttle = CONTROLS_CONFIG.initialThrottle;
  let pauseHeld = false;
  const toggle = () => (ui.screen.value === 'flight' ? ui.pause() : ui.resume());
  function pauseKey(e: KeyboardEvent) {
    if (ui.screen.value !== 'flight' && ui.screen.value !== 'paused') return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code !== settings.value.keyboard.pause && e.code !== 'Escape') return;
    if (isButtonNavigation(e.target, e.code)) return;
    if (ui.distanceMode.value) {
      if (isRangeAdjustment(e.target, e.code)) return;
      if (ui.screen.value === 'paused' && DIALOG_KEYS.has(e.code)) return;
    }
    e.preventDefault();
    e.stopPropagation();
    toggle();
  }
  window.addEventListener('keydown', pauseKey, true);

  const release = () => {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };
  async function lock() {
    try {
      await canvas.requestPointerLock?.();
      if (ui.screen.value !== 'flight' || !settings.value.mouseEnabled) release();
    } catch {
      // A browser may deny pointer lock. Retain keyboard input and allow another click.
    }
  }

  const stop = effect(() => {
    const screen = ui.screen.value;
    if (screen !== 'paused' && screen !== 'flight') return;
    const s = settings.value;
    pauseHeld = read()?.buttons[s.gamepad.pause]?.pressed ?? false;
    if (screen !== 'flight') return;
    const active = flightDevices(root, canvas, s, read, ui.distanceMode.value);
    active.manager.resetThrottle(throttle);
    devices = active;
    if (s.mouseEnabled) canvas.addEventListener('click', lock);
    return () => {
      canvas.removeEventListener('click', lock);
      release();
      active.manager.dispose();
      devices = undefined;
    };
  });
  return {
    sample(dt: number) {
      if (ui.screen.value !== 'flight' && ui.screen.value !== 'paused') return null;
      const pressed = read()?.buttons[settings.value.gamepad.pause]?.pressed ?? false;
      const rising = pressed && !pauseHeld;
      pauseHeld = pressed;
      if (rising) {
        toggle();
        return null;
      }
      if (!devices) return null;
      const controls = devices.manager.sample(dt);
      throttle = controls.throttle;
      return controls;
    },
    resetThrottle() {
      throttle = CONTROLS_CONFIG.initialThrottle;
      devices?.manager.resetThrottle(throttle);
    },
    getVisual: () =>
      devices?.touch.getVisual() ?? { stick: null, throttleActive: false, launchPressed: false },
    dispose() {
      stop();
      window.removeEventListener('keydown', pauseKey, true);
    },
  };
}

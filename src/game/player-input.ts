/** Flight input lifetime. See controls.md. */
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import { CONTROLS_CONFIG, WASD_STEERING } from '@/config/controls';
import { GyroSource, InputManager, KeyboardSource, MouseSource, TouchSource } from '@/input';
import type { UiStore } from './stores';
import type { ControlState } from '@/core';

export function createPlayerInput(
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  ui: UiStore,
  settings: ReadonlySignal<Settings>,
  onPad: () => boolean = () => false,
  ready?: ReadonlySignal<boolean>,
  horizonControls?: (controls: ControlState) => ControlState,
) {
  let keyboard: KeyboardSource | undefined;
  let mouse: MouseSource | undefined;
  let manager: InputManager | undefined;
  let touch: TouchSource | undefined;
  let throttle = CONTROLS_CONFIG.initialThrottle;
  const stop = effect(() => {
    if (ready?.value === false || ui.screen.value !== 'flight') return;
    const s = settings.value;
    touch = new TouchSource(root);
    mouse = new MouseSource(canvas, {
      onPad,
      steer: s.steering === 'mouse',
      wheelRoll: s.mouseWheelRoll,
      sensitivity: s.mouseSensitivity,
      repeat: s.throttleMode === 'hold',
    });
    // Mouse holds generate timed steps. The touch slider always supplies an absolute value.
    manager = new InputManager([touch, mouse], {
      settings: {
        invertY: s.invertY,
        pitchSensitivity: s.pitchSensitivity,
        yawSensitivity: s.yawSensitivity,
        throttleMode: 'steps',
      },
    });
    if (s.steering === 'wasd') {
      keyboard = new KeyboardSource(window, WASD_STEERING, () => !onPad());
      manager.add(keyboard);
    }
    if (s.gyroEnabled && window.matchMedia?.('(pointer: coarse)').matches)
      manager.add(new GyroSource(window, { ...CONTROLS_CONFIG.gyro, enabled: true }));
    manager.resetThrottle(throttle);
    return () => {
      manager?.dispose();
      manager = undefined;
      touch = undefined;
      mouse = undefined;
      keyboard = undefined;
    };
  });
  return {
    sample(dt: number) {
      if (!manager) return null;
      const controls = manager.sample(dt);
      throttle = controls.throttle;
      return (mouse?.steering || keyboard?.steering) && horizonControls
        ? horizonControls(controls)
        : controls;
    },
    resetThrottle() {
      throttle = CONTROLS_CONFIG.initialThrottle;
      manager?.resetThrottle(throttle);
    },
    getVisual: () => touch?.getVisual() ?? { stick: null, throttleActive: false },
    dispose: stop,
  };
}

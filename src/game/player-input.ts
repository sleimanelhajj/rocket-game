/** Flight input lifetime. See controls.md. */
import { effect, type ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/config/settings-defaults';
import { CONTROLS_CONFIG, WASD_STEERING } from '@/config/controls';
import { GyroSource, InputManager, KeyboardSource, MouseSource, TouchSource } from '@/input';
import type { UiStore } from './stores';
import type { ControlState } from '@/core';

export function createPlayerInput(
  _root: HTMLElement,
  canvas: HTMLCanvasElement,
  ui: UiStore,
  settings: ReadonlySignal<Settings>,
  onPad: () => boolean = () => false,
  ready?: ReadonlySignal<boolean>,
  horizonControls?: (controls: ControlState) => ControlState,
  releasePayload?: () => void,
) {
  let keyboard: KeyboardSource | undefined;
  let mouse: MouseSource | undefined;
  let manager: InputManager | undefined;
  const stop = effect(() => {
    if (ready?.value === false || ui.screen.value !== 'flight') return;
    const s = settings.value;
    const release = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button === 0 && !onPad()) releasePayload?.();
    };
    if (releasePayload) canvas.addEventListener('pointerdown', release);
    const touch = new TouchSource(canvas, { onPad });
    mouse = new MouseSource(canvas, {
      onPad,
      steer: s.steering === 'mouse',
      wheelRoll: s.mouseWheelRoll,
      sensitivity: s.mouseSensitivity,
    });
    manager = new InputManager([touch, mouse], {
      settings: {
        invertY: s.invertY,
        pitchSensitivity: s.pitchSensitivity,
        yawSensitivity: s.yawSensitivity,
      },
    });
    if (s.steering === 'wasd') {
      keyboard = new KeyboardSource(window, WASD_STEERING, () => !onPad());
      manager.add(keyboard);
    }
    if (s.gyroEnabled && window.matchMedia?.('(pointer: coarse)').matches)
      manager.add(new GyroSource(window, { ...CONTROLS_CONFIG.gyro, enabled: true }));
    return () => {
      canvas.removeEventListener('pointerdown', release);
      manager?.dispose();
      manager = undefined;
      mouse = undefined;
      keyboard = undefined;
    };
  });
  return {
    sample(dt: number) {
      if (!manager) return null;
      const controls = { ...manager.sample(dt), throttle: 1 };
      return (mouse?.steering || keyboard?.steering) && horizonControls
        ? horizonControls(controls)
        : controls;
    },
    dispose: stop,
  };
}

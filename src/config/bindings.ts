/** Primary bindings and supported physical inputs. Spec: docs/specs/controls.md §9. */
export const ACTIONS = [
  'pitchUp',
  'pitchDown',
  'yawLeft',
  'yawRight',
  'rollLeft',
  'rollRight',
  'throttleUp',
  'throttleDown',
  'launch',
  'pause',
] as const;
export type Action = (typeof ACTIONS)[number];
export type KeyboardMap = Readonly<Record<Action, string>>;
export type GamepadMap = Readonly<Record<Action, number>>;

export const DEFAULT_KEYBOARD: KeyboardMap = Object.freeze({
  pitchUp: 'KeyW',
  pitchDown: 'KeyS',
  yawLeft: 'KeyA',
  yawRight: 'KeyD',
  rollLeft: 'KeyQ',
  rollRight: 'KeyE',
  throttleUp: 'KeyR',
  throttleDown: 'KeyF',
  launch: 'Space',
  pause: 'KeyP',
});
export const DEFAULT_GAMEPAD: GamepadMap = Object.freeze({
  pitchUp: 12,
  pitchDown: 13,
  yawLeft: 14,
  yawRight: 15,
  rollLeft: 2,
  rollRight: 3,
  throttleUp: 7,
  throttleDown: 6,
  launch: 0,
  pause: 9,
});

const ALIASES: Partial<Record<Action, readonly string[]>> = {
  pitchUp: ['ArrowUp'],
  pitchDown: ['ArrowDown'],
  yawLeft: ['ArrowLeft'],
  yawRight: ['ArrowRight'],
  throttleUp: ['ShiftLeft', 'ShiftRight'],
};

const NAMED_CODES = new Set([
  'Backquote',
  'Backslash',
  'BracketLeft',
  'BracketRight',
  'Comma',
  'Equal',
  'Minus',
  'Period',
  'Quote',
  'Semicolon',
  'Slash',
  'IntlBackslash',
  'IntlRo',
  'IntlYen',
  'Space',
  'Enter',
  'Tab',
  'Backspace',
  'Insert',
  'Delete',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'NumpadAdd',
  'NumpadSubtract',
  'NumpadMultiply',
  'NumpadDivide',
  'NumpadDecimal',
  'NumpadEnter',
  ...Object.values(ALIASES).flat(),
]);

export function isBindableCode(x: unknown): x is string {
  return (
    typeof x === 'string' &&
    (NAMED_CODES.has(x) || /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|F([1-9]|1[0-2]))$/.test(x))
  );
}

export function isBindableButton(x: unknown): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 16;
}

export function swapBinding<T extends string | number>(
  bindings: Readonly<Record<Action, T>>,
  action: Action,
  value: T,
): Readonly<Record<Action, T>> {
  if (value === bindings[action]) return bindings;
  const owner = ACTIONS.find((a) => bindings[a] === value);
  const result = { ...bindings, [action]: value };
  if (owner) result[owner] = bindings[action];
  return result;
}

export function keyboardCodes(map: KeyboardMap): Readonly<Record<Action, readonly string[]>> {
  const primary = new Set(Object.values(map));
  const result = {} as Record<Action, readonly string[]>;
  for (const action of ACTIONS) {
    const aliases = map[action] === DEFAULT_KEYBOARD[action] ? (ALIASES[action] ?? []) : [];
    result[action] = [map[action], ...aliases.filter((code) => !primary.has(code))];
  }
  return result;
}

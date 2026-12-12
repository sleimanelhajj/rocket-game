import {
  ACTIONS,
  DEFAULT_GAMEPAD,
  DEFAULT_KEYBOARD,
  isBindableButton,
  isBindableCode,
  keyboardCodes,
  swapBinding,
} from './bindings';

it('keeps ten unique primaries on each device, leaving B and RB free', () => {
  expect(ACTIONS).toHaveLength(10);
  expect(ACTIONS.map((a) => DEFAULT_KEYBOARD[a])).toEqual([
    'KeyW',
    'KeyS',
    'KeyA',
    'KeyD',
    'KeyQ',
    'KeyE',
    'KeyR',
    'KeyF',
    'Space',
    'KeyP',
  ]);
  expect(ACTIONS.map((a) => DEFAULT_GAMEPAD[a])).toEqual([12, 13, 14, 15, 2, 3, 7, 6, 0, 9]);
});
it('only accepts supported physical keyboard codes', () => {
  for (const code of [
    'KeyB',
    'Digit1',
    'ArrowRight',
    'Period',
    'Numpad8',
    'NumpadAdd',
    'ShiftRight',
    'F12',
    'Tab',
    'Space',
    'Enter',
  ])
    expect(isBindableCode(code)).toBe(true);
  for (const code of [
    'B',
    'Keyw',
    'KeyWW',
    'Key1',
    'DigitA',
    'Ctrl',
    'ControlLeft',
    'ControlRight',
    'AltLeft',
    'MetaRight',
    'Escape',
    'F13',
    'Shift',
    'Numpad12',
    'KeyW\n',
    {},
    null,
    1,
  ])
    expect(isBindableCode(code)).toBe(false);
});
it('restricts remapping to standard gamepad button indices', () => {
  for (const value of [0, 5, 16]) expect(isBindableButton(value)).toBe(true);
  for (const value of [-1, 17, 1.5, '0', NaN, null, undefined]) expect(isBindableButton(value)).toBe(false);
});
it('swaps displaced primaries immutably and supports unused inputs', () => {
  const keys = swapBinding(DEFAULT_KEYBOARD, 'launch', 'KeyW');
  expect(keys.pitchUp).toBe('Space');
  expect(keys.launch).toBe('KeyW');
  expect(DEFAULT_KEYBOARD.pitchUp).toBe('KeyW');
  expect(swapBinding(keys, 'launch', 'KeyB')).toEqual({ ...keys, launch: 'KeyB' });
  expect(swapBinding(DEFAULT_GAMEPAD, 'rollLeft', 0)).toEqual({ ...DEFAULT_GAMEPAD, rollLeft: 0, launch: 2 });
});
it('drops aliases on changed primaries or when any other action claims them', () => {
  const keys = { ...DEFAULT_KEYBOARD, rollLeft: 'ArrowUp', rollRight: 'ShiftLeft', pitchDown: 'KeyY' };
  const all = keyboardCodes(keys);
  expect(all.pitchUp).toEqual(['KeyW']);
  expect(all.pitchDown).toEqual(['KeyY']);
  expect(all.yawLeft).toEqual(['KeyA', 'ArrowLeft']);
  expect(all.throttleUp).toEqual(['KeyR', 'ShiftRight']);
  expect(all.rollLeft).toEqual(['ArrowUp']);
});

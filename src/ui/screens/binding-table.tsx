/** Shared bindings editor and live pause reference. Spec: screens.md §8. */
import { useLayoutEffect, useState } from 'preact/hooks';
import {
  ACTIONS,
  DEFAULT_GAMEPAD,
  DEFAULT_KEYBOARD,
  isBindableButton,
  isBindableCode,
  keyboardCodes,
  swapBinding,
  type Action,
} from '@/config/bindings';
import type { Settings } from '@/config/settings-defaults';
import { Button, IconButton, IconRestart, Modal, Stack } from '@/ui/components';

const LABEL: Record<Action, string> = {
  pitchUp: 'Pitch up',
  pitchDown: 'Pitch down',
  yawLeft: 'Yaw left',
  yawRight: 'Yaw right',
  rollLeft: 'Roll left',
  rollRight: 'Roll right',
  throttleUp: 'Throttle up',
  throttleDown: 'Throttle down',
  launch: 'Launch',
  pause: 'Pause',
};
const BUTTON_NAMES = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'Select',
  'Start',
  'L3',
  'R3',
  'D-pad ↑',
  'D-pad ↓',
  'D-pad ←',
  'D-pad →',
  'Home',
];
const KEY_NAMES: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ShiftLeft: 'L Shift',
  ShiftRight: 'R Shift',
  Backquote: '`',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Equal: '=',
  Minus: '−',
  Period: '.',
  Quote: "'",
  Semicolon: ';',
  Slash: '/',
};

export function label(value: number | string): string {
  if (typeof value === 'number') return BUTTON_NAMES[value] ?? String(value);
  return KEY_NAMES[value] ?? value.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}

interface Capture {
  action: Action;
  device: 'keyboard' | 'gamepad';
}
interface TableProps {
  settings: Settings;
  onChange?: (patch: Partial<Settings>) => void;
}

/** Sample once at entry to exclude previously held buttons. */
function pressedButtons(): number[] | null {
  try {
    const pad = Array.from(navigator.getGamepads()).find((p) => p?.connected && p.mapping === 'standard');
    return (
      pad?.buttons.flatMap((button, index) => (button.pressed && isBindableButton(index) ? [index] : [])) ??
      []
    );
  } catch {
    return null;
  }
}

function CaptureDialog({
  settings,
  action,
  device,
  close,
  onChange,
}: Capture & Required<TableProps> & { close(): void }) {
  const [warning, setWarning] = useState('');
  const [conflict, setConflict] = useState<{ value: string | number; owner: Action } | null>(null);
  const save = (value: string | number) => {
    onChange(
      typeof value === 'string'
        ? { keyboard: swapBinding(settings.keyboard, action, value) }
        : { gamepad: swapBinding(settings.gamepad, action, value) },
    );
    close();
  };
  useLayoutEffect(() => {
    const accept = (value: string | number) => {
      const keys = keyboardCodes(settings.keyboard);
      const owner = ACTIONS.find(
        (a) =>
          a !== action &&
          (typeof value === 'string' ? keys[a].includes(value) : settings.gamepad[a] === value),
      );
      if (owner) setConflict({ value, owner });
      else save(value);
    };
    const keydown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
        return;
      }
      if (device !== 'keyboard' || conflict) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (e.ctrlKey || e.altKey || e.metaKey || !isBindableCode(e.code)) {
        setWarning('Choose another key. Ctrl, Alt, Meta and browser shortcuts are reserved.');
        return;
      }
      accept(e.code);
    };
    window.addEventListener('keydown', keydown, true);
    let frame: number | undefined;
    if (device === 'gamepad' && !conflict) {
      let held: number[] | undefined;
      const poll = () => {
        const pressed = pressedButtons();
        if (!pressed) return setWarning('Gamepad access is unavailable in this browser.');
        const edge = pressed.find((b) => held && !held.includes(b));
        held = pressed;
        if (edge !== undefined) accept(edge);
        else frame = requestAnimationFrame(poll);
      };
      poll();
    }
    return () => {
      window.removeEventListener('keydown', keydown, true);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [conflict, action, device, settings]);
  const alias = conflict && settings[device][conflict.owner] !== conflict.value;
  const prompt = device === 'keyboard' ? 'Press a key' : 'Press a gamepad button';
  return (
    <Modal
      open
      title={LABEL[action]}
      onClose={close}
      showCloseButton={false}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          {conflict && <Button onClick={() => save(conflict.value)}>{alias ? 'Move' : 'Swap'}</Button>}
        </>
      }
    >
      {conflict ? (
        <div role="alert" class="controls-warning">
          {label(conflict.value)} is assigned to {LABEL[conflict.owner]}.{' '}
          {alias
            ? `Move this shortcut to ${LABEL[action]}? ${LABEL[conflict.owner]} will keep ${label(settings.keyboard[conflict.owner])}.`
            : `Swap to give ${LABEL[conflict.owner]} the current binding ${label(settings[device][action])}?`}
        </div>
      ) : (
        <Stack gap="sm">
          <strong>{prompt}</strong>
          <span class="screen-text">
            {device === 'gamepad' ? 'Use a standard controller. Release held buttons first. ' : ''}
            Escape cancels.
          </span>
          {warning && (
            <span class="controls-warning" role="alert">
              {warning}
            </span>
          )}
        </Stack>
      )}
    </Modal>
  );
}

export function BindingTable({ settings, onChange }: TableProps) {
  const [capture, setCapture] = useState<Capture | null>(null);
  const codes = keyboardCodes(settings.keyboard);
  const reset = (action: Action) =>
    onChange?.({
      keyboard: swapBinding(settings.keyboard, action, DEFAULT_KEYBOARD[action]),
      gamepad: swapBinding(settings.gamepad, action, DEFAULT_GAMEPAD[action]),
    });
  const binding = (action: Action, device: Capture['device']) => {
    const current = label(settings[device][action]);
    if (!onChange) return device === 'keyboard' ? codes[action].map(label).join(' / ') : current;
    const changed =
      settings[device][action] !== (device === 'keyboard' ? DEFAULT_KEYBOARD : DEFAULT_GAMEPAD)[action];
    return (
      <Button
        variant="secondary"
        size="sm"
        fullWidth
        class={changed ? 'binding--custom' : ''}
        aria-label={`${LABEL[action]} ${device} ${current}`}
        onClick={() => setCapture({ action, device })}
      >
        {current}
      </Button>
    );
  };
  return (
    <>
      <table class={onChange ? 'bindings bindings--edit' : 'bindings'} aria-label="Controls">
        <thead>
          <tr>
            <th scope="col">Action</th>
            <th scope="col">Keyboard</th>
            <th scope="col">Gamepad</th>
            {onChange && (
              <th scope="col">
                <span class="ui-visually-hidden">Reset</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {ACTIONS.map((action) => (
            <tr key={action}>
              <th scope="row">{LABEL[action]}</th>
              <td>{binding(action, 'keyboard')}</td>
              <td>{binding(action, 'gamepad')}</td>
              {onChange && (
                <td>
                  <IconButton
                    icon={<IconRestart />}
                    label={`Reset ${LABEL[action]}`}
                    onClick={() => reset(action)}
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {onChange && capture && (
        <CaptureDialog {...capture} settings={settings} onChange={onChange} close={() => setCapture(null)} />
      )}
    </>
  );
}

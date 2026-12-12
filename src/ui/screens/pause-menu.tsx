/** Pause menu (modal over the frozen flight). Spec: docs/specs/screens.md §2.6 */
import { Button, IconPlay, IconRestart, IconSettings, Modal, Stack } from '@/ui/components';
import { DEFAULT_SETTINGS, type Settings } from '@/config/settings-defaults';
import { BindingTable } from './binding-table';

export interface PauseMenuProps {
  readonly settings?: Settings;
  readonly onResume: () => void;
  readonly onRestart: () => void;
  readonly onSettings: () => void;
  readonly onQuit: () => void;
  readonly modeSwitch?: { readonly label: string; readonly onClick: () => void };
}

export function PauseMenu({
  onResume,
  onRestart,
  onSettings,
  onQuit,
  modeSwitch,
  settings = DEFAULT_SETTINGS,
}: PauseMenuProps) {
  return (
    <Modal open title="Paused" onClose={onResume}>
      <Stack gap="sm">
        <Button size="lg" icon={<IconPlay />} onClick={onResume} autoFocus fullWidth>
          Resume
        </Button>
        {modeSwitch && (
          <Button variant="secondary" onClick={modeSwitch.onClick} fullWidth>
            {modeSwitch.label}
          </Button>
        )}
        <Button variant="secondary" icon={<IconRestart />} onClick={onRestart} fullWidth>
          Restart
        </Button>
        <Button variant="secondary" icon={<IconSettings />} onClick={onSettings} fullWidth>
          Settings
        </Button>
        <Button variant="ghost" onClick={onQuit} fullWidth>
          Main menu
        </Button>
        <BindingTable settings={settings} />
      </Stack>
    </Modal>
  );
}

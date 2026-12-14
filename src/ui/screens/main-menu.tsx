/** Main menu. Spec: docs/specs/screens.md §2.5 */
import { Button, IconPlay, IconSettings, Screen, Stack } from '@/ui/components';
import './screens.css';

export interface MainMenuProps {
  readonly onDrive?: () => void;
  readonly onDistance?: () => void;
  readonly onPlay: () => void;
  readonly onSettings: () => void;
}

export function MainMenu({ onPlay, onSettings, onDistance, onDrive }: MainMenuProps) {
  return (
    <Screen title="Main menu" backdrop="none" class="island-menu">
      <Stack gap="xl" align="center">
        <header class="screen-title">
          <p class="screen-title__kicker">Flight sandbox　 /　 Island series</p>
          <h1 class="screen-title__name">
            Tactical <span>Missile</span> Launcher
          </h1>
        </header>
        <Stack gap="sm" class="screen-actions">
          <Button size="lg" icon={<IconPlay />} onClick={onPlay} autoFocus fullWidth>
            Play
          </Button>
          {onDistance && (
            <Button variant="secondary" size="lg" onClick={onDistance} fullWidth>
              Distance Run
            </Button>
          )}
          {onDrive && (
            <Button variant="secondary" size="lg" fullWidth onClick={onDrive}>
              Highland Drive <small class="island-badge">4×4</small>
            </Button>
          )}
          <Button size="lg" variant="secondary" icon={<IconSettings />} onClick={onSettings} fullWidth>
            Settings
          </Button>
        </Stack>
      </Stack>
    </Screen>
  );
}

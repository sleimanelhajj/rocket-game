/** Main menu. Spec: docs/specs/screens.md §2.5 */
import { Button, IconPlay, IconSettings, Screen, Stack } from '@/ui/components';
import './screens.css';

export interface MainMenuProps {
  readonly firstPlay?: () => void;
  readonly onDistance: () => void;
  readonly onSettings: () => void;
}

export function MainMenu({ onSettings, onDistance, firstPlay }: MainMenuProps) {
  return (
    <Screen title="Main menu" backdrop="none" class="island-menu">
      <Stack gap="xl" align="center">
        <header class="screen-title">
          <p class="screen-title__kicker">Island series</p>
          <h1 class="screen-title__name">
            Tactical <span>Missile</span> Launcher
          </h1>
        </header>
        <Stack gap="sm" class="screen-actions">
          <Button size="lg" icon={<IconPlay />} onClick={firstPlay ?? onDistance} autoFocus fullWidth>
            {firstPlay ? 'Play' : 'Distance Run'}
          </Button>
          {!firstPlay && (
            <Button size="lg" variant="secondary" icon={<IconSettings />} onClick={onSettings} fullWidth>
              Settings
            </Button>
          )}
        </Stack>
      </Stack>
    </Screen>
  );
}

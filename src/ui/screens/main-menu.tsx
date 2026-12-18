/** Main menu. Spec: docs/specs/screens.md §2.5 */
import { Button, IconPlay, IconSettings, Screen, Stack } from '@/ui/components';
import type { SettingsView } from '@/ui/app-shell/types';
import { SteeringChoice } from './steering-choice';
import './screens.css';

export interface MainMenuProps {
  readonly settings?: SettingsView;
  readonly firstPlay?: () => void;
  readonly onDistance: () => void;
  readonly onSettings: () => void;
}

export function MainMenu({ onSettings, onDistance, firstPlay, settings }: MainMenuProps) {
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
          {firstPlay && settings && (
            <SteeringChoice settings={settings.settings.value} onChange={settings.update} />
          )}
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

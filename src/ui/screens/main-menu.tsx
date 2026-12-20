/** Main menu. Spec: docs/specs/screens.md §2.5 */
import { Button, IconSettings, Screen, Stack } from '@/ui/components';
import type { SettingsView } from '@/ui/app-shell/types';
import { isPortalBuild } from '@/config/distribution';
import { TARGETS } from '@/config/target-course';
import { SteeringChoice } from './steering-choice';
import './screens.css';

export interface MainMenuProps {
  readonly onDesert?: () => void;
  readonly droneCompleted?: number;
  readonly settings?: SettingsView;
  readonly firstPlay?: () => void;
  readonly onSandbox?: () => void;
  readonly onDistance: () => void;
  readonly onSettings: () => void;
}

export function MainMenu({
  onDesert,
  droneCompleted,
  onSandbox,
  onSettings,
  onDistance,
  firstPlay,
  settings,
}: MainMenuProps) {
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
          <div class="campaign-choices" role="group" aria-label="Choose campaign">
            <Button
              size="lg"
              icon={
                <span class="campaign-number" aria-hidden="true">
                  01
                </span>
              }
              onClick={firstPlay ?? onDistance}
              autoFocus={!isPortalBuild()}
              fullWidth
            >
              {firstPlay ? 'Play · Rockets' : 'Distance Run'}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              fullWidth
              disabled={!onDesert}
              onClick={onDesert}
              icon={
                <span class="campaign-number" aria-hidden="true">
                  02
                </span>
              }
            >
              Drone Campaign
              {!onDesert && <small class="sandbox-lock">Defeat Voss</small>}
              {onDesert && !!droneCompleted && (
                <small class="sandbox-lock">
                  {droneCompleted} / {TARGETS.length}
                </small>
              )}
            </Button>
          </div>
          <Button
            size="lg"
            variant="secondary"
            fullWidth
            disabled={!onSandbox}
            onClick={onSandbox}
            icon={
              <svg
                class="ui-icon"
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
              >
                <path
                  d={
                    onSandbox
                      ? 'M3 21V9h7v12H3ZM10 21V3h7v18ZM17 21V12h4v9Z'
                      : 'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3m-4 4v3'
                  }
                />
              </svg>
            }
          >
            Sandbox
            {!onSandbox && <small class="sandbox-lock">Win career to unlock</small>}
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

/** Root UI overlay: switches screens from the uiState signals. Spec: docs/specs/screens.md §2.4 */
import type { ComponentChildren } from 'preact';
import { useComputed } from '@preact/signals';
import '@/ui/theme';
import { Hud, type HudView } from '@/ui/hud';
import { CrashScreen, MainMenu, PauseMenu, SettingsScreen } from '@/ui/screens';
import type { ScreenId, SettingsView, UiActions, UiStateView } from './types';

export interface AppShellProps {
  readonly ui: UiStateView;
  readonly actions: UiActions;
  readonly hud: HudView;
  readonly settings: SettingsView;
  /** Touch-control visuals from the input module, shown during flight. */
  readonly controlsSlot?: ComponentChildren;
}

const HUD_SCREENS: ReadonlySet<ScreenId> = new Set(['flight', 'paused', 'crashed']);

export function AppShell({ ui, actions, hud, settings, controlsSlot }: AppShellProps) {
  const screen = ui.screen.value;
  const units = useComputed(() => settings.settings.value.units);
  const showFps = useComputed(() => settings.settings.value.showFps);
  const showHud = HUD_SCREENS.has(screen) || (screen === 'settings' && ui.settingsReturn.value === 'paused');

  return (
    <div class="app-shell">
      {showHud && (
        <Hud
          hud={hud}
          units={units}
          showFps={showFps}
          onPause={actions.pause}
          controlsSlot={screen === 'flight' ? controlsSlot : undefined}
        />
      )}
      {screen === 'menu' && <MainMenu onPlay={actions.play} onSettings={actions.openSettings} />}
      {screen === 'paused' && (
        <PauseMenu
          settings={settings.settings.value}
          onResume={actions.resume}
          onRestart={actions.restart}
          onSettings={actions.openSettings}
          onQuit={actions.toMenu}
        />
      )}
      {screen === 'crashed' && (
        <CrashScreen cause={ui.crashCause.value} onRestart={actions.restart} onMenu={actions.toMenu} />
      )}
      {screen === 'settings' && (
        <SettingsScreen
          requestGyro={settings.requestGyro}
          settings={settings.settings}
          onChange={settings.update}
          onReset={settings.reset}
          onBack={actions.closeSettings}
        />
      )}
    </div>
  );
}

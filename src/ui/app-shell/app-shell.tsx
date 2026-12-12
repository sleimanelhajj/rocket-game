/** Root UI overlay: switches screens from the uiState signals. Spec: docs/specs/screens.md §2.4 */
import type { ComponentChildren } from 'preact';
import { batch, useComputed } from '@preact/signals';
import '@/ui/theme';
import { Hud, type HudView } from '@/ui/hud';
import { bindingLabel, CrashScreen, Garage, MainMenu, PauseMenu, SettingsScreen } from '@/ui/screens';
import type { CareerView, ScreenId, SettingsView, UiActions, UiStateView } from './types';

export interface AppShellProps {
  readonly ui: UiStateView;
  readonly actions: UiActions;
  readonly hud: HudView;
  readonly settings: SettingsView;
  readonly career?: CareerView;
  /** Touch-control visuals from the input module, shown during flight. */
  readonly controlsSlot?: ComponentChildren;
}

const HUD_SCREENS: ReadonlySet<ScreenId> = new Set(['flight', 'paused', 'crashed']);

export function AppShell({ ui, actions, hud, settings, controlsSlot, career }: AppShellProps) {
  const screen = ui.screen.value;
  const units = useComputed(() => settings.settings.value.units);
  const showFps = useComputed(() => settings.settings.value.showFps);
  const showHud = HUD_SCREENS.has(screen) || (screen === 'settings' && ui.settingsReturn.value === 'paused');
  const active = career?.active.value ? career : undefined;

  // Follow the existing pause → menu routes without showing intermediate screens.
  function leavePad() {
    batch(() => {
      actions.pause();
      actions.toMenu();
    });
  }
  function switchMode() {
    if (!career) return;
    batch(() => {
      actions.toMenu();
      if (active) actions.play();
      else career.openGarage();
    });
  }
  if (active && (screen === 'garage' || screen === 'crashed')) {
    return (
      <Garage
        view={active}
        units={units.value}
        actions={actions}
        results={screen === 'crashed'}
        overloaded={ui.crashCause.value === 'structure'}
        shockwave={ui.crashCause.value === 'shockwave'}
      />
    );
  }

  return (
    <div class="app-shell">
      {showHud && (
        <Hud
          hud={hud}
          units={units}
          showFps={showFps}
          onPause={actions.pause}
          onMainMenu={screen === 'flight' ? leavePad : undefined}
          career={active}
          launchKey={
            active && screen === 'flight' ? bindingLabel(settings.settings.value.keyboard.launch) : undefined
          }
          controlsSlot={screen === 'flight' ? controlsSlot : undefined}
        />
      )}
      {screen === 'menu' && (
        <MainMenu onDistance={career?.openGarage} onPlay={actions.play} onSettings={actions.openSettings} />
      )}
      {screen === 'paused' && (
        <PauseMenu
          settings={settings.settings.value}
          onResume={actions.resume}
          onRestart={actions.restart}
          onSettings={actions.openSettings}
          onQuit={actions.toMenu}
          modeSwitch={
            career
              ? { label: active ? 'Switch to sandbox' : 'Switch to Distance Run', onClick: switchMode }
              : undefined
          }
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

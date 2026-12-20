/** Root UI overlay: switches screens from the uiState signals. Spec: docs/specs/screens.md §2.4 */
import type { ComponentChildren } from 'preact';
import { batch, useComputed, type ReadonlySignal } from '@preact/signals';
import '@/ui/theme';
import { Hud, type HudView } from '@/ui/hud';
import { Garage, MainMenu, PauseMenu, SettingsScreen } from '@/ui/screens';
import type { CareerView, ScreenId, SettingsView, UiActions, UiStateView, PresentationView } from './types';
import { PlayModePanel } from '@/ui/screens/play-modes';
import { ReplayBar } from '@/ui/hud/flight-options';

export interface AppShellProps {
  readonly onDesert?: () => void;
  readonly firstPlay?: ReadonlySignal<boolean>;
  readonly presentation?: PresentationView;
  readonly ui: UiStateView;
  readonly actions: UiActions;
  readonly hud: HudView;
  readonly settings: SettingsView;
  readonly career: CareerView;
  /** Touch-control visuals from the input module, shown during flight. */
  readonly controlsSlot?: ComponentChildren;
}

const HUD_SCREENS: ReadonlySet<ScreenId> = new Set(['flight', 'paused']);

export function AppShell({
  onDesert,
  firstPlay,
  ui,
  actions,
  hud,
  settings,
  controlsSlot,
  career,
  presentation,
}: AppShellProps) {
  const screen = ui.screen.value;
  const units = useComputed(() => settings.settings.value.units);
  const showFps = useComputed(() => settings.settings.value.showFps);
  const showHud = HUD_SCREENS.has(screen) || (screen === 'settings' && ui.settingsReturn.value === 'paused');

  // Follow the existing pause → menu routes without showing intermediate screens.
  function leavePad() {
    batch(() => {
      actions.pause();
      actions.toMenu();
    });
  }
  const replay =
    screen === 'crashed' && presentation?.replaying.value ? <ReplayBar view={presentation} /> : null;
  if (screen === 'garage' || screen === 'crashed') {
    return (
      <>
        <div hidden={!!replay}>
          {career.mode?.value ? (
            <PlayModePanel
              view={career}
              actions={actions}
              units={units.value}
              results={screen === 'crashed'}
            />
          ) : (
            <Garage
              onDesert={
                career.sandboxUnlocked?.value && !career.drone?.value && !career.runPractice.value && onDesert
                  ? () => {
                      actions.toMenu();
                      onDesert();
                    }
                  : undefined
              }
              view={career}
              units={units.value}
              actions={actions}
              results={screen === 'crashed'}
              overloaded={ui.crashCause.value === 'structure'}
              shockwave={ui.crashCause.value === 'shockwave'}
            />
          )}
        </div>
        {replay}
      </>
    );
  }

  return (
    <div class="app-shell">
      {showHud && (
        <Hud
          presentation={screen === 'flight' ? presentation : undefined}
          hud={hud}
          units={units}
          showFps={showFps}
          onPause={actions.pause}
          onMainMenu={screen === 'flight' ? leavePad : undefined}
          career={career}
          settings={settings.settings.value}
          active={screen === 'flight'}
          controlsSlot={screen === 'flight' ? controlsSlot : undefined}
        />
      )}
      {screen === 'menu' && (
        <MainMenu
          onDesert={career.sandboxUnlocked?.value ? onDesert : undefined}
          droneCompleted={career.droneCompleted?.value}
          settings={settings}
          firstPlay={firstPlay?.value ? actions.play : undefined}
          onDistance={career.openGarage}
          onSandbox={
            career.sandboxUnlocked?.value && career.startSandbox
              ? () =>
                  batch(() => {
                    career.openGarage();
                    career.startSandbox?.();
                  })
              : undefined
          }
          onSettings={actions.openSettings}
        />
      )}
      {screen === 'paused' && (
        <PauseMenu
          settings={settings.settings.value}
          onResume={actions.resume}
          onRestart={actions.restart}
          onSettings={actions.openSettings}
          onQuit={actions.toMenu}
        />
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

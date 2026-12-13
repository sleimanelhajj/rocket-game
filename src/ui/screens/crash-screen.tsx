/** Crash / run-over screen. Spec: docs/specs/screens.md §2.7 */
import { Button, IconRestart, Panel, Screen, Stack } from '@/ui/components';
import type { CrashCause } from '@/ui/app-shell/types';
import './screens.css';

interface CrashText {
  readonly title: string;
  readonly detail: string;
}

export const CRASH_TEXT: Readonly<Record<string, CrashText>> = Object.freeze({
  terrain: { title: 'GROUND IMPACT', detail: 'The missile hit the terrain.' },
  water: { title: 'WATER IMPACT', detail: 'The missile went into the sea.' },
  fuel: { title: 'OUT OF FUEL', detail: 'Fuel ran out and the missile fell.' },
  bounds: { title: 'LEFT THE AREA', detail: 'The missile flew out of the operations area.' },
});
export const FALLBACK_CRASH_TEXT: CrashText = { title: 'MISSION FAILED', detail: 'The flight has ended.' };

export function crashText(cause: CrashCause | null): CrashText {
  return (cause !== null && CRASH_TEXT[cause]) || FALLBACK_CRASH_TEXT;
}

export interface CrashScreenProps {
  readonly onReplay?: () => void;
  readonly cause: CrashCause | null;
  readonly onRestart: () => void;
  readonly onMenu: () => void;
}

export function CrashScreen({ cause, onRestart, onMenu, onReplay }: CrashScreenProps) {
  const text = crashText(cause);
  return (
    <Screen title="Flight ended" backdrop="dim">
      <Panel title={text.title} class="screen-panel screen-panel--danger">
        <Stack gap="lg">
          <p class="screen-text">{text.detail}</p>
          <Stack gap="sm">
            <Button size="lg" icon={<IconRestart />} onClick={onRestart} autoFocus fullWidth>
              Restart
            </Button>
            {onReplay && (
              <Button variant="secondary" onClick={onReplay} fullWidth>
                Replay
              </Button>
            )}
            <Button variant="ghost" onClick={onMenu} fullWidth>
              Main menu
            </Button>
          </Stack>
        </Stack>
      </Panel>
    </Screen>
  );
}

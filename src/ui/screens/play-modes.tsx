/** Creative flights outside career. See docs/specs/play-modes.md. */
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { VEHICLES } from '@/config/career';
import {
  NEAR_ROW_M,
  FAR_ROW_M,
  LOT_COLUMNS,
  LOTS,
  SANDBOX_MODELS,
  type SandboxPiece,
} from '@/config/sandbox-layout';
import type { UnitSystem } from '@/config/settings-defaults';
import type { CareerView, UiActions } from '@/ui/app-shell/types';
import { formatDistance } from '@/ui/hud/format';
import { Button, IconBack, IconPlay, Toggle } from '@/ui/components';
import './play-modes.css';

type Props = { view: CareerView; units: UnitSystem };
type Tool = (typeof SANDBOX_MODELS)[number] | 'Erase';

const symbols: Record<Tool, string> = {
  Apartments: 'M3 21V7h18v14H3Zm5-10h1m6 0h1m-8 4h1m6 0h1m-5 6v-2h2v2',
  Shops: 'M4 12v9h16v-9M2 10l3-6h14l3 6q-3 4-5 0-2 4-5 0-3 4-5 0-2 4-5 0Zm8 11v-5h4v5',
  Tower: 'M6 21V4h12v17H6Zm4-13h4m-4 4h4m-4 4h4',
  Pinnacle: 'M12 2v4m-3 4V6h6v4m-9 11V10h12v11H6Zm4-7v4m4-4v4',
  Depot: 'M2 21V9l10-6 10 6v12H2Zm5 0V11h10v10M7 15h10',
  Tank: 'M2 15h20l-3 5H5Zm3 0 3-6h7l3 6m-4-6 8-5',
  Radar: 'M3 6l15 14Q2 23 3 6Zm8 7 7-8m-2-2q5 0 5 5M4 21l2-4',
  Barracks: 'M2 20V10l5-6h10l5 6v10H2ZM2 10h20m-10 0L7 4m0 16v-6h3v6m5-5h3',
  Erase: 'M3 15 15 3l6 6-12 12H8Zm5-5 6 6m-5 5h12',
};

function SymbolIcon({ tool }: { tool: Tool }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d={symbols[tool]} />
    </svg>
  );
}

function CityEditor({ view, units, done }: Props & { done: () => void }) {
  const [tool, select] = useState<Tool>('Apartments');
  const [history, remember] = useState<readonly (readonly SandboxPiece[])[]>([]);
  const pieces = view.layout!.value;
  const occupied = new Map(pieces.map((p) => [p.id, p.model as Tool]));
  function edit(next: readonly SandboxPiece[], undo = false) {
    if (view.setLayout?.(next)) remember(undo ? history.slice(0, -1) : [...history.slice(-99), pieces]);
  }
  return (
    <section class="city-editor" aria-label="City builder">
      <div class="city-map">
        <div class="city-range">
          <span>↑ Forward</span>
          {formatDistance(FAR_ROW_M, units)}
        </div>
        <div class="city-lots" style={{ gridTemplateColumns: 'repeat(' + LOT_COLUMNS + ',1fr)' }}>
          {LOTS.map((lot, i) => {
            const current = occupied.get(lot.id);
            const name =
              String.fromCharCode(65 + Math.floor(i / LOT_COLUMNS)) +
              ((i % LOT_COLUMNS) + 1) +
              ' · ' +
              (current ?? 'Empty');
            return (
              <button
                key={lot.id}
                aria-label={name}
                title={name}
                data-model={current}
                onClick={() => {
                  if (current === tool || (!current && tool === 'Erase')) return;
                  const next = pieces.filter((p) => p.id !== lot.id);
                  if (tool !== 'Erase') next.push({ ...lot, model: tool });
                  edit(next);
                }}
              >
                {current && <SymbolIcon tool={current} />}
              </button>
            );
          })}
        </div>
        <div class="city-range">
          <span>↓ Launcher</span>
          {formatDistance(NEAR_ROW_M, units)}
        </div>
      </div>
      <div class="city-tools">
        <strong>Build city</strong>
        <span>Pick a tool, then tap a lot.</span>
        <div class="city-palette">
          {[...SANDBOX_MODELS, 'Erase' as const].map((item) => (
            <button key={item} data-model={item} aria-pressed={tool === item} onClick={() => select(item)}>
              <SymbolIcon tool={item} />
              {item === 'Depot' ? 'Warehouse' : item}
            </button>
          ))}
        </div>
        <div class="mode-clear">
          <Button
            size="sm"
            variant="secondary"
            disabled={!history.length}
            onClick={() => edit(history[history.length - 1]!, true)}
          >
            Undo
          </Button>
          <Button size="sm" variant="ghost" disabled={!pieces.length} onClick={() => edit([])}>
            Clear lots
          </Button>
        </div>
        <Button fullWidth onClick={done}>
          Done
        </Button>
      </div>
    </section>
  );
}

export function PlayModePanel({
  view,
  units,
  actions,
  results,
  impact,
}: Props & { actions: UiActions; results: boolean; impact: ComponentChildren }) {
  const [clear, confirm] = useState(false);
  const [building, build] = useState(false);
  const vehicle = view.career.value.vehicle;
  if (building)
    return (
      <main class="garage play-mode city-overlay">
        <CityEditor view={view} units={units} done={() => build(false)} />
      </main>
    );
  return (
    <main
      class="garage play-mode"
      aria-label="Sandbox"
      onKeyDownCapture={(e) => {
        if (results && e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
      }}
    >
      <div class="garage__stage">{impact}</div>
      <section class="garage__sheet mode-sheet">
        <div class="garage__content">
          <header>
            <small>Sandbox</small>
            {view.layout && view.setLayout && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  confirm(false);
                  build(true);
                }}
              >
                Build city
              </Button>
            )}
          </header>
          <div class="mode-tools">
            <select
              aria-label="Sandbox rocket"
              value={vehicle}
              onChange={(e) => {
                view.setPracticeVehicle(Number(e.currentTarget.value));
                view.previewUpgrade?.('vehicle');
              }}
            >
              {VEHICLES.map((v, i) => (
                <option key={i} value={i}>
                  {v.name}
                </option>
              ))}
            </select>
            <Toggle
              label="Unlimited fuel"
              checked={view.unlimitedFuel.value}
              onChange={(v) => view.setUnlimitedFuel(v)}
            />
            {vehicle === 4 && (
              <Toggle
                label="Nuclear"
                checked={!!view.nuclear?.value}
                onChange={(v) => view.setNuclear?.(v)}
              />
            )}
            {clear ? (
              <div class="mode-clear">
                <Button size="sm" variant="secondary" onClick={() => confirm(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    view.startSandbox?.();
                    confirm(false);
                  }}
                >
                  Confirm reset
                </Button>
              </div>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => confirm(true)}>
                Reset damage
              </Button>
            )}
          </div>
          {results && view.replayAvailable.value && (
            <Button variant="secondary" size="sm" onClick={() => view.startReplay()}>
              Watch replay
            </Button>
          )}
        </div>
        <footer class="garage__actions">
          <Button variant="secondary" icon={<IconBack />} onClick={() => view.exitMode?.()}>
            Career
          </Button>
          <Button size="lg" icon={<IconPlay />} onClick={results ? actions.restart : actions.play}>
            {results ? 'Fly again' : 'Play'}
          </Button>
        </footer>
      </section>
    </main>
  );
}

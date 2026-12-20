import { vehiclesFor } from '@/config/career';
import { useState, useLayoutEffect } from 'preact/hooks';
import { SCOUT_ID, TARGETS, targetUnlocked } from '@/config/target-course';
import type { CareerView } from '@/ui/app-shell/types';
import type { UnitSystem } from '@/config/settings-defaults';
import { cash, formatDistance } from '@/ui/hud/format';
import './target-list.css';

export function MissionBrief({ view, units }: { view: CareerView; units: UnitSystem }) {
  const target = view.targets[view.selected.value];
  if (!target || view.practice.value) return null;
  const index = TARGETS.findIndex((t) => t.id === target.id) + 1;
  return (
    <div class="mission-brief" aria-label="Ground objective">
      <span>
        {String(index).padStart(2, '0')} / {TARGETS.length}
      </span>
      <strong>
        {target.plot ? 'Eliminate ' : ''}
        {target.name}
      </strong>
      <span>
        {formatDistance(Math.round(target.range), units)} · {cash(target.reward)}
      </span>
      {target.id === 43 && view.baseIntegrity && <small>Base health {view.baseIntegrity.value}%</small>}
    </div>
  );
}
export function TargetList({
  view,
  units,
  onPreview,
}: {
  view: CareerView;
  units: UnitSystem;
  onPreview?: () => void;
}) {
  const required = vehiclesFor(view.career.value).at(-1)!.name;
  const current = view.selected.value;
  const [district, setDistrict] = useState<number | null>(null);
  useLayoutEffect(() => () => view.previewCity?.(null), [view]);
  return (
    <section class="target-list" aria-label="Course targets">
      {view.targets.length ? (
        <p>
          Clear the current site to advance toward Marshal Voss.
          {view.practice.value && ' Practice pays no cash.'}
        </p>
      ) : (
        <p role="status">
          {view.waitingForSarmat?.value ? `Unlock ${required} to continue` : 'All targets cleared'}
        </p>
      )}
      {view.skipTo && (
        <div class="garage__skip">
          <label>
            Mission preview
            <select
              aria-label="Skip to mission"
              value={view.previewMission?.value ?? ''}
              onChange={(e) => {
                if (view.skipTo?.(Number(e.currentTarget.value))) onPreview?.();
              }}
            >
              <option value="" disabled>
                Skip to…
              </option>
              {TARGETS.map((target, i) => (
                <option key={target.id} value={target.id}>
                  {i + 1} · {target.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              if (view.skipTo?.(30)) onPreview?.();
            }}
          >
            Jump to finale
          </button>
          <small>Try any mission with a loaner {required}. Your career stays unchanged.</small>
        </div>
      )}
      {view.reviewTools !== false && !!view.cityNames?.length && (
        <div class="city-preview">
          <p>{district === null ? 'Explore the cities' : 'Preview only · Select again to return'}</p>
          {view.cityNames.map((name, i) => (
            <button
              type="button"
              key={name}
              aria-pressed={i === district}
              onClick={() => {
                const next = i === district ? null : i;
                setDistrict(next);
                view.previewCity?.(next);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {view.targets.map((t, i) => (
        <button type="button" key={t.id} aria-pressed={i === current} onClick={() => view.selectTarget(i)}>
          <span class="target-list__number">
            {String(TARGETS.findIndex((goal) => goal.id === t.id) + 1).padStart(2, '0')}
          </span>
          <span>
            <strong>
              {t.plot ? 'Eliminate ' : ''}
              {t.name}
            </strong>
            {t.plot && <small>{t.plot}</small>}
            <small>
              {!view.practice.value && !targetUnlocked(view.career.value, t) && `Requires ${required} · `}
              {t.id === 42 || t.model === 'Truck' || t.id === SCOUT_ID ? 'Moving · ' : ''}
              {formatDistance(Math.round(t.range), units)} ·{' '}
              {t.east === 0 ? 'North' : t.east < 0 ? 'West' : 'East'}
            </small>
          </span>
          <b>{cash(t.reward)}</b>
        </button>
      ))}
    </section>
  );
}

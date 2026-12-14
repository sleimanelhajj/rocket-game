import type { CareerView } from '@/ui/app-shell/types';
import type { UnitSystem } from '@/config/settings-defaults';
import { cash, formatDistance } from '@/ui/hud/format';
import './target-list.css';

export function TargetList({ view, units }: { view: CareerView; units: UnitSystem }) {
  const current = view.selected.value;
  return (
    <section class="target-list" aria-label="Course targets">
      {view.rings && (
        <aside class="ring-guide">
          <strong>◎ {view.rings.value.total} sky targets</strong>
          <div>
            Fly through gold rings to earn extra cash. Link consecutive rings for up to 3×. Each run resets
            the rings.{view.practice.value ? ' Practice pays no cash.' : ''}
          </div>
          <button type="button" aria-pressed={view.followRings?.value} onClick={view.trackRings}>
            <span class="target-list__number">◎</span>
            <span>Follow the ring route</span>
            <b>×3</b>
          </button>
        </aside>
      )}
      {view.targets.length ? (
        <p>Pick a marker to follow. Any hit counts.{view.practice.value && ' Practice pays no cash.'}</p>
      ) : (
        <p role="status">All targets cleared</p>
      )}
      {view.targets.map((t, i) => (
        <button
          type="button"
          key={t.id}
          aria-pressed={!view.followRings?.value && i === current}
          onClick={() => view.selectTarget(i)}
        >
          <span class="target-list__number">{String(t.id).padStart(2, '0')}</span>
          <span>
            <strong>{t.name}</strong>
            <small>
              {t.road ? 'Moving · ' : ''}
              {formatDistance(Math.round(t.range), units)} · {t.east < 0 ? 'West' : 'East'}
            </small>
          </span>
          <b>{cash(t.reward)}</b>
        </button>
      ))}
    </section>
  );
}

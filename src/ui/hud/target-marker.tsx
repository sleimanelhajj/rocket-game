import type { CareerView } from '@/ui/app-shell/types';
import type { UnitSystem } from '@/config/settings-defaults';
import { cash, formatDistance } from './format';
import './target-marker.css';

type MarkerView = Pick<
  CareerView,
  | 'ringTarget'
  | 'followRings'
  | 'trackRings'
  | 'selected'
  | 'targets'
  | 'selectTarget'
  | 'marker'
  | 'runPractice'
>;
export function TargetMarker({ view, units }: { view: MarkerView; units: UnitSystem }) {
  const i = view.selected.value;
  const ring = view.ringTarget?.value;
  const tracking = !!ring && (view.followRings?.value || !view.targets.length);
  const t = tracking ? ring : view.targets[i];
  if (!t) return null;
  const marker = view.marker.value;
  const step = (delta: number) => {
    const n = view.targets.length;
    if (!n) return;
    const count = ring && view.trackRings ? n + 1 : n;
    const next = ((tracking ? n : i) + delta + count) % count;
    if (next === n) view.trackRings?.();
    else view.selectTarget(next);
  };
  const arrow = marker?.direction;
  return (
    <>
      <div
        class="course-picker"
        role="group"
        aria-label="Selected target"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.preventDefault()}
      >
        <button
          type="button"
          disabled={!view.targets.length}
          aria-label="Previous target"
          onClick={() => step(-1)}
        >
          ‹
        </button>
        <span>
          <strong>
            {String(t.id).padStart(2, '0')} · {t.name}
          </strong>
          <small>
            {formatDistance(marker?.distance ?? t.range, units)}
            {!view.runPractice.value && <b> +{cash(t.reward)}</b>}
          </small>
        </span>
        <button
          type="button"
          disabled={!view.targets.length}
          aria-label="Next target"
          onClick={() => step(1)}
        >
          ›
        </button>
      </div>
      {marker && (
        <span
          class={arrow == null ? 'course-pin' : 'course-pin course-pin--edge'}
          aria-hidden="true"
          style={{ left: marker.x + '%', '--marker-y': marker.y + '%' }}
        >
          {arrow != null ? (
            <svg style={{ transform: 'rotate(' + arrow + 'rad)' }} viewBox="0 0 32 32">
              <path d="M4 3 29 16 4 29 11 16Z" />
            </svg>
          ) : (
            <svg viewBox="0 0 32 32">
              <path d="M16 2 30 16 16 30 2 16Z M16 6 6 16 16 26 26 16Z" fill-rule="evenodd" />
              <circle cx="16" cy="16" r="2.25" />
            </svg>
          )}
        </span>
      )}
    </>
  );
}

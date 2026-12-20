import { vehiclesFor } from '@/config/career';
import { missionInstruction } from '@/config/campaign-regions';
import { SCOUT_ID, TARGETS } from '@/config/target-course';
import type { CareerView } from '@/ui/app-shell/types';
import type { UnitSystem } from '@/config/settings-defaults';
import { cash, formatDistance } from './format';
import './target-marker.css';

type MarkerView = Pick<
  CareerView,
  | 'career'
  | 'nuclear'
  | 'waitingForSarmat'
  | 'baseIntegrity'
  | 'landmarkMarker'
  | 'protecting'
  | 'previewMission'
  | 'selected'
  | 'targets'
  | 'selectTarget'
  | 'marker'
  | 'runPractice'
>;
function finaleHint(view: MarkerView) {
  const { vehicle, levels, nuclearOwned } = view.career.value;
  const fleet = vehiclesFor(view.career.value);
  if (vehicle !== fleet.length - 1) return `${fleet.at(-1)!.name} required`;
  if (levels.warhead < 40) return 'Warhead 40';
  if (!nuclearOwned && !view.runPractice.value && view.previewMission?.value == null) return 'Buy Nuclear';
  if (!view.nuclear?.value) return 'Equip Nuclear';
  return 'Hit the amber zone';
}
export function TargetMarker({ view, units }: { view: MarkerView; units: UnitSystem }) {
  const i = view.selected.value;
  const t = view.targets[i];
  if (!t)
    return view.waitingForSarmat?.value ? (
      <div class="course-picker" role="status">
        <span>
          <strong>Unlock {vehiclesFor(view.career.value).at(-1)!.name}</strong>
        </span>
      </div>
    ) : null;
  const marker = view.marker.value;
  const count = view.targets.length;
  const step = (delta: number) => view.selectTarget((i + delta + count) % count);
  const arrow = marker?.direction;
  const instruction = missionInstruction(t.id, view.protecting?.value);
  const landmark = view.landmarkMarker?.value;
  const scout = t.id === SCOUT_ID;
  return (
    <>
      <div
        class="course-picker"
        role="group"
        aria-label="Selected target"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.preventDefault()}
      >
        <button type="button" disabled={count < 2} aria-label="Previous target" onClick={() => step(-1)}>
          ‹
        </button>
        <span>
          <strong>
            {String(TARGETS.findIndex((goal) => goal.id === t.id) + 1).padStart(2, '0')} · {t.name}
          </strong>
          <small>
            {formatDistance(marker?.distance ?? t.range, units)}
            {!view.runPractice.value && <b> +{cash(t.reward)}</b>}
          </small>
          {instruction && <small class="course-alert">{instruction}</small>}
          {t.id === 30 && <small class="course-alert">{finaleHint(view)}</small>}
          {t.id === 43 && view.baseIntegrity && (
            <small class="course-alert">Base health {view.baseIntegrity.value}%</small>
          )}
        </span>
        <button type="button" disabled={count < 2} aria-label="Next target" onClick={() => step(1)}>
          ›
        </button>
      </div>
      {landmark && landmark.direction === null && (
        <span class="course-protect" style={{ left: landmark.x + '%', top: landmark.y + '%' }}>
          Protect
        </span>
      )}
      {marker && (
        <span
          class={'course-pin' + (arrow != null ? ' course-pin--edge' : scout ? ' course-pin--scout' : '')}
          aria-hidden="true"
          style={{ left: marker.x + '%', '--marker-y': marker.y + '%' }}
        >
          {arrow != null ? (
            <svg style={{ transform: 'rotate(' + arrow + 'rad)' }} viewBox="0 0 32 32">
              <path d="M4 3 29 16 4 29 11 16Z" />
            </svg>
          ) : scout ? (
            <svg viewBox="0 0 32 32">
              <path d="M3 10 16 16 29 10 16 24Z" />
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

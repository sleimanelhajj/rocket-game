import { missionInstruction } from '@/config/campaign-regions';
import { TARGETS } from '@/config/target-course';
import type { CareerView } from '@/ui/app-shell/types';
import type { UnitSystem } from '@/config/settings-defaults';
import { cash, formatDistance } from './format';
import './target-marker.css';

type MarkerView = Pick<
  CareerView,
  | 'career'
  | 'nuclear'
  | 'incoming'
  | 'incomingMarker'
  | 'landmarkMarker'
  | 'protecting'
  | 'previewMission'
  | 'trackingIncoming'
  | 'trackIncoming'
  | 'selected'
  | 'targets'
  | 'selectTarget'
  | 'marker'
  | 'runPractice'
>;
function finaleHint(view: MarkerView) {
  const { vehicle, levels, nuclearOwned } = view.career.value;
  if (vehicle !== 4) return 'Sarmat required';
  if (levels.warhead < 40) return 'Warhead 40';
  if (!nuclearOwned && !view.runPractice.value && view.previewMission?.value == null) return 'Buy Nuclear';
  if (!view.nuclear?.value) return 'Equip Nuclear';
  if (levels.fuel < 40 || levels.propulsion < 40) return 'Fuel + Propulsion 40';
  return 'Hit the amber zone';
}
export function TargetMarker({ view, units }: { view: MarkerView; units: UnitSystem }) {
  const i = view.selected.value;
  const threat = view.incoming?.value;
  const tracking = threat && (view.trackingIncoming?.value || !view.targets.length);
  const t = tracking ? threat : view.targets[i];
  if (!t) return null;
  const marker = view.marker.value;
  const raid = threat && view.incomingMarker?.value;
  const n = view.targets.length;
  const count = n + (threat && view.trackIncoming ? 1 : 0);
  const step = (delta: number) => {
    const next = ((tracking ? n : i) + delta + count) % count;
    if (next === n) view.trackIncoming?.();
    else view.selectTarget(next);
  };
  const arrow = marker?.direction;
  const instruction = 'id' in t ? missionInstruction(t.id, view.protecting?.value) : '';
  const landmark = !tracking && view.landmarkMarker?.value;
  const scout = 'model' in t && t.model === 'Scout';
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
            {'id' in t
              ? String(TARGETS.findIndex((goal) => goal.id === t.id) + 1).padStart(2, '0') + ' · ' + t.name
              : t.name}
          </strong>
          <small>
            {marker || 'range' in t
              ? formatDistance(marker?.distance ?? ('range' in t ? t.range : 0), units)
              : 'Incoming'}
            {!view.runPractice.value && <b> +{cash(t.reward)}</b>}
          </small>
          {instruction && <small class="course-alert">{instruction}</small>}
          {'id' in t && t.id === 30 && <small class="course-alert">{finaleHint(view)}</small>}
          {threat && (
            <small class="course-alert">
              {threat.firing ? 'Firing' : tracking ? 'Impact' : threat.name} · {Math.ceil(threat.seconds)} s
              {threat.hull === 100 ? ' · Hull 100%' : ''}
            </small>
          )}
          {threat && threat.hull < 100 && (
            <small class="course-damage">
              {threat.hull > 0 ? 'Launcher damaged' : 'Launcher disabled'} · {Math.ceil(threat.hull)}%
            </small>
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
      {raid && (
        <span
          class={'course-pin course-pin--raid' + (raid.direction != null ? ' course-pin--edge' : '')}
          style={{ left: raid.x + '%', '--marker-y': raid.y + '%' }}
          aria-hidden="true"
        >
          {raid.direction != null ? (
            <svg style={{ transform: 'rotate(' + raid.direction + 'rad)' }} viewBox="0 0 32 32">
              <path d="M4 3 29 16 4 29 11 16Z" />
            </svg>
          ) : (
            <svg viewBox="0 0 32 32">
              <path d="M2 4 16 13 30 4 16 25Z" />
            </svg>
          )}
          <b>{formatDistance(raid.distance, units)}</b>
        </span>
      )}
      {marker && !(tracking && raid) && (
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

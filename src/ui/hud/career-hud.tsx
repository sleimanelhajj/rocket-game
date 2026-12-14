/** Spec: hud.md §8. Isolate per-frame updates from the garage and flight readouts. */
import type { CareerView } from '@/ui/app-shell/types';
import type { UnitSystem } from '@/config/settings-defaults';
import { Button, IconPlay, Slider } from '@/ui/components';
import { cash, formatDistance } from './format';

export function RunReadout({ view, units }: { view: CareerView; units: UnitSystem }) {
  return (
    <div class="hud__run" role="group" aria-label="This flight">
      <span>
        <small>Distance</small>
        {formatDistance(view.distance.value, units)}
      </span>
      {view.rings && (
        <span class="hud-rings" aria-label="Ring targets">
          <small>Rings</small>◎ {view.rings.value.count}/{view.rings.value.total}
          {view.rings.value.combo > 1 && ' ×' + view.rings.value.combo}
          {view.rings.value.bonus > 0 && !view.runPractice.value && ' +' + cash(view.rings.value.bonus)}
        </span>
      )}
      {view.runPractice.value ? (
        <strong class="hud__practice">Practice</strong>
      ) : (
        <strong>
          <small>Earned</small>+{cash(view.earned.value)}
        </strong>
      )}
    </div>
  );
}

export function LaunchPanel({
  view,
  launchKey,
  powered,
}: {
  view: CareerView;
  launchKey: string;
  powered: boolean;
}) {
  return (
    <section class="hud__launch" aria-label="Launch controls" onPointerDown={(e) => e.stopPropagation()}>
      <Slider
        label="Launch angle"
        min={0}
        max={85}
        step={1}
        value={view.angle.value}
        formatValue={(deg) => `${deg}°`}
        onChange={(angle) => view.setAngle(angle)}
      />
      <Button
        disabled={!powered}
        icon={powered ? <IconPlay /> : undefined}
        size="lg"
        onClick={() => view.launch()}
      >
        {powered ? (
          <>
            Launch <kbd>{launchKey}</kbd>
          </>
        ) : (
          'Raise throttle'
        )}
      </Button>
    </section>
  );
}

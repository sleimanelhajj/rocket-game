import { NUCLEAR_PRICE, vehiclesFor } from '@/config/career';
import { canEquip } from '@/config/finale';
import type { CareerView } from '@/ui/app-shell/types';
import { Button, Toggle } from '@/ui/components';
import { cash } from '@/ui/hud/format';

export function Payload({ view }: { view: CareerView }) {
  const profile = view.career.value;
  const fleet = vehiclesFor(profile);
  const required = fleet.at(-1)!.name;
  const final = view.targets[view.selected.value]?.id === 30;
  if (!view.setNuclear || (profile.vehicle !== fleet.length - 1 && !final)) return null;
  const unlocked = canEquip(profile);
  const purchase = !view.practice.value && !profile.nuclearOwned;
  const state = !unlocked
    ? 'locked'
    : purchase
      ? profile.cash < NUCLEAR_PRICE
        ? 'saving'
        : 'ready'
      : view.nuclear?.value
        ? 'equipped'
        : 'owned';
  return (
    <section class="garage__payload garage__purchase" data-state={state} aria-label="Final payload">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2" />
        <circle cx="24" cy="24" r="4.5" />
        {[0, 120, 240].map((angle) => (
          <path
            key={angle}
            transform={`rotate(${angle} 24 24)`}
            d="M15 8.41A18 18 0 0 1 33 8.41L27.5 17.94A7 7 0 0 0 20.5 17.94Z"
          />
        ))}
      </svg>
      {purchase ? (
        <>
          <div>
            <strong>Nuclear warhead</strong>
            <small>
              {profile.vehicle !== fleet.length - 1
                ? `Unlock ${required} first`
                : !unlocked
                  ? 'Warhead ' + profile.levels.warhead + '/40'
                  : profile.cash < NUCLEAR_PRICE
                    ? cash(NUCLEAR_PRICE - profile.cash) + ' to go'
                    : '3× blast radius'}
            </small>
          </div>
          <Button
            size="sm"
            variant={state === 'ready' ? 'primary' : 'secondary'}
            disabled={state !== 'ready'}
            aria-label={'Buy Nuclear warhead ' + cash(NUCLEAR_PRICE)}
            onClick={() => view.buyNuclear?.()}
          >
            {state === 'ready' ? 'Buy ' : ''}
            {cash(NUCLEAR_PRICE)}
          </Button>
        </>
      ) : (
        <Toggle
          label="Nuclear warhead"
          checked={!!view.nuclear?.value}
          onChange={view.setNuclear}
          disabled={!unlocked}
          description={
            !unlocked
              ? `Requires ${required} · Warhead 40`
              : view.nuclear?.value
                ? 'Equipped · 3× blast radius'
                : final
                  ? '3× blast radius'
                  : 'Equip for 3× blast radius'
          }
        />
      )}
    </section>
  );
}

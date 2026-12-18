import { NUCLEAR_PRICE } from '@/config/career';
import { canEquip, finaleReady } from '@/config/finale';
import type { CareerView } from '@/ui/app-shell/types';
import { Button, Toggle, cx } from '@/ui/components';
import { cash } from '@/ui/hud/format';

export function Payload({ view }: { view: CareerView }) {
  const profile = view.career.value;
  const final = view.targets[view.selected.value]?.id === 30;
  if (!view.setNuclear || (profile.vehicle !== 4 && !final)) return null;
  return (
    <section
      class={cx('garage__payload', canEquip(profile) && 'garage__payload--ready')}
      aria-label="Final payload"
    >
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="1.5" />
        <circle cx="24" cy="24" r="3.6" />
        {[0, 120, 240].map((angle) => (
          <path
            key={angle}
            transform={`rotate(${angle} 24 24)`}
            d="M17 9 Q24 5 31 9 L26.5 18 Q24 17 21.5 18Z"
          />
        ))}
      </svg>
      {!view.practice.value && !profile.nuclearOwned ? (
        <>
          <div>
            <strong>Nuclear warhead</strong>
            <small>
              {profile.vehicle !== 4
                ? 'Unlock Sarmat first'
                : !canEquip(profile)
                  ? 'Locked · Warhead ' + profile.levels.warhead + '/40'
                  : profile.cash < NUCLEAR_PRICE
                    ? cash(NUCLEAR_PRICE - profile.cash) + ' to go · 3× radius'
                    : '3× blast radius · Permanent'}
            </small>
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={!canEquip(profile) || profile.cash < NUCLEAR_PRICE}
            aria-label={'Buy Nuclear warhead ' + cash(NUCLEAR_PRICE)}
            onClick={() => view.buyNuclear?.()}
          >
            Buy {cash(NUCLEAR_PRICE)}
          </Button>
        </>
      ) : (
        <Toggle
          label="Nuclear warhead"
          checked={!!view.nuclear?.value}
          onChange={view.setNuclear}
          disabled={!canEquip(profile)}
          description={
            !canEquip(profile)
              ? 'Requires Sarmat · Warhead 40'
              : !view.nuclear?.value
                ? 'Equip for 3× blast radius'
                : !finaleReady(profile)
                  ? '3× radius · Finale requires Fuel and Propulsion 40'
                  : final
                    ? '3× radius · Hit the amber zone outside the shield'
                    : 'Equipped · 3× blast radius'
          }
        />
      )}
    </section>
  );
}

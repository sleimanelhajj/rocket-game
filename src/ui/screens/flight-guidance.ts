import { regionFor, missionInstruction } from '@/config/campaign-regions';
import { nextCost, nextVehicle, upgradeProgress, vehiclesFor } from '@/config/career';
import { canEquip } from '@/config/finale';
import type { CareerView } from '../app-shell/types';
import type { UnitSystem } from '@/config/settings-defaults';
import { formatDistance } from '../hud/format';
import { DEFENCE_BAND } from '@/sim/base-defence';

export function safeBands(units: UnitSystem) {
  return `Below ${formatDistance(DEFENCE_BAND.low, units)} or above ${formatDistance(DEFENCE_BAND.high, units)}`;
}

export function angleHint(view: CareerView) {
  const angle = view.angle.value;
  const goal = view.targets[view.selected.value];
  if (!goal || view.practice.value) return 'Set your angle, then launch';
  if (goal.model === 'Recon')
    return angle < 20 || angle > 35 ? 'Try 27° for the truck' : 'Set your angle, then launch';
  if (goal.model === 'Scout')
    return angle < 20 || angle > 35 ? 'Try 27° for the scout' : 'Set your angle, then launch';
  if (view.career.value.vehicle === 0 && view.career.value.best < goal.range) {
    if (angle < 34 || angle > 48) return 'Try 38° for more range';
    return 'Range angle set · steer after launch';
  }
  return angle > 65 ? 'A flatter launch covers more ground' : 'Set your angle, then launch';
}
export function workshopGuidance(view: CareerView, units: UnitSystem) {
  const target = view.targets[view.selected.value];
  const outcome = view.outcome?.value;
  const won = (view.hit.value?.id ?? 0) > 0 && outcome !== 'protect' && outcome !== 'direct';
  const profile = view.career.value;
  const fleet = vehiclesFor(profile);
  const required = fleet.at(-1)!.name;
  const region = target ? regionFor(target.id) : 'Region 5 / 5 · Fortress coast';
  const objective =
    target?.name ?? (view.waitingForSarmat?.value ? `Unlock ${required}` : 'Island campaign complete');
  const rule = target ? missionInstruction(target.id, view.protecting?.value ?? true) : '';
  const result = (message: string) => ({
    region,
    objective,
    won,
    message,
  });
  if (outcome === 'defence') return result(safeBands(units));
  if (view.practice.value) return result(rule || 'Practice · Career progress is safe');
  if (!target)
    return result(
      view.waitingForSarmat?.value
        ? `Max every track and buy ${required} to continue`
        : 'All sites cleared · Fly again with your fleet',
    );
  if (target.id === 43)
    return result(
      view.baseIntegrity?.value === 50
        ? 'One more hit to destroy the base'
        : 'Two hits or one with Warhead 40',
    );
  if (outcome === 'protect')
    return result(
      view.protecting?.value === false
        ? 'Blue building lost · Retry the marked objective'
        : 'Blue building lost · Keep the next one standing',
    );
  if (outcome === 'direct') return result('Splash damage only · Hit the marked building directly');
  if (outcome === 'shield' || view.intercepted?.value)
    return result('Intercepted · Follow the amber zone marker');
  if (outcome === 'shockwave')
    return nextCost(profile, 'structure') !== null
      ? result('Mach 1 · Upgrade Structure for protection')
      : result('Mach 1 · Unlock a shield-capable vehicle');
  if (outcome === 'outOfBounds') return result('Outside the island · Follow the target marker');
  if (outcome === 'water') return result('Water landing · Stay over the island');
  if (outcome === 'structure') return result('Overload · Use gentler turns');
  if (rule && (won || !outcome)) return result(rule);
  const next = nextVehicle(profile);
  const progress = upgradeProgress(profile);
  if (next && progress.remaining === 0)
    return result(
      profile.cash >= next.price ? '' : 'Earn $' + (next.price - profile.cash) + ' for ' + next.name,
    );
  if (target.id === 30) {
    if (profile.vehicle < fleet.length - 1) return result(`Complete every track to unlock ${required}`);
    if (!canEquip(profile)) return result('Reach Warhead 40');
    if (!profile.nuclearOwned) return result('');
    return result(view.nuclear?.value ? 'Aim for the amber zone' : 'Equip Nuclear');
  }
  const gap = Math.round(target.range - view.distance.value);
  const short = gap > 0 && !won && outcome;
  const label = short
    ? formatDistance(gap, units) + ' short'
    : won
      ? 'Next flight'
      : outcome
        ? 'Off course'
        : 'Build range';
  return result(label);
}

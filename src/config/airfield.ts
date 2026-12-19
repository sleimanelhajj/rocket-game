/** Shared campaign airfield layout in hangar-local coordinates. See target-course.md. */
export const HANGAR_ID = 7;
export const MAINTENANCE_ID = 44;
export const AIRFIELD_FOOTPRINT = [565, 155] as const;

export const AIRCRAFT_SIZE = [15, 6, 22] as const;
export type ParkedJet = {
  readonly model: 'JetA' | 'JetB';
  readonly x: number;
  readonly y: number;
  readonly z: number;
};

const hangar = [
  { model: 'JetA', x: -18, y: 0.1, z: 5 },
  { model: 'JetB', x: 18, y: 0.1, z: 5 },
] as const;
const maintenance = [{ model: 'JetB', x: 0, y: 0.1, z: 5 }] as const;

export function parkedJets(id: number): readonly ParkedJet[] {
  if (id === HANGAR_ID) return hangar;
  if (id === MAINTENANCE_ID) return maintenance;
  return [];
}

export function jetKey(id: number, jet: ParkedJet) {
  return 'jet:' + id + ':' + jet.model;
}

export function reachedJet(x: number, y: number, z: number, radius: number) {
  const [w, h, d] = AIRCRAFT_SIZE;
  return (
    radius > 0 &&
    Math.hypot(Math.max(0, Math.abs(x) - w / 2), Math.max(0, -y, y - h), Math.max(0, Math.abs(z) - d / 2)) <
      radius
  );
}

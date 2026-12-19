/** Sandbox lots and local save format. See docs/specs/play-modes.md. */
import { COURSE_PAD_Z } from './target-course';

export type SandboxPiece = { id: number; model: string; x: number; z: number };
export const SANDBOX_MODELS = [
  'Apartments',
  'Shops',
  'Tower',
  'Pinnacle',
  'Depot',
  'Tank',
  'Radar',
  'Barracks',
] as const;
export const LOT_COLUMNS = 9;
const LOT_ROWS = 7;
const SPACING = 44;
export const NEAR_ROW_M = 680;
export const FAR_ROW_M = NEAR_ROW_M + SPACING * (LOT_ROWS - 1);
export const LOTS = Array.from({ length: LOT_ROWS * LOT_COLUMNS }, (_, i) => ({
  id: 1000 + i,
  x: SPACING * ((i % LOT_COLUMNS) - Math.floor(LOT_COLUMNS / 2)),
  z: COURSE_PAD_Z - FAR_ROW_M + SPACING * Math.floor(i / LOT_COLUMNS),
}));
const KEY = 'rocket-game.sandbox.layout.v1';

export function loadLayout(): readonly SandboxPiece[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(data)) return [];
    const pieces = new Map<number, SandboxPiece>();
    for (const entry of data) {
      if (!Number.isInteger(entry?.id) || !SANDBOX_MODELS.includes(entry.model)) continue;
      const lot = LOTS[entry.id - 1000];
      if (lot) pieces.set(lot.id, { ...lot, model: entry.model });
    }
    return [...pieces.values()];
  } catch {
    return [];
  }
}

export function saveLayout(pieces: readonly SandboxPiece[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pieces.map(({ id, model }) => ({ id, model }))));
  } catch {
    // The live layout is still available for the current session.
  }
}

import { signal } from '@preact/signals';
import type { FlightReport } from '@/core/flight-history';
import { vi } from 'vitest';

export function emptyCourseView() {
  return {
    targets: [],
    canReset: signal(false),
    selected: signal(0),
    selectTarget: vi.fn(),
    marker: signal(null),
    hit: signal(null),
    targetBonus: signal(0),
    dailyBonus: signal(0),
    daily: signal({ day: 0, tier: 0, goals: [] }),
    refreshDaily: vi.fn(),
    report: signal<FlightReport | null>(null),
    replayAvailable: signal(false),
    startReplay: vi.fn(),
    ghostEnabled: signal(true),
    hasGhost: signal(false),
    setGhostEnabled: vi.fn(),
  };
}

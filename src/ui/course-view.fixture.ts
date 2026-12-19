import { signal } from '@preact/signals';
import type { FlightReport } from '@/core/flight-history';
import { vi } from 'vitest';

export function emptyCourseView() {
  return {
    targets: [],
    buyVehicle: vi.fn(() => false),
    canReset: signal(false),
    selected: signal(0),
    selectTarget: vi.fn(),
    marker: signal(null),
    hit: signal(null),
    targetBonus: signal(0),
    report: signal<FlightReport | null>(null),
    replayAvailable: signal(false),
    startReplay: vi.fn(),
  };
}

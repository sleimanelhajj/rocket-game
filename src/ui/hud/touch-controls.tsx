/**
 * Visual layer for on-screen touch controls. Input itself is read by src/input (TouchSource) from pointer
 * events on the game root; this layer is pointer-events:none. Spec: docs/specs/hud.md §touch
 */
import type { ReadonlySignal } from '@preact/signals';
import './touch-controls.css';

export interface NormalizedRect {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export interface TouchControlsVisual {
  readonly stick: { originX: number; originY: number; knobX: number; knobY: number; radius?: number } | null;
  readonly throttleActive: boolean;
  readonly launchPressed: boolean;
  /** 0..1 current throttle, shown as slider fill */
  readonly throttle: number;
  /** launch zone only before launch */
  readonly showLaunch: boolean;
}

export interface TouchControlsProps {
  readonly visual: ReadonlySignal<TouchControlsVisual>;
  readonly zones: {
    readonly stick: NormalizedRect;
    readonly throttle: NormalizedRect;
    readonly launch: NormalizedRect;
  };
}

const pct = (n: number): string => `${Math.round(n * 1000) / 10}%`;
const rectStyle = (r: NormalizedRect) => ({
  left: pct(r.x0),
  top: pct(r.y0),
  width: pct(r.x1 - r.x0),
  height: pct(r.y1 - r.y0),
});

export function TouchControls({ visual, zones }: TouchControlsProps) {
  const v = visual.value;
  return (
    <div class="touch" aria-hidden="true">
      <div class={`touch__throttle${v.throttleActive ? ' is-active' : ''}`} style={rectStyle(zones.throttle)}>
        <div class="touch__throttle-fill" style={{ height: pct(v.throttle) }} />
        <span class="touch__label">
          THR
          <br />
          {Math.round(v.throttle * 100)}%
        </span>
      </div>
      {v.showLaunch && (
        <div class={`touch__launch${v.launchPressed ? ' is-active' : ''}`} style={rectStyle(zones.launch)}>
          <span class="touch__label">LAUNCH</span>
        </div>
      )}
      {!v.stick && (
        <div class="touch__hint" style={rectStyle(zones.stick)}>
          <span>Drag</span>
        </div>
      )}
      {v.stick && (
        <div class="touch__stick">
          <div
            class="touch__stick-base"
            style={{
              left: `${v.stick.originX}px`,
              top: `${v.stick.originY}px`,
              width: 2 * (v.stick.radius ?? 60) + 'px',
              height: 2 * (v.stick.radius ?? 60) + 'px',
            }}
          />
          <div class="touch__stick-knob" style={{ left: `${v.stick.knobX}px`, top: `${v.stick.knobY}px` }} />
        </div>
      )}
    </div>
  );
}

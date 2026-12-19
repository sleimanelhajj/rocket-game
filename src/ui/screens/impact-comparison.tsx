import { useLayoutEffect, useRef } from 'preact/hooks';
import './impact-comparison.css';
export type ImpactFrames = readonly [HTMLCanvasElement, HTMLCanvasElement];
export function ImpactComparison({ frames }: { frames: ImpactFrames }) {
  const holder = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = holder.current!;
    frames[0].setAttribute('aria-label', 'Before impact');
    frames[1].setAttribute('aria-label', 'After impact');
    panel.replaceChildren(...frames);
    return () => panel.replaceChildren();
  }, [frames]);
  return <div class="site-pair" ref={holder} role="group" aria-label="Impact comparison" />;
}

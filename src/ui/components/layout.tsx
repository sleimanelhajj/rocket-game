/** Stack (vertical) and Row (horizontal) flex layout primitives. Spec: docs/specs/ui-kit.md §4 */
import type { ComponentChildren } from 'preact';
import { cx } from './cx';
import './layout.css';

export type Gap = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type Align = 'start' | 'center' | 'end' | 'stretch' | 'baseline';
export type Justify = 'start' | 'center' | 'end' | 'between';

export interface LayoutProps {
  readonly children: ComponentChildren;
  readonly gap?: Gap;
  readonly align?: Align;
  readonly justify?: Justify;
  readonly wrap?: boolean;
  readonly class?: string;
}

function layoutClass(kind: 'stack' | 'row', p: Omit<LayoutProps, 'children'>, defaultAlign: Align): string {
  return cx(
    `ui-${kind}`,
    `ui-gap--${p.gap ?? 'md'}`,
    `ui-align--${p.align ?? defaultAlign}`,
    `ui-justify--${p.justify ?? 'start'}`,
    p.wrap && 'ui-wrap',
    p.class,
  );
}

export function Stack({ children, ...p }: LayoutProps) {
  return <div class={layoutClass('stack', p, 'stretch')}>{children}</div>;
}

export function Row({ children, ...p }: LayoutProps) {
  return <div class={layoutClass('row', p, 'center')}>{children}</div>;
}

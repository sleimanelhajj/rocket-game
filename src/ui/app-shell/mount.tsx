/** Mounts the UI overlay into a DOM element. Returns an unmount function. */
import { render } from 'preact';
import { AppShell, type AppShellProps } from './app-shell';

export function mountAppShell(container: Element, props: AppShellProps): () => void {
  render(<AppShell {...props} />, container);
  return () => render(null, container);
}

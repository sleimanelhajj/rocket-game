/** Cancellable transition from the island menu. Keep the shared campaign UI mounted while a fleet loads. */
export function createChapterLoader<T extends { dispose(): void }>(root: HTMLElement, menu: HTMLElement) {
  let active: T | undefined;
  let panel: HTMLDivElement | undefined;
  function close() {
    active?.dispose();
    active = undefined;
    panel?.remove();
    panel = undefined;
    menu.inert = false;
    menu.hidden = false;
  }
  return {
    get pending() {
      return !!panel;
    },
    get active() {
      return active;
    },
    close,
    async open(load: (cancelled: () => boolean) => Promise<T>, enter?: (resource: T) => void) {
      if (panel || active) return;
      const loading = document.createElement('div');
      panel = loading;
      loading.className = 'chapter-load';
      const status = document.createElement('output');
      status.textContent = 'Loading Drone Campaign…';
      const back = document.createElement('button');
      back.textContent = 'Main menu';
      back.onclick = close;
      loading.append(status, back);
      menu.inert = true;
      menu.hidden = true;
      root.appendChild(loading);
      const cancelled = () => panel !== loading;
      try {
        const next = await load(cancelled);
        if (cancelled()) {
          next.dispose();
          return;
        }
        active = next;
        menu.hidden = false;
        menu.inert = false;
        loading.remove();
        panel = undefined;
        enter?.(next);
      } catch {
        status.textContent = 'Drone Campaign unavailable. Check your connection.';
      }
    },
  };
}

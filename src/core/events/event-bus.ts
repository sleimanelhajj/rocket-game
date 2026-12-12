/** Typed pub/sub. Spec: docs/specs/architecture.md §4 */
export type EventMap = Record<string, unknown>;
export type Unsubscribe = () => void;

export interface EventBus<E extends EventMap> {
  on<K extends keyof E>(type: K, handler: (payload: E[K]) => void): Unsubscribe;
  emit<K extends keyof E>(type: K, payload: E[K]): void;
  clear(): void;
}

export function createEventBus<E extends EventMap>(): EventBus<E> {
  const handlers = new Map<keyof E, Set<(payload: never) => void>>();
  return {
    on(type, handler) {
      let set = handlers.get(type);
      if (!set) handlers.set(type, (set = new Set()));
      set.add(handler as (payload: never) => void);
      return () => set.delete(handler as (payload: never) => void);
    },
    emit(type, payload) {
      handlers.get(type)?.forEach((h) => (h as (p: typeof payload) => void)(payload));
    },
    clear() {
      handlers.clear();
    },
  };
}

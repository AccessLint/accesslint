type CacheStore = Map<() => unknown, WeakMap<object, unknown>>;

const standalone: CacheStore = new Map();
let active: CacheStore | undefined;

export function auditCache<K extends object, V>(options: { standalone: true }): () => WeakMap<K, V>;
export function auditCache<K extends object, V>(): () => WeakMap<K, V> | undefined;
export function auditCache<K extends object, V>(options?: { standalone: true }) {
  function read() {
    const store = active ?? (options?.standalone ? standalone : undefined);
    if (!store) return;
    if (!store.has(read)) store.set(read, new WeakMap());
    return store.get(read) as WeakMap<K, V>;
  }
  return read;
}

export function clearAuditCache(read: () => unknown): void {
  (active ?? standalone).delete(read);
}

export function clearAllCaches(): void {
  (active ?? standalone).clear();
}

export function createAuditScope() {
  standalone.clear();
  const store: CacheStore = new Map();
  return function inAudit<T>(run: () => T): T {
    const previous = active;
    active = store;
    try {
      return run();
    } finally {
      active = previous;
    }
  };
}

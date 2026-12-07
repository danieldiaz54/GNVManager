interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cacheStore = new Map<string, CacheEntry<unknown>>();
const inflightStore = new Map<string, Promise<unknown>>();
let globalEpoch = 0;

export const DEFAULT_CATALOG_TTL_MS = 60 * 1000; // 60 segundos

export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_CATALOG_TTL_MS,
  forceRefresh = false,
  skipInflightShare = false
): Promise<T> {
  const now = Date.now();
  if (!forceRefresh) {
    const existing = cacheStore.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.data as T;
    }
    if (!skipInflightShare) {
      const pending = inflightStore.get(key);
      if (pending) {
        return pending as Promise<T>;
      }
    }
  }

  const startEpoch = globalEpoch;
  const promise = fetcher()
    .then((data) => {
      // Protege contra race condition: si hubo una mutación/invalidación mientras el GET viajaba, no escribir datos obsoletos
      if (startEpoch === globalEpoch) {
        cacheStore.set(key, { data, expiresAt: Date.now() + ttlMs });
      }
      return data;
    })
    .finally(() => {
      if (!skipInflightShare && inflightStore.get(key) === promise) {
        inflightStore.delete(key);
      }
    });

  if (!skipInflightShare) {
    inflightStore.set(key, promise);
  }
  return promise;
}

export function invalidateApiCache(prefix: string): void {
  globalEpoch += 1;
  for (const key of Array.from(cacheStore.keys())) {
    if (key === prefix || key.startsWith(`${prefix}:`)) {
      cacheStore.delete(key);
    }
  }
  for (const key of Array.from(inflightStore.keys())) {
    if (key === prefix || key.startsWith(`${prefix}:`)) {
      inflightStore.delete(key);
    }
  }
}

export function clearApiCache(): void {
  globalEpoch += 1;
  cacheStore.clear();
  inflightStore.clear();
}

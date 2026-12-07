interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cacheStore = new Map<string, CacheEntry<unknown>>();
const inflightStore = new Map<string, Promise<unknown>>();

export const DEFAULT_CATALOG_TTL_MS = 60 * 1000; // 60 segundos

export async function cachedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = DEFAULT_CATALOG_TTL_MS,
  forceRefresh = false
): Promise<T> {
  const now = Date.now();
  if (!forceRefresh) {
    const existing = cacheStore.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.data as T;
    }
    const pending = inflightStore.get(key);
    if (pending) {
      return pending as Promise<T>;
    }
  }

  const promise = fetcher()
    .then((data) => {
      cacheStore.set(key, { data, expiresAt: Date.now() + ttlMs });
      return data;
    })
    .finally(() => {
      inflightStore.delete(key);
    });

  inflightStore.set(key, promise);
  return promise;
}

export function invalidateApiCache(prefix: string): void {
  for (const key of cacheStore.keys()) {
    if (key === prefix || key.startsWith(`${prefix}:`)) {
      cacheStore.delete(key);
    }
  }
}

export function clearApiCache(): void {
  cacheStore.clear();
  inflightStore.clear();
}

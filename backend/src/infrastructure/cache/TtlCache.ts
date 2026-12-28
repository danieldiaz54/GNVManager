export interface TtlCacheOptions<K, V> {
  ttlMs: number;
  maxEntries?: number;
  bypassInTest?: boolean;
  onEvict?: (key: K, value: V) => void;
}

interface CacheRecord<V> {
  value: V;
  expiresAt: number;
}

/**
 * Caché TTL acotada en memoria (LRU por inserción/acceso) segura para réplicas horizontales.
 * Evita fugas de memoria acotando `maxEntries`, purga entradas vencidas perezosamente y
 * notifica cualquier expiración/expulsión vía `onEvict` para mantener índices secundarios limpios.
 */
export class TtlCache<K, V> {
  private readonly store = new Map<K, CacheRecord<V>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly bypassInTest: boolean;
  private readonly onEvict?: (key: K, value: V) => void;

  constructor(options: TtlCacheOptions<K, V>) {
    this.ttlMs = options.ttlMs;
    this.maxEntries = options.maxEntries ?? 1000;
    this.bypassInTest = options.bypassInTest ?? true;
    this.onEvict = options.onEvict;
  }

  public isEnabled(): boolean {
    return !(this.bypassInTest && process.env.VITEST);
  }

  public get(key: K): V | undefined {
    if (!this.isEnabled()) return undefined;
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      this.onEvict?.(key, entry.value);
      return undefined;
    }
    return entry.value;
  }

  public set(key: K, value: V, customTtlMs?: number): void {
    if (!this.isEnabled()) return;
    const prev = this.store.get(key);
    if (prev) {
      this.store.delete(key);
      this.onEvict?.(key, prev.value);
    } else if (this.store.size >= this.maxEntries) {
      this.evictOldest();
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + (customTtlMs ?? this.ttlMs),
    });
  }

  public delete(key: K): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;
    this.store.delete(key);
    this.onEvict?.(key, entry.value);
    return true;
  }

  public deleteMany(keys: Iterable<K>): void {
    for (const key of keys) {
      this.delete(key);
    }
  }

  public clear(): void {
    if (this.onEvict) {
      for (const [k, entry] of this.store.entries()) {
        this.onEvict(k, entry.value);
      }
    }
    this.store.clear();
  }

  public get size(): number {
    return this.store.size;
  }

  private evictOldest(): void {
    const now = Date.now();
    for (const [k, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(k);
        this.onEvict?.(k, entry.value);
      }
      if (this.store.size < this.maxEntries) return;
    }
    const oldest = this.store.entries().next().value as [K, CacheRecord<V>] | undefined;
    if (oldest) {
      this.store.delete(oldest[0]);
      this.onEvict?.(oldest[0], oldest[1].value);
    }
  }
}

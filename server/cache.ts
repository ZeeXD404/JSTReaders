import type { ProviderHealth, ProviderId } from './types';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class MemoryCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private maxEntries = 400;

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  clear(): void {
    this.store.clear();
  }
}

export const apiCache = new MemoryCache();

export function clearApiCache(): void {
  apiCache.clear();
}

// Dynamic allowlist for verified CDN hostnames (SSRF defense)
const dynamicAllowedHosts = new Set<string>();

export function registerAllowedImageHost(rawUrl: string): void {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      dynamicAllowedHosts.add(parsed.hostname.toLowerCase());
      if (dynamicAllowedHosts.size > 500) {
        const first = dynamicAllowedHosts.values().next().value;
        if (first) dynamicAllowedHosts.delete(first);
      }
    }
  } catch {
    // ignore invalid URL
  }
}

export function isDynamicHostAllowed(hostname: string): boolean {
  return dynamicAllowedHosts.has(hostname.toLowerCase());
}

const providerHealthMap = new Map<ProviderId, ProviderHealth>([
  [
    'komiku',
    {
      id: 'komiku',
      name: 'Komiku (Sub Indo)',
      status: 'healthy',
      lastSuccessAt: null,
      lastError: null,
      cooldownUntil: null,
      latencyMs: null,
    },
  ],
  [
    'mangadex',
    {
      id: 'mangadex',
      name: 'MangaDex API (ID)',
      status: 'healthy',
      lastSuccessAt: null,
      lastError: null,
      cooldownUntil: null,
      latencyMs: null,
    },
  ],
  [
    'shinigami',
    {
      id: 'shinigami',
      name: 'Shinigami (ID)',
      status: 'healthy',
      lastSuccessAt: null,
      lastError: null,
      cooldownUntil: null,
      latencyMs: null,
    },
  ],
  [
    'aquareader',
    {
      id: 'aquareader',
      name: 'AquaReader (ID)',
      status: 'healthy',
      lastSuccessAt: null,
      lastError: null,
      cooldownUntil: null,
      latencyMs: null,
    },
  ],
  [
    'custom',
    {
      id: 'custom',
      name: 'API Kustom Owner',
      status: 'healthy',
      lastSuccessAt: null,
      lastError: null,
      cooldownUntil: null,
      latencyMs: null,
    },
  ],
]);

const COOLDOWN_MS = 45_000;

export function isProviderAvailable(id: ProviderId): boolean {
  const health = providerHealthMap.get(id);
  if (!health) return false;
  if (health.cooldownUntil && Date.now() < health.cooldownUntil) {
    return false;
  }
  if (health.cooldownUntil && Date.now() >= health.cooldownUntil) {
    health.status = 'degraded';
    health.cooldownUntil = null;
  }
  return true;
}

export function recordProviderSuccess(id: ProviderId, latencyMs: number): void {
  const health = providerHealthMap.get(id);
  if (!health) return;
  health.status = 'healthy';
  health.lastSuccessAt = Date.now();
  health.lastError = null;
  health.cooldownUntil = null;
  health.latencyMs = latencyMs;
}

export function recordProviderFailure(id: ProviderId, errorMsg: string): void {
  const health = providerHealthMap.get(id);
  if (!health) return;
  health.status = 'cooldown';
  health.lastError = errorMsg.slice(0, 180);
  health.cooldownUntil = Date.now() + COOLDOWN_MS;
}

export function getAllProviderHealth(): ProviderHealth[] {
  const list: ProviderHealth[] = [];
  for (const [id, health] of providerHealthMap.entries()) {
    isProviderAvailable(id);
    list.push({ ...health });
  }
  return list;
}

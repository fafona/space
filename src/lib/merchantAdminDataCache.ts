"use client";

const CACHE_PREFIX = "faolla:merchant-admin-data-cache:v1";
const DEFAULT_MAX_AGE_MS = 2 * 60 * 60 * 1000;
const MAX_CACHE_PAYLOAD_CHARS = 1_500_000;
let legacyCacheCleared = false;

export const MERCHANT_ADMIN_DATA_CACHE_TTL_MS = 2 * 60 * 1000;

type CacheEnvelope<T> = {
  savedAt: number;
  data: T;
  version?: string | null;
};

export type MerchantAdminDataCacheSnapshot<T> = {
  data: T;
  savedAt: number;
  fresh: boolean;
  version: string | null;
};

const adminDataInFlightRequests = new Map<string, Promise<unknown>>();
const adminDataParsedEnvelopes = new Map<
  string,
  { raw: string; envelope: CacheEnvelope<unknown> }
>();

function removeCacheEntries(storage: Storage, prefix: string) {
  for (let index = storage.length - 1; index >= 0; index -= 1) {
    const key = storage.key(index);
    if (key?.startsWith(prefix)) storage.removeItem(key);
  }
}

function clearLegacyCache() {
  if (legacyCacheCleared || typeof window === "undefined") return;
  try {
    removeCacheEntries(window.localStorage, `${CACHE_PREFIX}:`);
    legacyCacheCleared = true;
  } catch {
    // Retry if the browser makes storage available later.
  }
}

function getTabStorage() {
  clearLegacyCache();
  return window.sessionStorage;
}

function normalizeCachePart(value: string) {
  return String(value ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9_.:-]/g, "_");
}

export function buildMerchantAdminDataCacheKey(kind: string, siteId: string) {
  return `${CACHE_PREFIX}:${normalizeCachePart(kind)}:${normalizeCachePart(siteId)}`;
}

export function makeMerchantAdminDataCacheKey(...parts: Array<string | number | boolean | null | undefined>) {
  return `${CACHE_PREFIX}:${parts.map((part) => normalizeCachePart(String(part ?? ""))).join(":")}`;
}

function removeMerchantAdminDataCacheEntry(key: string) {
  adminDataParsedEnvelopes.delete(key);
  if (typeof window === "undefined") return;
  try {
    getTabStorage().removeItem(key);
  } catch {
    // Ignore storage failures.
  }
}

function readMerchantAdminDataCacheEnvelope<T>(key: string): CacheEnvelope<T> | null {
  if (typeof window === "undefined" || !key) return null;
  try {
    const raw = getTabStorage().getItem(key);
    if (!raw) {
      adminDataParsedEnvelopes.delete(key);
      return null;
    }
    if (raw.length > MAX_CACHE_PAYLOAD_CHARS) {
      removeMerchantAdminDataCacheEntry(key);
      return null;
    }
    const memoized = adminDataParsedEnvelopes.get(key);
    if (memoized?.raw === raw) {
      return memoized.envelope as CacheEnvelope<T>;
    }
    const parsed = JSON.parse(raw) as Partial<CacheEnvelope<T>> | null;
    if (!parsed || typeof parsed !== "object" || parsed.data === undefined) {
      removeMerchantAdminDataCacheEntry(key);
      return null;
    }
    const envelope = parsed as CacheEnvelope<T>;
    adminDataParsedEnvelopes.set(key, {
      raw,
      envelope: envelope as CacheEnvelope<unknown>,
    });
    return envelope;
  } catch {
    adminDataParsedEnvelopes.delete(key);
    return null;
  }
}

export function readMerchantAdminDataCache<T>(key: string, maxAgeMs = DEFAULT_MAX_AGE_MS): T | null {
  const envelope = readMerchantAdminDataCacheEnvelope<T>(key);
  if (!envelope) return null;
  const savedAt = Number(envelope.savedAt ?? 0);
  if (!Number.isFinite(savedAt) || savedAt <= 0 || Date.now() - savedAt > maxAgeMs) {
    removeMerchantAdminDataCacheEntry(key);
    return null;
  }
  return envelope.data ?? null;
}

export function readMerchantAdminDataCacheSnapshot<T>(
  key: string,
  freshAgeMs = MERCHANT_ADMIN_DATA_CACHE_TTL_MS,
  maxAgeMs = DEFAULT_MAX_AGE_MS,
): MerchantAdminDataCacheSnapshot<T> | null {
  const envelope = readMerchantAdminDataCacheEnvelope<T>(key);
  if (!envelope) return null;
  const savedAt = Number(envelope.savedAt ?? 0);
  const ageMs = Date.now() - savedAt;
  if (!Number.isFinite(savedAt) || savedAt <= 0 || ageMs > maxAgeMs) {
    removeMerchantAdminDataCacheEntry(key);
    return null;
  }
  return {
    data: envelope.data,
    savedAt,
    fresh: ageMs <= freshAgeMs,
    version: typeof envelope.version === "string" && envelope.version.trim() ? envelope.version.trim() : null,
  };
}

export function readLatestMerchantAdminDataCacheSnapshot<T>(
  keys: string[],
  freshAgeMs = MERCHANT_ADMIN_DATA_CACHE_TTL_MS,
): MerchantAdminDataCacheSnapshot<T> | null {
  let latestSnapshot: MerchantAdminDataCacheSnapshot<T> | null = null;
  for (const key of keys) {
    const snapshot = readMerchantAdminDataCacheSnapshot<T>(key, freshAgeMs);
    if (snapshot && (!latestSnapshot || snapshot.savedAt > latestSnapshot.savedAt)) {
      latestSnapshot = snapshot;
    }
  }
  return latestSnapshot;
}

export function writeMerchantAdminDataCache<T>(key: string, data: T, options: { version?: string | null } = {}) {
  if (typeof window === "undefined" || !key) return;
  try {
    const envelope = {
      savedAt: Date.now(),
      data,
      version: typeof options.version === "string" && options.version.trim() ? options.version.trim() : null,
    } satisfies CacheEnvelope<T>;
    const payload = JSON.stringify(envelope);
    if (payload.length > MAX_CACHE_PAYLOAD_CHARS) {
      removeMerchantAdminDataCacheEntry(key);
      return;
    }
    getTabStorage().setItem(key, payload);
    adminDataParsedEnvelopes.set(key, {
      raw: payload,
      envelope: envelope as CacheEnvelope<unknown>,
    });
  } catch {
    // Ignore cache quota and private-mode failures.
  }
}

export function invalidateMerchantAdminDataCache(key: string) {
  adminDataInFlightRequests.delete(key);
  removeMerchantAdminDataCacheEntry(key);
}

export function invalidateMerchantAdminDataCachePrefix(prefix: string) {
  if (!prefix) return;
  for (const key of adminDataInFlightRequests.keys()) {
    if (key.startsWith(prefix)) adminDataInFlightRequests.delete(key);
  }
  for (const key of adminDataParsedEnvelopes.keys()) {
    if (key.startsWith(prefix)) adminDataParsedEnvelopes.delete(key);
  }
  if (typeof window === "undefined") return;
  try {
    removeCacheEntries(getTabStorage(), prefix);
  } catch {
    // Ignore storage failures.
  }
}

export function clearAllMerchantAdminDataCaches() {
  adminDataInFlightRequests.clear();
  adminDataParsedEnvelopes.clear();
  if (typeof window === "undefined") return;
  // An older open page may have written a persistent entry since startup.
  legacyCacheCleared = false;
  clearLegacyCache();
  try {
    removeCacheEntries(window.sessionStorage, `${CACHE_PREFIX}:`);
  } catch {
    // Storage can be blocked even in an authenticated tab.
  }
}

export async function fetchMerchantAdminDataWithCache<T>(
  key: string,
  loader: () => Promise<T>,
  options: {
    force?: boolean;
    ttlMs?: number;
    allowStaleOnError?: boolean;
    dedupe?: boolean;
    cacheVersion?: string | null | ((value: T) => string | null | undefined);
  } = {},
): Promise<T> {
  const ttlMs = options.ttlMs ?? MERCHANT_ADMIN_DATA_CACHE_TTL_MS;
  const inFlight = adminDataInFlightRequests.get(key) as Promise<T> | undefined;
  if ((options.dedupe || !options.force) && inFlight) return inFlight;
  if (!options.force) {
    const cached = readMerchantAdminDataCache<T>(key, ttlMs);
    if (cached !== null) return cached;
  }

  const stale = options.allowStaleOnError ? readMerchantAdminDataCache<T>(key) : null;
  // Only the promise currently registered for this key may reuse or save data.
  const promise = Promise.resolve().then(loader)
    .then((value) => {
      if (adminDataInFlightRequests.get(key) === promise) {
        const version =
          typeof options.cacheVersion === "function" ? options.cacheVersion(value) : options.cacheVersion;
        writeMerchantAdminDataCache(key, value, { version });
      }
      return value;
    })
    .catch((error) => {
      if (adminDataInFlightRequests.get(key) === promise && stale !== null) return stale;
      throw error;
    })
    .finally(() => {
      if (adminDataInFlightRequests.get(key) === promise) {
        adminDataInFlightRequests.delete(key);
      }
    });
  adminDataInFlightRequests.set(key, promise);
  return promise;
}

import { isSafePublicHttpUrl, sanitizePlainRecord } from './fileSecurity.ts';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface SlidingWindowRateLimiter {
  consume: (key: string, nowMs?: number) => RateLimitResult;
  reset: () => void;
}

/**
 * Parses explicit CORS allowed origins from ALLOWED_ORIGINS (comma-separated) and APP_URL.
 * Rejects wildcards (*) and invalid URLs.
 */
export function parseAllowedOrigins(
  rawAllowedOrigins?: string,
  appUrl?: string
): Set<string> {
  const origins = new Set<string>();
  const candidates = [
    ...(rawAllowedOrigins ? rawAllowedOrigins.split(',') : []),
    ...(appUrl ? [appUrl] : []),
  ];

  for (const raw of candidates) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '*') continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return origins;
}

/**
 * Validates whether an incoming request Origin header is permitted.
 * - Requests without an Origin header (same-origin navigation / non-CORS) are allowed.
 * - Same-origin requests whose Origin host matches the request Host header are allowed.
 * - Cross-origin requests must match the explicit ALLOWED_ORIGINS / APP_URL allowlist.
 */
export function isCorsOriginAllowed(
  originHeader: string | undefined,
  requestHostHeader: string | undefined,
  allowedOrigins: ReadonlySet<string>
): boolean {
  if (!originHeader) return true;
  const trimmed = originHeader.trim();
  if (!trimmed || trimmed === 'null') return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }

  if (allowedOrigins.has(parsed.origin)) {
    return true;
  }

  if (requestHostHeader) {
    const normalizedReqHost = requestHostHeader.trim().toLowerCase();
    if (parsed.host.toLowerCase() === normalizedReqHost) {
      return true;
    }
  }

  return false;
}

/**
 * Creates a bounded in-memory sliding-window rate limiter to protect API endpoints against DoS and abuse.
 */
export function createSlidingWindowRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  maxTrackedKeys?: number;
}): SlidingWindowRateLimiter {
  const windowMs = Math.max(1_000, options.windowMs);
  const maxRequests = Math.max(1, options.maxRequests);
  const maxTrackedKeys = Math.max(100, options.maxTrackedKeys ?? 5_000);
  const buckets = new Map<string, number[]>();

  function pruneStaleKeys(nowMs: number): void {
    if (buckets.size < maxTrackedKeys) return;
    const cutoff = nowMs - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const active = timestamps.filter((t) => t > cutoff);
      if (active.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, active);
      }
    }
    // Hard cap if still oversized under attack
    if (buckets.size >= maxTrackedKeys) {
      const excess = buckets.size - Math.floor(maxTrackedKeys * 0.8);
      let removed = 0;
      for (const key of buckets.keys()) {
        buckets.delete(key);
        removed += 1;
        if (removed >= excess) break;
      }
    }
  }

  return {
    consume(key: string, nowMs = Date.now()): RateLimitResult {
      const normalizedKey = (key || 'anonymous').slice(0, 160);
      pruneStaleKeys(nowMs);
      const cutoff = nowMs - windowMs;
      const existing = buckets.get(normalizedKey) ?? [];
      const active = existing.filter((t) => t > cutoff);

      if (active.length >= maxRequests) {
        const oldestActive = active[0] ?? nowMs;
        const retryAfterMs = Math.max(1_000, oldestActive + windowMs - nowMs);
        buckets.set(normalizedKey, active);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      active.push(nowMs);
      buckets.set(normalizedKey, active);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - active.length),
        retryAfterSeconds: 0,
      };
    },
    reset() {
      buckets.clear();
    },
  };
}

/**
 * Resolves a safe application link URL for outgoing digest emails.
 * Prevents SSRF/private IP links and untrusted phishing domains.
 */
export function resolveSafeDigestAppUrl(
  candidateUrl: unknown,
  configuredAppUrl?: string,
  allowedOrigins?: ReadonlySet<string>
): string | undefined {
  // Prefer server-configured APP_URL when valid and public
  if (configuredAppUrl && isSafePublicHttpUrl(configuredAppUrl, { allowHttp: false })) {
    return new URL(configuredAppUrl).origin;
  }

  if (typeof candidateUrl !== 'string' || !candidateUrl.trim()) {
    return undefined;
  }

  const trimmed = candidateUrl.trim();
  const hasExplicitAllowlist = Boolean(allowedOrigins && allowedOrigins.size > 0);
  if (
    !isSafePublicHttpUrl(trimmed, {
      allowHttp: false,
      allowedOrigins: hasExplicitAllowlist ? allowedOrigins : undefined,
    })
  ) {
    return undefined;
  }

  try {
    return new URL(trimmed).origin;
  } catch {
    return undefined;
  }
}

export function clampArray<T>(raw: unknown, maxItems: number): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, Math.max(0, maxItems)) as T[];
}

export function sanitizeBoundedRecord<T>(raw: unknown, maxEntries: number): Record<string, T> {
  return sanitizePlainRecord<T>(raw, maxEntries);
}

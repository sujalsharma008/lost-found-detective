import { NextRequest, NextResponse } from 'next/server';

interface BucketEntry {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  __lfdRateLimitStore?: Map<string, BucketEntry>;
};

const store =
  globalForRateLimit.__lfdRateLimitStore ??
  (globalForRateLimit.__lfdRateLimitStore = new Map<string, BucketEntry>());

export interface RateLimitConfig {
  /** Max requests allowed inside the sliding window. */
  limit: number;
  /** Window duration in milliseconds. */
  windowMs: number;
  /** Route bucket prefix so different endpoints don't collide. */
  keyPrefix: string;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfterSeconds: number;
}

export function getClientIdentifier(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return 'local-client';
}

export function checkRateLimit(
  clientKey: string,
  config: RateLimitConfig,
  now = Date.now()
): RateLimitResult {
  const fullKey = `${config.keyPrefix}:${clientKey}`;
  const cutoff = now - config.windowMs;
  const entry = store.get(fullKey) ?? { timestamps: [] };

  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= config.limit) {
    const oldest = entry.timestamps[0] ?? now;
    const resetAfterSeconds = Math.max(1, Math.ceil((oldest + config.windowMs - now) / 1000));
    store.set(fullKey, entry);
    return {
      allowed: false,
      remaining: 0,
      resetAfterSeconds,
    };
  }

  entry.timestamps.push(now);
  store.set(fullKey, entry);

  // Periodic cleanup to keep memory bounded
  if (store.size > 5000) {
    for (const [k, v] of store.entries()) {
      if (v.timestamps.length === 0 || v.timestamps[v.timestamps.length - 1] <= cutoff) {
        store.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, config.limit - entry.timestamps.length),
    resetAfterSeconds: Math.ceil(config.windowMs / 1000),
  };
}

export function enforceRateLimit(
  req: NextRequest,
  config: RateLimitConfig
): NextResponse | null {
  const client = getClientIdentifier(req);
  const result = checkRateLimit(client, config);
  if (!result.allowed) {
    return NextResponse.json(
      {
        error: 'Too many requests. Please wait before trying again.',
        retryAfterSeconds: result.resetAfterSeconds,
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(result.resetAfterSeconds),
          'X-RateLimit-Limit': String(config.limit),
          'X-RateLimit-Remaining': '0',
        },
      }
    );
  }
  return null;
}

export function resetRateLimitStore(): void {
  store.clear();
}

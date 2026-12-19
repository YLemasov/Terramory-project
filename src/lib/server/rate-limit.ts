import "server-only";
import { msg } from "@/i18n/msg";
import { ApiError } from "./http";

interface Bucket {
  count: number;
  resetAt: number;
}

const g = globalThis as unknown as { __rateBuckets?: Map<string, Bucket> };
const buckets = g.__rateBuckets ?? (g.__rateBuckets = new Map());

/**
 * Fixed-window, in-memory rate limiter. Good enough for a single Node
 * process (local development / a single small server). A multi-instance
 * deployment would swap this for Redis with the same interface.
 */
export function checkRateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= limit,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000),
  };
}

export const RATE_LIMITS = {
  auth: { limit: 10, windowMs: 15 * 60 * 1000 },
  register: { limit: 5, windowMs: 60 * 60 * 1000 },
  write: { limit: 60, windowMs: 60 * 1000 },
  upload: { limit: 20, windowMs: 10 * 60 * 1000 },
  geocode: { limit: 40, windowMs: 60 * 1000 },
  read: { limit: 240, windowMs: 60 * 1000 },
  report: { limit: 10, windowMs: 60 * 60 * 1000 },
  translate: { limit: 30, windowMs: 10 * 60 * 1000 },
} as const;

export function rateLimit(name: keyof typeof RATE_LIMITS, identity: string) {
  const { limit, windowMs } = RATE_LIMITS[name];
  // Development and automated tests get 10x headroom; production keeps the strict limits.
  const effective = process.env.NODE_ENV === "production" ? limit : limit * 10;
  const result = checkRateLimit(`${name}:${identity}`, effective, windowMs);
  if (!result.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      msg("errors.rateLimited"),
      undefined,
      { "Retry-After": String(result.retryAfterSec) },
    );
  }
}

/** Test helper. */
export function resetRateLimits() {
  buckets.clear();
}

// ponytail: in-memory fixed-window limiter; swap for Redis when running multiple instances.
const WINDOW_MS = 1000;
const MAX_REQUESTS_PER_WINDOW = 10;

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function checkLimit(key: string, nowMs = Date.now()): boolean {
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) {
      if (b.resetAt <= nowMs) buckets.delete(k);
    }
  }

  const current = buckets.get(key);
  if (!current || current.resetAt <= nowMs) {
    buckets.set(key, { count: 1, resetAt: nowMs + WINDOW_MS });
    return true;
  }

  if (current.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }

  current.count++;
  return true;
}

export function resetRateLimits(): void {
  buckets.clear();
}

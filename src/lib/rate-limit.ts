import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
const redis = redisUrl?.startsWith('https://') && redisToken
  ? new Redis({ url: redisUrl, token: redisToken })
  : null;
const limiters = new Map<string, Ratelimit>();

type RateWindow = `${number} ${'s' | 'm' | 'h' | 'd'}`;

function getRateLimiter(name: string, requests: number, window: RateWindow) {
  if (!redis) return null;
  if (!limiters.has(name)) limiters.set(name, new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(requests, window),
    timeout: 2500,
    prefix: `maison:${name}`
  }));
  return limiters.get(name)!;
}

export async function enforceRateLimit(
  name: string, identifier: string, requests = 20, window: RateWindow = '1 m'
): Promise<{ success: boolean; remaining: number; unavailable?: boolean }> {
  const limiter = getRateLimiter(name, requests, window);
  if (!limiter) {
    // Never silently bypass a critical control in production. Local development stays usable without Redis.
    if (process.env.NODE_ENV === 'production') return { success: false, remaining: 0, unavailable: true };
    return { success: true, remaining: requests };
  }
  try {
    const result = await limiter.limit(identifier);
    if (result.reason !== 'timeout') return result;
  } catch {
    // Upstash errors and timeouts both mean the limit cannot be verified.
  }
  return { success: process.env.NODE_ENV !== 'production', remaining: 0, unavailable: true };
}

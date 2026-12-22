import { createHash } from 'node:crypto';
import { env } from '../config/env.js';
import { logger } from './logger.js';
import { redis } from './redis.js';

const VERSION_KEY = 'cache:trips:version';

export async function getTripsVersion(): Promise<number> {
  if (!env.CACHE_ENABLED) return 0;
  try {
    const raw = await redis.get(VERSION_KEY);
    return raw ? Number(raw) : 0;
  } catch (err) {
    logger.warn({ err }, 'cache version read failed');
    return 0;
  }
}

/** Call AFTER the database write has committed. Invalidates every cached trip query. */
export async function bumpTripsVersion(): Promise<void> {
  if (!env.CACHE_ENABLED) return;
  try {
    await redis.incr(VERSION_KEY);
  } catch (err) {
    logger.warn({ err }, 'cache version bump failed; entries stay until their TTL');
  }
}

export function hashParts(parts: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24);
}

// Single flight: concurrent misses for the same key share one loader call.
const inflight = new Map<string, Promise<unknown>>();

export async function cacheAside<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
): Promise<{ value: T; hit: boolean }> {
  // Benchmark switch: bypass the cache entirely.
  if (!env.CACHE_ENABLED) {
    return { value: await loader(), hit: false };
  }

  try {
    const cached = await redis.get(key);
    if (cached !== null) {
      return { value: JSON.parse(cached) as T, hit: true };
    }
  } catch (err) {
    logger.warn({ err, key }, 'cache read failed, falling back to the database');
  }

  let pending = inflight.get(key) as Promise<T> | undefined;
  if (!pending) {
    const ttl = ttlSeconds + Math.floor(Math.random() * ttlSeconds * 0.1);
    pending = loader()
      .then(async (value) => {
        try {
          await redis.set(key, JSON.stringify(value), 'EX', ttl);
        } catch (err) {
          logger.warn({ err, key }, 'cache write failed');
        }
        return value;
      })
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, pending);
  }

  return { value: await pending, hit: false };
}
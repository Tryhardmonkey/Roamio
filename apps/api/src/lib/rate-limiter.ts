import { randomUUID } from 'node:crypto';
import { HttpError } from './http-error.js';
import { logger } from './logger.js';
import { redis } from './redis.js';

export interface RateLimitRule {
  name: string;
  limit: number;
  windowMs: number;
  /** On a Redis failure: true lets the request through, false returns a 503. */
  failOpen: boolean;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Milliseconds until a slot frees up (the oldest recorded request leaves the window). */
  resetMs: number;
}

// KEYS[1] = sorted set, ARGV = limit, window in ms, unique member for this request.
// Everything runs atomically inside Redis, using Redis's own clock.
const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local member = ARGV[3]

local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)

redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)

local allowed = 0
local remaining = 0
if count < limit then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, window)
  allowed = 1
  remaining = limit - count - 1
end

local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local reset = window
if oldest[2] then
  reset = window - (now - tonumber(oldest[2]))
end

return { allowed, remaining, reset }
`;

export async function consume(rule: RateLimitRule, identifier: string): Promise<RateLimitResult> {
  const key = `ratelimit:${rule.name}:${identifier}`;
  try {
    const [allowed, remaining, resetMs] = (await redis.eval(
      SLIDING_WINDOW_LUA,
      1,
      key,
      rule.limit,
      rule.windowMs,
      randomUUID(),
    )) as [number, number, number];

    return { allowed: allowed === 1, limit: rule.limit, remaining, resetMs };
  } catch (err) {
    logger.warn({ err, rule: rule.name }, 'rate limiter unavailable');
    if (rule.failOpen) {
      return { allowed: true, limit: rule.limit, remaining: rule.limit, resetMs: 0 };
    }
    throw new HttpError(503, 'Service temporarily unavailable');
  }
}
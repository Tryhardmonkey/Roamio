import type { Request, RequestHandler } from 'express';
import { env } from '../config/env.js';
import { HttpError } from '../lib/http-error.js';
import { consume, type RateLimitRule } from '../lib/rate-limiter.js';

export const clientIp = (req: Request): string => req.ip ?? 'unknown';

interface Options {
  skip?: (req: Request) => boolean;
}

export function rateLimit(
  rule: RateLimitRule,
  identify: (req: Request) => string,
  options: Options = {},
): RequestHandler {
  if (!env.RATE_LIMIT_ENABLED) {
    return (_req, _res, next) => next();
  }

  return async (req, res, next) => {
    try {
      if (options.skip?.(req)) {
        next();
        return;
      }

      const result = await consume(rule, identify(req));
      const resetSeconds = Math.max(1, Math.ceil(result.resetMs / 1000));

      res.setHeader('RateLimit-Limit', String(result.limit));
      res.setHeader('RateLimit-Remaining', String(result.remaining));
      res.setHeader('RateLimit-Reset', String(resetSeconds));

      if (!result.allowed) {
        res.setHeader('Retry-After', String(resetSeconds));
        next(new HttpError(429, 'Too many requests, try again later'));
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
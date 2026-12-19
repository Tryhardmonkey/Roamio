import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RateLimitRule } from '../lib/rate-limiter.js';

const consumeMock = vi.hoisted(() => vi.fn());
vi.mock('../lib/rate-limiter.js', () => ({ consume: consumeMock }));
vi.mock('../config/env.js', () => ({ env: { RATE_LIMIT_ENABLED: true } }));

import { rateLimit } from './rate-limit.js';

const rule: RateLimitRule = { name: 'test', limit: 5, windowMs: 60_000, failOpen: true };

function harness() {
  const headers: Record<string, string> = {};
  const req = { ip: '1.2.3.4', path: '/x' } as unknown as Request;
  const res = { setHeader: (k: string, v: string) => (headers[k] = v) } as unknown as Response;
  const next = vi.fn();
  return { req, res, next, headers };
}

beforeEach(() => {
  consumeMock.mockReset();
});

describe('rateLimit middleware', () => {
  it('passes allowed requests through with rate limit headers', async () => {
    consumeMock.mockResolvedValue({ allowed: true, limit: 5, remaining: 4, resetMs: 1500 });
    const { req, res, next, headers } = harness();

    await Promise.resolve(rateLimit(rule, (r) => r.ip!)(req, res, next));

    expect(consumeMock).toHaveBeenCalledWith(rule, '1.2.3.4');
    expect(headers).toMatchObject({
      'RateLimit-Limit': '5',
      'RateLimit-Remaining': '4',
      'RateLimit-Reset': '2',
    });
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects blocked requests with a 429 and Retry-After', async () => {
    consumeMock.mockResolvedValue({ allowed: false, limit: 5, remaining: 0, resetMs: 61_000 });
    const { req, res, next, headers } = harness();

    await Promise.resolve(rateLimit(rule, (r) => r.ip!)(req, res, next));

    expect(headers['Retry-After']).toBe('61');
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 429 }));
  });

  it('skips matching requests without touching Redis', async () => {
    const { req, res, next } = harness();

    await Promise.resolve(rateLimit(rule, (r) => r.ip!, { skip: () => true })(req, res, next));

    expect(consumeMock).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith();
  });

  it('forwards limiter errors such as a 503', async () => {
    const failure = Object.assign(new Error('down'), { status: 503 });
    consumeMock.mockRejectedValue(failure);
    const { req, res, next } = harness();

    await Promise.resolve(rateLimit(rule, (r) => r.ip!)(req, res, next));

    expect(next).toHaveBeenCalledWith(failure);
  });

  it('does nothing when disabled by configuration', async () => {
    vi.resetModules();
    vi.doMock('../config/env.js', () => ({ env: { RATE_LIMIT_ENABLED: false } }));
    const { rateLimit: disabled } = await import('./rate-limit.js');
    const { req, res, next } = harness();

    await Promise.resolve(disabled(rule, (r) => r.ip!)(req, res, next));

    expect(consumeMock).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith();
  });
});
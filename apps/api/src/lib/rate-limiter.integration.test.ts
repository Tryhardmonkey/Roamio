import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { consume } from './rate-limiter.js';
import { redis } from './redis.js';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe.skipIf(process.env.RUN_REDIS_TESTS !== '1')('consume (real Redis)', () => {
  const name = `test-${randomUUID()}`;
  const rule = { name, limit: 3, windowMs: 1000, failOpen: false };

  afterAll(async () => {
    const keys = await redis.keys(`ratelimit:${name}:*`);
    if (keys.length > 0) await redis.del(...keys);
    await redis.quit();
  });

  it('allows up to the limit, then blocks with a reset time', async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await consume(rule, 'a'));

    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results.map((r) => r.remaining)).toEqual([2, 1, 0, 0]);
    expect(results[3]!.resetMs).toBeGreaterThan(0);
    expect(results[3]!.resetMs).toBeLessThanOrEqual(1000);
  });

  it('tracks identifiers independently', async () => {
    for (let i = 0; i < 3; i++) await consume(rule, 'b');
    expect((await consume(rule, 'b')).allowed).toBe(false);
    expect((await consume(rule, 'c')).allowed).toBe(true);
  });

  it('slides: allows again once requests leave the window, and blocked calls do not extend it', async () => {
    for (let i = 0; i < 3; i++) await consume(rule, 'd');
    for (let i = 0; i < 10; i++) expect((await consume(rule, 'd')).allowed).toBe(false);

    await sleep(1100);

    const again = [];
    for (let i = 0; i < 3; i++) again.push((await consume(rule, 'd')).allowed);
    expect(again).toEqual([true, true, true]);
  });
});
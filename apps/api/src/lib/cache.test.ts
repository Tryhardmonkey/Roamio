import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, string>());
const redisMock = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), incr: vi.fn() }));

vi.mock('./redis.js', () => ({ redis: redisMock }));
vi.mock('./logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('../config/env.js', () => ({ env: { CACHE_ENABLED: true } }));

import { bumpTripsVersion, cacheAside, getTripsVersion, hashParts } from './cache.js';

beforeEach(() => {
  store.clear();
  redisMock.get.mockReset().mockImplementation(async (k: string) => store.get(k) ?? null);
  redisMock.set.mockReset().mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
    return 'OK';
  });
  redisMock.incr.mockReset().mockImplementation(async (k: string) => {
    const next = Number(store.get(k) ?? 0) + 1;
    store.set(k, String(next));
    return next;
  });
});

describe('cacheAside', () => {
  it('loads on a miss, stores with a TTL, and serves the next call from cache', async () => {
    const loader = vi.fn(async () => ({ a: 1 }));

    const first = await cacheAside('k', 60, loader);
    const second = await cacheAside('k', 60, loader);

    expect(first).toEqual({ value: { a: 1 }, hit: false });
    expect(second).toEqual({ value: { a: 1 }, hit: true });
    expect(loader).toHaveBeenCalledTimes(1);

    const [, , mode, ttl] = redisMock.set.mock.calls[0]!;
    expect(mode).toBe('EX');
    expect(ttl).toBeGreaterThanOrEqual(60);
    expect(ttl).toBeLessThanOrEqual(66);
  });

  it('falls back to the loader when Redis reads or writes fail', async () => {
    redisMock.get.mockRejectedValueOnce(new Error('down'));
    redisMock.set.mockRejectedValueOnce(new Error('down'));

    const result = await cacheAside('k', 60, async () => 42);
    expect(result).toEqual({ value: 42, hit: false });
  });

  it('does not cache loader errors', async () => {
    const loader = vi
      .fn<() => Promise<number>>()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(7);

    await expect(cacheAside('k', 60, loader)).rejects.toThrow('boom');
    expect(redisMock.set).not.toHaveBeenCalled();
    expect(await cacheAside('k', 60, loader)).toEqual({ value: 7, hit: false });
  });

  it('shares one loader call between concurrent misses', async () => {
    const loader = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return 'x';
    });

    const [a, b] = await Promise.all([cacheAside('k', 60, loader), cacheAside('k', 60, loader)]);

    expect(loader).toHaveBeenCalledTimes(1);
    expect(a.value).toBe('x');
    expect(b.value).toBe('x');
  });
});

describe('trips version', () => {
  it('starts at 0, increments on bump, and survives a Redis failure', async () => {
    expect(await getTripsVersion()).toBe(0);
    await bumpTripsVersion();
    await bumpTripsVersion();
    expect(await getTripsVersion()).toBe(2);

    redisMock.get.mockRejectedValueOnce(new Error('down'));
    expect(await getTripsVersion()).toBe(0);
  });
});

describe('hashParts', () => {
  it('is stable for equal input and different for different input', () => {
    expect(hashParts([1, 'a', null])).toBe(hashParts([1, 'a', null]));
    expect(hashParts([1, 'a', null])).not.toBe(hashParts([2, 'a', null]));
  });
});

describe('when caching is disabled', () => {
  it('always calls the loader and never touches Redis', async () => {
    vi.resetModules();
    vi.doMock('../config/env.js', () => ({ env: { CACHE_ENABLED: false } }));
    const disabled = await import('./cache.js');
    const loader = vi.fn(async () => 'fresh');

    expect(await disabled.cacheAside('k', 60, loader)).toEqual({ value: 'fresh', hit: false });
    expect(await disabled.cacheAside('k', 60, loader)).toEqual({ value: 'fresh', hit: false });
    expect(loader).toHaveBeenCalledTimes(2);

    expect(await disabled.getTripsVersion()).toBe(0);
    await disabled.bumpTripsVersion();
    expect(redisMock.get).not.toHaveBeenCalled();
    expect(redisMock.set).not.toHaveBeenCalled();
    expect(redisMock.incr).not.toHaveBeenCalled();
  });
});
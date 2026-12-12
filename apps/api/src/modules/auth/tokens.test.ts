import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, string>());

vi.mock('../../lib/redis.js', () => ({
  redis: {
    set: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
      return 'OK';
    }),
    del: vi.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
  },
}));

import {
  issueTokens,
  revokeRefreshToken,
  rotateRefreshToken,
  verifyAccessToken,
} from './tokens.js';

describe('tokens', () => {
  beforeEach(() => {
    store.clear();
  });

  it('issues an access token for the user and stores the refresh id', async () => {
    const { accessToken } = await issueTokens('user-1');
    expect(verifyAccessToken(accessToken)).toBe('user-1');
    expect(store.size).toBe(1);
  });

  it('rotates a refresh token and rejects reuse of the old one', async () => {
    const first = await issueTokens('user-1');
    const second = await rotateRefreshToken(first.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(store.size).toBe(1);
    await expect(rotateRefreshToken(first.refreshToken)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a refresh token after it is revoked', async () => {
    const { refreshToken } = await issueTokens('user-1');
    await revokeRefreshToken(refreshToken);

    expect(store.size).toBe(0);
    await expect(rotateRefreshToken(refreshToken)).rejects.toMatchObject({ status: 401 });
  });

  it('revoking a garbage or missing token does not throw', async () => {
    await expect(revokeRefreshToken('garbage')).resolves.toBeUndefined();
    await expect(revokeRefreshToken(undefined)).resolves.toBeUndefined();
  });

  it('rejects garbage, and refresh tokens used as access tokens', async () => {
    const { refreshToken } = await issueTokens('user-1');
    expect(() => verifyAccessToken('garbage')).toThrow();
    expect(() => verifyAccessToken(refreshToken)).toThrow();
  });
});
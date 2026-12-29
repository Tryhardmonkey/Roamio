import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { HttpError } from '../../lib/http-error.js';
import { redis } from '../../lib/redis.js';

export const ACCESS_TTL_SECONDS = 15*60;
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

const refreshKey = (userId: string, jti: string) => `refresh:${userId}:${jti}`;

export async function issueTokens(userId: string): Promise<TokenPair> {
  const jti = randomUUID();

  const accessToken = jwt.sign({}, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: ACCESS_TTL_SECONDS,
  });

  const refreshToken = jwt.sign({}, env.JWT_REFRESH_SECRET, {
    algorithm: 'HS256',
    subject: userId,
    jwtid: jti,
    expiresIn: REFRESH_TTL_SECONDS,
  });

  // Allowlist: the refresh token is only valid while this key exists.
  await redis.set(refreshKey(userId, jti), '1', 'EX', REFRESH_TTL_SECONDS);

  return { accessToken, refreshToken };
}

function readRefreshToken(token: string): { userId: string; jti: string } {
  try {
    const payload = jwt.verify(token, env.JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub || !payload.jti) {
      throw new Error('Missing claims');
    }
    return { userId: payload.sub, jti: payload.jti };
  } catch {
    throw new HttpError(401, 'Invalid refresh token');
  }
}

/**
 * Rotation: DEL returns how many keys it removed, and Redis runs it atomically.
 * If two requests present the same token at once, only one gets 1 back and wins.
 * A result of 0 means the token was already used, revoked or expired.
 */
export async function rotateRefreshToken(token: string): Promise<TokenPair> {
  const { userId, jti } = readRefreshToken(token);
  const removed = await redis.del(refreshKey(userId, jti));
  if (removed === 0) {
    throw new HttpError(401, 'Invalid refresh token');
  }
  return issueTokens(userId);
}

/** Logout: idempotent, and never throws on a bad or missing token. */
export async function revokeRefreshToken(token: string | undefined): Promise<void> {
  if (!token) return;
  try {
    const { userId, jti } = readRefreshToken(token);
    await redis.del(refreshKey(userId, jti));
  } catch {
    // Invalid token: nothing to revoke.
  }
}

export function verifyAccessToken(token: string): string {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub) {
      throw new Error('Missing subject');
    }
    return payload.sub;
  } catch {
    throw new HttpError(401, 'Invalid or expired access token');
  }
}

/** Like verifyAccessToken, but also returns the expiry, which a long-lived socket needs. */
export function verifyAccessTokenClaims(token: string): { userId: string; expiresAtMs: number } {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub || typeof payload.exp !== 'number') {
      throw new Error('Missing claims');
    }
    return { userId: payload.sub, expiresAtMs: payload.exp * 1000 };
  } catch {
    throw new HttpError(401, 'Invalid or expired access token');
  }
}
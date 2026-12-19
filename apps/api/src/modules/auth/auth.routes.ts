import { Router, type Response, type Request } from 'express';
import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/prisma.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { validateBody } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import { authenticateUser, registerUser } from './auth.service.js';
import {
  REFRESH_TTL_SECONDS,
  issueTokens,
  revokeRefreshToken,
  rotateRefreshToken,
} from './tokens.js';
import { RATE_LIMITS } from '../../config/rate-limits.js';
import { hashParts } from '../../lib/cache.js';
import { clientIp, rateLimit } from '../../middleware/rate-limit.js';

export const authRouter = Router();

const REFRESH_COOKIE = 'refresh_token';

// The browser sees /api/auth/*, because Nginx strips /api before Express.
// The cookie Path must match the browser's URL, not Express's.
const COOKIE_PATH = '/api/auth';

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: COOKIE_PATH,
    maxAge: REFRESH_TTL_SECONDS * 1000,
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { path: COOKIE_PATH });
}

const loginAccountKey = (req: Request) =>
  hashParts([req.ip, (req.body as { email: string }).email]);

authRouter.post('/register',
  rateLimit(RATE_LIMITS.registerIp, clientIp),
  validateBody(registerSchema),
  async (req, res, next) => {
  try {
    const user = await registerUser(req.body);
    const { accessToken, refreshToken } = await issueTokens(user.id);
    setRefreshCookie(res, refreshToken);
    res.status(201).json({ user, accessToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', 
  rateLimit(RATE_LIMITS.loginIp, clientIp),
  validateBody(loginSchema),
  rateLimit(RATE_LIMITS.loginAccount, loginAccountKey),
  async (req, res, next) => {
  try {
    const user = await authenticateUser(req.body);
    const { accessToken, refreshToken } = await issueTokens(user.id);
    setRefreshCookie(res, refreshToken);
    res.json({ user, accessToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const token: unknown = req.cookies?.[REFRESH_COOKIE];
    if (typeof token !== 'string') {
      throw new HttpError(401, 'Missing refresh token');
    }
    const { accessToken, refreshToken } = await rotateRefreshToken(token);
    setRefreshCookie(res, refreshToken);
    res.json({ accessToken });
  } catch (err) {
    clearRefreshCookie(res);
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const token: unknown = req.cookies?.[REFRESH_COOKIE];
    await revokeRefreshToken(typeof token === 'string' ? token : undefined);
    clearRefreshCookie(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, email: true },
    });
    if (!user) {
      throw new HttpError(401, 'User no longer exists');
    }
    res.json({ user });
  } catch (err) {
    next(err);
  }
});
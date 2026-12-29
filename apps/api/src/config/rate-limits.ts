import type { RateLimitRule } from '../lib/rate-limiter.js';

const MINUTE = 60_000;

export const RATE_LIMITS = {
  api: { name: 'api', limit: 300, windowMs: MINUTE, failOpen: true },
  loginIp: { name: 'login-ip', limit: 50, windowMs: 15 * MINUTE, failOpen: false },
  loginAccount: { name: 'login-ip-email', limit: 10, windowMs: 15 * MINUTE, failOpen: false },
  registerIp: { name: 'register-ip', limit: 10, windowMs: 60 * MINUTE, failOpen: false },
  requestCreate: { name: 'request-create-user', limit: 20, windowMs: 60 * MINUTE, failOpen: true },
  chatMessage: { name: 'chat-message-user', limit: 60, windowMs: MINUTE, failOpen: true },
  socketConnect: { name: 'socket-connect-ip', limit: 60, windowMs: MINUTE, failOpen: true },
} as const satisfies Record<string, RateLimitRule>;
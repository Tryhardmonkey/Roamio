import type { Server as HttpServer } from 'node:http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import { Server } from 'socket.io';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { RATE_LIMITS } from '../config/rate-limits.js';
import { HttpError } from '../lib/http-error.js';
import { logger } from '../lib/logger.js';
import { consume } from '../lib/rate-limiter.js';
import { sendMessageSchema, tripPayloadSchema } from '../modules/chat/chat.schemas.js';
import { createMessage, isTripMember } from '../modules/chat/chat.service.js';
import { verifyAccessTokenClaims } from '../modules/auth/tokens.js';
import { tripRoom, userRoom } from './rooms.js';
import type { Ack, ClientToServerEvents, ServerToClientEvents, SocketData } from './types.js';

export type RealtimeServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

class RateLimitedError extends Error {
  constructor(readonly retryAfterMs: number) {
    super('rate_limited');
  }
}

/** Runs a handler and turns every outcome into a well-formed acknowledgement. */
async function run<T extends object>(ack: Ack<T> | undefined, work: () => Promise<T>): Promise<void> {
  try {
    const result = await work();
    ack?.({ ok: true, ...result });
  } catch (err) {
    if (err instanceof RateLimitedError) {
      ack?.({ ok: false, error: 'rate_limited', retryAfterMs: err.retryAfterMs });
    } else if (err instanceof ZodError) {
      ack?.({ ok: false, error: 'invalid_payload' });
    } else if (err instanceof HttpError) {
      ack?.({ ok: false, error: err.message });
    } else {
      logger.error({ err }, 'socket handler failed');
      ack?.({ ok: false, error: 'internal_error' });
    }
  }
}

export function attachRealtime(httpServer: HttpServer): { io: RealtimeServer; close: () => Promise<void> } {
  const io: RealtimeServer = new Server(httpServer, {
    serveClient: false,
    maxHttpBufferSize: 10_000, // chat messages are at most 2,000 characters
  });

  // Redis adapter: lets io.to(room).emit() reach sockets connected to OTHER API instances.
  const pubClient = new Redis(env.REDIS_URL);
  const subClient = pubClient.duplicate();
  pubClient.on('error', (err) => logger.error({ err }, 'socket.io redis pub error'));
  subClient.on('error', (err) => logger.error({ err }, 'socket.io redis sub error'));
  io.adapter(createAdapter(pubClient, subClient));

  // Handshake: rate limit by IP, then authenticate. Express middleware never sees these requests.
  io.use(async (socket, next) => {
    try {
      if (env.RATE_LIMIT_ENABLED) {
        const forwarded = socket.handshake.headers['x-forwarded-for'];
        const raw = Array.isArray(forwarded) ? forwarded.join(',') : (forwarded ?? '');
        // The last entry is the one our own Nginx appended (same rule as `trust proxy 1`).
        const ip = raw.split(',').map((s) => s.trim()).filter(Boolean).pop() ?? socket.handshake.address;
        const limit = await consume(RATE_LIMITS.socketConnect, ip);
        if (!limit.allowed) return next(new Error('rate_limited'));
      }

      const token = (socket.handshake.auth as { token?: unknown }).token;
      if (typeof token !== 'string') return next(new Error('unauthorized'));

      const claims = verifyAccessTokenClaims(token);
      socket.data.userId = claims.userId;
      socket.data.expiresAt = claims.expiresAtMs;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { userId } = socket.data;
    void socket.join(userRoom(userId));
    logger.info({ socketId: socket.id, userId }, 'socket connected');

    // The token is only checked at the handshake, so re-check its expiry on every event.
    socket.use((_packet, next) => {
      if (Date.now() < socket.data.expiresAt) return next();
      socket.emit('auth:expired');
      socket.disconnect(true);
      next(new Error('auth_expired'));
    });

    socket.on('trip:join', (payload, ack) => {
      void run(typeof ack === 'function' ? ack : undefined, async () => {
        const { tripId } = tripPayloadSchema.parse(payload);
        if (!(await isTripMember(userId, tripId))) throw new HttpError(404, 'Trip not found');
        await socket.join(tripRoom(tripId));
        return {};
      });
    });

    socket.on('trip:leave', (payload, ack) => {
      void run(typeof ack === 'function' ? ack : undefined, async () => {
        const { tripId } = tripPayloadSchema.parse(payload);
        await socket.leave(tripRoom(tripId));
        return {};
      });
    });

    socket.on('message:send', (payload, ack) => {
      void run(typeof ack === 'function' ? ack : undefined, async () => {
        const input = sendMessageSchema.parse(payload);

        if (env.RATE_LIMIT_ENABLED) {
          const limit = await consume(RATE_LIMITS.chatMessage, userId);
          if (!limit.allowed) throw new RateLimitedError(limit.resetMs);
        }

        // Authoritative membership check on every message, not just at join time.
        const message = await createMessage(userId, input.tripId, input.body);
        io.to(tripRoom(input.tripId)).emit('message:new', { ...message, clientId: input.clientId });
        return { message };
      });
    });

    socket.on('disconnect', (reason) => {
      logger.info({ socketId: socket.id, userId, reason }, 'socket disconnected');
    });
  });

  return {
    io,
    close: async () => {
      await io.close(); // disconnects every client and closes the HTTP server
      pubClient.disconnect();
      subClient.disconnect();
    },
  };
}
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { healthRouter } from './modules/health/health.routes.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import cookieParser from "cookie-parser";
import { profileRouter } from './modules/profiles/profile.routes.js';
import { tripRouter } from './modules/trips/trip.routes.js';
import { matchingRouter } from './modules/matching/matching.routes.js'
import { RATE_LIMITS } from './config/rate-limits.js';
import { clientIp, rateLimit } from './middleware/rate-limit.js';
import { requestsRouter, tripRequestsRouter } from './modules/requests/request.routes.js';
import { notificationsRouter} from './modules/notifications/notification.routes.js';
import { chatRouter } from './modules/chat/chat.routes.js';

export async function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));

  app.use(rateLimit(RATE_LIMITS.api, clientIp, { skip: (req) => req.path.startsWith('/health') }));
  
  app.use(express.json());
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));

  app.use('/health', healthRouter);
  app.use('/auth', authRouter);
  app.use('/profiles', profileRouter);
  app.use('/trips', tripRouter);
  app.use('/trips', matchingRouter);
  app.use('/trips', tripRequestsRouter);
  app.use('/trips', chatRouter);
  app.use('/requests', requestsRouter);
  app.use('/notifications', notificationsRouter);
  
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

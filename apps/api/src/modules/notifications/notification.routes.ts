import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/require-auth.js';
import { validateParams, validateQuery } from '../../middleware/validate.js';
import { listNotifications, markAllRead, markRead } from './notification.service.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const listQuerySchema = z.object({ unread: z.enum(['true', 'false']).optional() });
const idParamSchema = z.object({ id: z.uuid() });

notificationsRouter.get('/', validateQuery(listQuerySchema), async (req, res, next) => {
  try {
    const { unread } = res.locals.query as { unread?: 'true' | 'false' };
    res.json(await listNotifications(req.userId!, unread === 'true'));
  } catch (err) {
    next(err);
  }
});

// Registered before '/:id/read' so "read-all" is never parsed as an id.
notificationsRouter.post('/read-all', async (req, res, next) => {
  try {
    await markAllRead(req.userId!);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/read', validateParams(idParamSchema), async (req, res, next) => {
  try {
    await markRead(req.userId!, (req.params as { id: string }).id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.js';
import { validateParams, validateQuery } from '../../middleware/validate.js';
import { listMessagesQuerySchema, messagesParamSchema, type ListMessagesQuery } from './chat.schemas.js';
import { listMessages } from './chat.service.js';

// Mounted at /trips.
export const chatRouter = Router();
chatRouter.use(requireAuth);

chatRouter.get(
  '/:id/messages',
  validateParams(messagesParamSchema),
  validateQuery(listMessagesQuerySchema),
  async (req, res, next) => {
    try {
      const { limit, cursor } = res.locals.query as ListMessagesQuery;
      res.json(await listMessages(req.userId!, (req.params as { id: string }).id, limit, cursor));
    } catch (err) {
      next(err);
    }
  },
);
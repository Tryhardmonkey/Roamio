import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/require-auth.js';
import { validateParams, validateQuery } from '../../middleware/validate.js';
import { tripIdParamSchema } from '../trips/trip.schemas.js';
import { findMatches } from './matching.service.js';

export const matchingRouter = Router();

matchingRouter.use(requireAuth);

const matchesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

matchingRouter.get(
  '/:id/matches',
  validateParams(tripIdParamSchema),
  validateQuery(matchesQuerySchema),
  async (req, res, next) => {
    try {
      const { limit } = res.locals.query as { limit: number };
      const { id } = req.params as { id: string };
      const { matches, hit } = await findMatches(req.userId!, id, limit);
      res.setHeader('X-Cache', hit ? 'HIT' : 'MISS');
      res.json({ matches });
    } catch (err) {
      next(err);
    }
  },
);
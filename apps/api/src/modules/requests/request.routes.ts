import { Router } from 'express';
import { RATE_LIMITS } from '../../config/rate-limits.js';
import { rateLimit } from '../../middleware/rate-limit.js';
import { requireAuth } from '../../middleware/require-auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import {
  createRequestSchema,
  idParamSchema,
  listRequestsQuerySchema,
  type ListRequestsQuery,
} from './request.schemas.js';
import {
  createRequest,
  listRequestsBySender,
  listRequestsForTrip,
  transitionRequest,
} from './request.service.js';

const idOf = (params: unknown) => (params as { id: string }).id;

// Mounted at /trips: requests belonging to one trip.
export const tripRequestsRouter = Router();
tripRequestsRouter.use(requireAuth);

tripRequestsRouter.post(
  '/:id/requests',
  validateParams(idParamSchema),
  validateBody(createRequestSchema),
  rateLimit(RATE_LIMITS.requestCreate, (req) => req.userId!),
  async (req, res, next) => {
    try {
      const { message } = req.body as { message?: string };
      res.status(201).json({ request: await createRequest(req.userId!, idOf(req.params), message) });
    } catch (err) {
      next(err);
    }
  },
);

tripRequestsRouter.get(
  '/:id/requests',
  validateParams(idParamSchema),
  validateQuery(listRequestsQuerySchema),
  async (req, res, next) => {
    try {
      const { status } = res.locals.query as ListRequestsQuery;
      res.json({ requests: await listRequestsForTrip(req.userId!, idOf(req.params), status) });
    } catch (err) {
      next(err);
    }
  },
);

// Mounted at /requests: acting on a single request.
export const requestsRouter = Router();
requestsRouter.use(requireAuth);

requestsRouter.get('/mine', async (req, res, next) => {
  try {
    res.json({ requests: await listRequestsBySender(req.userId!) });
  } catch (err) {
    next(err);
  }
});

for (const action of ['accept', 'decline', 'cancel'] as const) {
  requestsRouter.post(`/:id/${action}`, validateParams(idParamSchema), async (req, res, next) => {
    try {
      res.json(await transitionRequest(req.userId!, idOf(req.params), action));
    } catch (err) {
      next(err);
    }
  });
}
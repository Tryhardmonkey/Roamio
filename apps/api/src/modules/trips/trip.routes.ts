import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { tripIdParamSchema, tripSchema } from './trip.schemas.js';
import {
  createTrip,
  deleteTrip,
  getTripById,
  listTripsByOwner,
  updateTrip,
} from './trip.service.js';
import { searchTripsQuerySchema, type SearchTripsQuery } from './trip-search.schemas.js';
import { searchTripsCached } from './trip-search.service.js';

export const tripRouter = Router();

tripRouter.use(requireAuth);

const idOf = (params: unknown) => (params as { id: string }).id;

tripRouter.post('/', validateBody(tripSchema), async (req, res, next) => {
  try {
    res.status(201).json({ trip: await createTrip(req.userId!, req.body) });
  } catch (err) {
    next(err);
  }
});

// Must be registered before '/:id', or "mine" would be parsed as an id.
tripRouter.get('/mine', async (req, res, next) => {
  try {
    res.json({ trips: await listTripsByOwner(req.userId!) });
  } catch (err) {
    next(err);
  }
});

tripRouter.get('/:id', validateParams(tripIdParamSchema), async (req, res, next) => {
  try {
    res.json({ trip: await getTripById(idOf(req.params)) });
  } catch (err) {
    next(err);
  }
});

tripRouter.put(
  '/:id',
  validateParams(tripIdParamSchema),
  validateBody(tripSchema),
  async (req, res, next) => {
    try {
      res.json({ trip: await updateTrip(idOf(req.params), req.userId!, req.body) });
    } catch (err) {
      next(err);
    }
  },
);

tripRouter.delete('/:id', validateParams(tripIdParamSchema), async (req, res, next) => {
  try {
    await deleteTrip(idOf(req.params), req.userId!);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

tripRouter.get('/', validateQuery(searchTripsQuerySchema), async (req, res, next) => {
  try {
    const { value, hit } = await searchTripsCached(req.userId!, res.locals.query as SearchTripsQuery);
    res.setHeader('X-Cache', hit ? 'HIT' : 'MISS');
    res.json(value);
  } catch (err) {
    next(err);
  }
});
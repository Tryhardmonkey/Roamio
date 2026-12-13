import { Router } from 'express';
import { requireAuth } from '../../middleware/require-auth.js';
import { validateBody } from '../../middleware/validate.js';
import { updateProfileSchema } from './profile.schemas.js';
import { getProfile, upsertProfile } from './profile.service.js';

export const profileRouter = Router();

profileRouter.use(requireAuth);

profileRouter.get('/me', async (req, res, next) => {
  try {
    res.json({ profile: await getProfile(req.userId!) });
  } catch (err) {
    next(err);
  }
});

profileRouter.put('/me', validateBody(updateProfileSchema), async (req, res, next) => {
  try {
    res.json({ profile: await upsertProfile(req.userId!, req.body) });
  } catch (err) {
    next(err);
  }
});
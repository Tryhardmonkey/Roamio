import { Router } from 'express';
import { validateBody } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schemas.js';
import { authenticateUser, registerUser } from './auth.service.js';

export const authRouter = Router();

authRouter.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const user = await registerUser(req.body);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const user = await authenticateUser(req.body);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});
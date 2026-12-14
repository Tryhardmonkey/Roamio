import type { Request, RequestHandler, Response } from 'express';
import type { z } from 'zod';

function reject(res: Response, error: z.ZodError) {
  res.status(400).json({
    error: 'Validation failed',
    details: error.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    })),
  });
}

export const validateBody =
  (schema: z.ZodType): RequestHandler =>
  (req: Request, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      reject(res, result.error);
      return;
    }
    req.body = result.data;
    next();
  };

export const validateParams =
  (schema: z.ZodType): RequestHandler =>
  (req: Request, res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      reject(res, result.error);
      return;
    }
    next();
  };

export const validateQuery =
  (schema: z.ZodType): RequestHandler =>
  (req: Request, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      reject(res, result.error);
      return;
    }
    res.locals.query = result.data;
    next();
  };
import { TravelPace } from '@prisma/client';
import { z } from 'zod';

export const searchTripsQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().positive().max(500).default(50),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    minBudget: z.coerce.number().int().min(0).optional(),
    maxBudget: z.coerce.number().int().min(0).optional(),
    pace: z.nativeEnum(TravelPace).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: z.string().max(500).optional(),
  })
  .refine((q) => (q.lat === undefined) === (q.lng === undefined), {
    message: 'lat and lng must be provided together',
    path: ['lat'],
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'from must be on or before to',
    path: ['from'],
  })
  .refine((q) => q.minBudget === undefined || q.maxBudget === undefined || q.minBudget <= q.maxBudget, {
    message: 'minBudget must be at most maxBudget',
    path: ['minBudget'],
  });

export type SearchTripsQuery = z.infer<typeof searchTripsQuerySchema>;
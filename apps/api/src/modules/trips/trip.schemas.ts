import { TravelPace } from '@prisma/client';
import { z } from 'zod';

export const tripSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().max(2000).optional(),
    destinationName: z.string().trim().min(1).max(100),
    destination: z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    }),
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    budgetMin: z.number().int().min(0).max(10_000_000),
    budgetMax: z.number().int().min(0).max(10_000_000),
    maxCompanions: z.number().int().min(1).max(10),
    pace: z.nativeEnum(TravelPace),
  })
  // 'YYYY-MM-DD' strings compare correctly as plain strings.
  .refine((t) => t.endDate >= t.startDate, {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  })
  .refine((t) => t.budgetMax >= t.budgetMin, {
    message: 'budgetMax must be at least budgetMin',
    path: ['budgetMax'],
  });

export const tripIdParamSchema = z.object({ id: z.uuid() });

export type TripInput = z.infer<typeof tripSchema>;
import { z } from 'zod';
import { TravelPace } from '@prisma/client';

const interest = z.string().trim().toLowerCase().min(1).max(30);

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
  bio: z.string().trim().max(500).optional(),
  pace: z.nativeEnum(TravelPace).optional(),
  homeCity: z.string().trim().min(1).max(80).nullable().optional(),
  interests: z
    .array(interest)
    .max(20)
    .transform((list) => [...new Set(list)]),
  // undefined = leave unchanged, null = clear, object = set
  homeLocation: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
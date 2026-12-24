import { RequestStatus } from '@prisma/client';
import { z } from 'zod';

export const idParamSchema = z.object({ id: z.uuid() });

// default({}) so a POST with no body still validates.
export const createRequestSchema = z
  .object({ message: z.string().trim().max(500).optional() })
  .default({});

export const listRequestsQuerySchema = z.object({
  status: z.nativeEnum(RequestStatus).optional(),
});

export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;
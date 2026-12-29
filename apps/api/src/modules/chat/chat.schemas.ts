import { z } from 'zod';

export const tripPayloadSchema = z.object({ tripId: z.uuid() });

export const sendMessageSchema = z.object({
  tripId: z.uuid(),
  body: z.string().trim().min(1).max(2000),
  // Lets the sender's UI match the server's copy of a message to its optimistic one.
  clientId: z.string().max(64).optional(),
});

export const messagesParamSchema = z.object({ id: z.uuid() });

export const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().max(300).optional(),
});

export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;
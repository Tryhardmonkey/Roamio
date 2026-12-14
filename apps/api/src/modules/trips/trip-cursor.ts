import { z } from 'zod';
import { HttpError } from '../../lib/http-error.js';

// m = sort mode, s = last row's sort value (as text), id = last row's id.
const cursorSchema = z.discriminatedUnion('m', [
  z.object({ m: z.literal('date'), s: z.iso.date(), id: z.uuid() }),
  z.object({
    m: z.literal('distance'),
    s: z.string().regex(/^\d+(\.\d+)?(e[+-]?\d+)?$/i),
    id: z.uuid(),
  }),
]);

export type TripCursor = z.infer<typeof cursorSchema>;

export function encodeCursor(cursor: TripCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export function decodeCursor(raw: string): TripCursor {
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
  } catch {
    throw new HttpError(400, 'Invalid cursor');
  }
}
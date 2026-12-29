import { z } from 'zod';
import { HttpError } from '../../lib/http-error.js';

const cursorSchema = z.object({ t: z.iso.datetime(), id: z.uuid() });

export interface MessageCursor {
  createdAt: Date;
  id: string;
}

export function encodeMessageCursor(cursor: MessageCursor): string {
  return Buffer.from(JSON.stringify({ t: cursor.createdAt.toISOString(), id: cursor.id })).toString('base64url');
}

export function decodeMessageCursor(raw: string): MessageCursor {
  try {
    const parsed = cursorSchema.parse(JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')));
    return { createdAt: new Date(parsed.t), id: parsed.id };
  } catch {
    throw new HttpError(400, 'Invalid cursor');
  }
}
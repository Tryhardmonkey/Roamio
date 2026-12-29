import type { ChatMessage } from '../modules/chat/chat.service.js';

export type Ack<T extends object = object> = (
  response: ({ ok: true } & T) | { ok: false; error: string; retryAfterMs?: number },
) => void;

export interface NotificationSignal {
  kind: 'request.created' | 'request.accepted' | 'request.declined' | 'request.cancelled';
  requestId: string;
  tripId: string;
}

// Payloads arrive from untrusted clients, so they are `unknown` until validated with zod.
export interface ClientToServerEvents {
  'trip:join': (payload: unknown, ack?: Ack) => void;
  'trip:leave': (payload: unknown, ack?: Ack) => void;
  'message:send': (payload: unknown, ack?: Ack<{ message: ChatMessage }>) => void;
}

export interface ServerToClientEvents {
  'message:new': (message: ChatMessage & { clientId?: string }) => void;
  'notification:new': (signal: NotificationSignal) => void;
  'auth:expired': () => void;
}

export interface SocketData {
  userId: string;
  /** Epoch milliseconds when the access token used at the handshake expires. */
  expiresAt: number;
}
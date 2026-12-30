import { io, type Socket } from 'socket.io-client';
import type { ChatMessage } from '../features/chat/chat-types';
import { useAuthStore } from '../stores/auth-store';

export type Ack<T extends object = object> = (
  response: ({ ok: true } & T) | { ok: false; error: string; retryAfterMs?: number },
) => void;

export interface NotificationSignal {
  kind: 'request.created' | 'request.accepted' | 'request.declined' | 'request.cancelled';
  requestId: string;
  tripId: string;
}

interface ServerToClientEvents {
  'message:new': (message: ChatMessage & { clientId?: string }) => void;
  'notification:new': (signal: NotificationSignal) => void;
  'auth:expired': () => void;
}

interface ClientToServerEvents {
  'trip:join': (payload: { tripId: string }, ack: Ack) => void;
  'trip:leave': (payload: { tripId: string }, ack?: Ack) => void;
  'message:send': (
    payload: { tripId: string; body: string; clientId?: string },
    ack: Ack<{ message: ChatMessage }>,
  ) => void;
}

// One socket for the whole session. autoConnect is off: RealtimeBridge connects it after login.
// Same origin (through Nginx), WebSocket only: no long-polling, so no sticky sessions are needed.
export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
  path: '/api/socket.io',
  transports: ['websocket'],
  autoConnect: false,
  // A function, so every (re)connect attempt sends whatever access token is current.
  auth: (callback) => {
    callback({ token: useAuthStore.getState().accessToken });
  },
});
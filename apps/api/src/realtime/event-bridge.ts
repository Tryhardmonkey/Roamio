import { onDomainEvent } from '../lib/events.js';
import { tripRoom, userRoom } from './rooms.js';
import type { RealtimeServer } from './socket.js';
import type { NotificationSignal } from './types.js';

export function registerRealtimeEventBridge(io: RealtimeServer): void {
  const signal = (
    userId: string,
    kind: NotificationSignal['kind'],
    e: { requestId: string; tripId: string },
  ) => {
    // A signal, not the notification itself: clients refetch /notifications, so the database
    // stays the source of truth. The adapter delivers this to the user's sockets on any instance.
    io.to(userRoom(userId)).emit('notification:new', { kind, requestId: e.requestId, tripId: e.tripId });
  };

  onDomainEvent('request.created', (e) => signal(e.ownerId, 'request.created', e));
  onDomainEvent('request.accepted', (e) => signal(e.senderId, 'request.accepted', e));
  onDomainEvent('request.declined', (e) => signal(e.senderId, 'request.declined', e));
  onDomainEvent('request.cancelled', (e) => {
    signal(e.ownerId, 'request.cancelled', e);
    // The sender is no longer a companion: remove all their sockets from the trip room, on every instance.
    io.in(userRoom(e.senderId)).socketsLeave(tripRoom(e.tripId));
  });
}
import { EventEmitter } from 'node:events';
import { logger } from './logger.js';

export interface RequestEventPayload {
  requestId: string;
  tripId: string;
  senderId: string;
  ownerId: string;
  /** Who triggered the event: the sender for created/cancelled, the owner for accepted/declined. */
  actorId: string;
}

export interface DomainEvents {
  'request.created': RequestEventPayload;
  'request.accepted': RequestEventPayload;
  'request.declined': RequestEventPayload;
  'request.cancelled': RequestEventPayload;
}

export type DomainEventName = keyof DomainEvents;

const emitter = new EventEmitter();

export function emitDomainEvent<K extends DomainEventName>(name: K, payload: DomainEvents[K]): void {
  try {
    emitter.emit(name, payload);
  } catch (err) {
    logger.error({ err, event: name }, 'domain event emit failed');
  }
}

export function onDomainEvent<K extends DomainEventName>(
  name: K,
  handler: (payload: DomainEvents[K]) => void | Promise<void>,
): void {
  // A failing handler must never break the request that triggered the event.
  emitter.on(name, (payload: DomainEvents[K]) => {
    Promise.resolve()
      .then(() => handler(payload))
      .catch((err) => logger.error({ err, event: name }, 'domain event handler failed'));
  });
}
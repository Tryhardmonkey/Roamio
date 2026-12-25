import { Prisma, type NotificationType, type RequestStatus, type TripStatus } from '@prisma/client';
import { bumpTripsVersion } from '../../lib/cache.js';
import { emitDomainEvent } from '../../lib/events.js';
import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/prisma.js';
import {
  createNotificationInTx,
  displayNameOf,
  enqueueAfterCommit,
} from '../notifications/notification.service.js';
import { getTripById } from '../trips/trip.service.js';
import { applyAction, tripStatusAfter, type Actor, type RequestAction } from './request-state.js';

interface LockedTrip {
  id: string;
  ownerId: string;
  title: string;
  status: TripStatus;
  maxCompanions: number;
}

/**
 * Locks the trip row until the surrounding transaction ends. Every request transition on a
 * trip takes this lock first, so concurrent accepts/cancels on one trip run one at a time.
 */
async function lockTrip(tx: Prisma.TransactionClient, tripId: string): Promise<LockedTrip> {
  const rows = await tx.$queryRaw<LockedTrip[]>`
    SELECT id, owner_id AS "ownerId", title, status::text AS status, max_companions AS "maxCompanions"
    FROM trips
    WHERE id = ${tripId}::uuid
    FOR UPDATE
  `;
  const trip = rows[0];
  if (!trip) throw new HttpError(404, 'Trip not found');
  return trip;
}

export async function createRequest(senderId: string, tripId: string, message: string | undefined) {
  const { request, ownerId, notificationId } = await prisma.$transaction(async (tx) => {
    const trip = await lockTrip(tx, tripId);
    if (trip.ownerId === senderId) {
      throw new HttpError(400, 'You cannot request to join your own trip');
    }
    if (trip.status !== 'OPEN') {
      throw new HttpError(409, 'This trip is not accepting requests');
    }

    const existing = await tx.companionRequest.findUnique({
      where: { tripId_senderId: { tripId, senderId } },
    });
    if (existing && existing.status !== 'CANCELLED') {
      throw new HttpError(409, 'You already have a request for this trip');
    }

    // A withdrawn request is revived (there is one row per sender and trip).
    const saved = existing
      ? await tx.companionRequest.update({
          where: { id: existing.id },
          data: { status: 'PENDING', message: message ?? null, respondedAt: null, createdAt: new Date() },
        })
      : await tx.companionRequest.create({ data: { tripId, senderId, message: message ?? null } });

    // Same transaction as the request itself: if the request exists, so does its notification.
    const id = await createNotificationInTx(tx, {
      userId: trip.ownerId,
      type: 'REQUEST_CREATED',
      tripId,
      requestId: saved.id,
      tripTitle: trip.title,
      actorName: await displayNameOf(tx, senderId),
    });

    return { request: saved, ownerId: trip.ownerId, notificationId: id };
  });

  await enqueueAfterCommit([notificationId]);
  emitDomainEvent('request.created', {
    requestId: request.id,
    tripId,
    senderId,
    ownerId,
    actorId: senderId,
  });
  return request;
}

const EVENT_FOR_ACTION = {
  accept: 'request.accepted',
  decline: 'request.declined',
  cancel: 'request.cancelled',
} as const;

// Who gets told, and what, when each action happens.
const NOTIFY: Record<RequestAction, { type: NotificationType; to: Actor }> = {
  accept: { type: 'REQUEST_ACCEPTED', to: 'SENDER' },
  decline: { type: 'REQUEST_DECLINED', to: 'SENDER' },
  cancel: { type: 'REQUEST_CANCELLED', to: 'OWNER' },
};

export async function transitionRequest(userId: string, requestId: string, action: RequestAction) {
  // Needed only to know which trip to lock; the request is re-read under the lock below.
  const found = await prisma.companionRequest.findUnique({
    where: { id: requestId },
    select: { tripId: true },
  });
  if (!found) throw new HttpError(404, 'Request not found');

  const result = await prisma.$transaction(async (tx) => {
    const trip = await lockTrip(tx, found.tripId);

    // Fresh read under the lock: another transition may have won while we waited.
    const request = await tx.companionRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new HttpError(404, 'Request not found');

    const actor: Actor | null =
      userId === trip.ownerId ? 'OWNER' : userId === request.senderId ? 'SENDER' : null;
    // Strangers learn nothing about requests that aren't theirs.
    if (!actor) throw new HttpError(404, 'Request not found');

    const outcome = applyAction(action, actor, request.status);
    if (!outcome.ok) {
      if (outcome.reason === 'FORBIDDEN') {
        throw new HttpError(
          403,
          `Only the ${action === 'cancel' ? 'sender' : 'trip owner'} can ${action} a request`,
        );
      }
      throw new HttpError(409, `Cannot ${action} a request that is ${request.status.toLowerCase()}`);
    }

    if (outcome.to === 'ACCEPTED') {
      if (trip.status === 'CANCELLED') throw new HttpError(409, 'This trip has been cancelled');
      const acceptedBefore = await tx.companionRequest.count({
        where: { tripId: trip.id, status: 'ACCEPTED' },
      });
      if (acceptedBefore >= trip.maxCompanions) throw new HttpError(409, 'This trip is full');
    }

    const updated = await tx.companionRequest.update({
      where: { id: requestId },
      data: { status: outcome.to, respondedAt: new Date() },
    });

    const acceptedAfter = await tx.companionRequest.count({
      where: { tripId: trip.id, status: 'ACCEPTED' },
    });
    const tripStatus = tripStatusAfter({
      status: trip.status,
      maxCompanions: trip.maxCompanions,
      acceptedCount: acceptedAfter,
    });
    const tripChanged = tripStatus !== trip.status;
    if (tripChanged) {
      await tx.$executeRaw`
        UPDATE trips SET status = ${tripStatus}::"TripStatus", updated_at = now()
        WHERE id = ${trip.id}::uuid
      `;
    }

    const notify = NOTIFY[action];
    const notificationId = await createNotificationInTx(tx, {
      userId: notify.to === 'OWNER' ? trip.ownerId : request.senderId,
      type: notify.type,
      tripId: trip.id,
      requestId,
      tripTitle: trip.title,
      actorName: await displayNameOf(tx, userId),
    });

    return {
      request: updated,
      trip: { id: trip.id, status: tripStatus },
      ownerId: trip.ownerId,
      tripChanged,
      notificationId,
    };
  });

  // Only OPEN trips appear in search and matches, so a status change invalidates those caches.
  if (result.tripChanged) await bumpTripsVersion();
  await enqueueAfterCommit([result.notificationId]);

  emitDomainEvent(EVENT_FOR_ACTION[action], {
    requestId,
    tripId: result.trip.id,
    senderId: result.request.senderId,
    ownerId: result.ownerId,
    actorId: userId,
  });

  return { request: result.request, trip: result.trip };
}

export async function listRequestsForTrip(ownerId: string, tripId: string, status?: RequestStatus) {
  const trip = await getTripById(tripId);
  if (trip.ownerId !== ownerId) throw new HttpError(404, 'Trip not found');

  const statusFilter = status ? Prisma.sql`AND r.status = ${status}::"RequestStatus"` : Prisma.empty;

  return prisma.$queryRaw<
    {
      id: string;
      tripId: string;
      senderId: string;
      message: string | null;
      status: string;
      createdAt: Date;
      respondedAt: Date | null;
      senderName: string | null;
      interests: string[];
    }[]
  >`
    SELECT r.id,
           r.trip_id AS "tripId",
           r.sender_id AS "senderId",
           r.message,
           r.status::text AS status,
           r.created_at AS "createdAt",
           r.responded_at AS "respondedAt",
           p.display_name AS "senderName",
           COALESCE(p.interests, ARRAY[]::text[]) AS interests
    FROM companion_requests r
    LEFT JOIN profiles p ON p.user_id = r.sender_id
    WHERE r.trip_id = ${tripId}::uuid ${statusFilter}
    ORDER BY r.created_at DESC
    LIMIT 200
  `;
}

export async function listRequestsBySender(senderId: string) {
  return prisma.$queryRaw<
    {
      id: string;
      tripId: string;
      message: string | null;
      status: string;
      createdAt: Date;
      respondedAt: Date | null;
      tripTitle: string;
      destinationName: string;
      startDate: string;
      endDate: string;
      tripStatus: string;
    }[]
  >`
    SELECT r.id,
           r.trip_id AS "tripId",
           r.message,
           r.status::text AS status,
           r.created_at AS "createdAt",
           r.responded_at AS "respondedAt",
           t.title AS "tripTitle",
           t.destination_name AS "destinationName",
           to_char(t.start_date, 'YYYY-MM-DD') AS "startDate",
           to_char(t.end_date, 'YYYY-MM-DD') AS "endDate",
           t.status::text AS "tripStatus"
    FROM companion_requests r
    JOIN trips t ON t.id = r.trip_id
    WHERE r.sender_id = ${senderId}::uuid
    ORDER BY r.created_at DESC
    LIMIT 200
  `;
}
import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/prisma.js';
import { decodeMessageCursor, encodeMessageCursor } from './message-cursor.js';

export interface ChatMessage {
  id: string;
  tripId: string;
  senderId: string;
  senderName: string | null;
  body: string;
  createdAt: string;
}

const withSenderName = {
  sender: { select: { profile: { select: { displayName: true } } } },
} as const;

function toDto(row: {
  id: string;
  tripId: string;
  senderId: string;
  body: string;
  createdAt: Date;
  sender: { profile: { displayName: string } | null };
}): ChatMessage {
  return {
    id: row.id,
    tripId: row.tripId,
    senderId: row.senderId,
    senderName: row.sender.profile?.displayName ?? null,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Members are the trip owner and every companion whose request was accepted. */
export async function isTripMember(userId: string, tripId: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ member: boolean }[]>`
    SELECT (
      EXISTS (SELECT 1 FROM trips t WHERE t.id = ${tripId}::uuid AND t.owner_id = ${userId}::uuid)
      OR EXISTS (
        SELECT 1 FROM companion_requests r
        WHERE r.trip_id = ${tripId}::uuid AND r.sender_id = ${userId}::uuid AND r.status = 'ACCEPTED'::"RequestStatus"
      )
    ) AS member
  `;
  return rows[0]?.member === true;
}

export async function createMessage(userId: string, tripId: string, body: string): Promise<ChatMessage> {
  // 404 for non-members, so trip ids can't be probed.
  if (!(await isTripMember(userId, tripId))) throw new HttpError(404, 'Trip not found');
  const row = await prisma.message.create({
    data: { tripId, senderId: userId, body },
    include: withSenderName,
  });
  return toDto(row);
}

export async function listMessages(userId: string, tripId: string, limit: number, cursor?: string) {
  if (!(await isTripMember(userId, tripId))) throw new HttpError(404, 'Trip not found');

  const c = cursor ? decodeMessageCursor(cursor) : null;
  const rows = await prisma.message.findMany({
    where: {
      tripId,
      // Keyset: strictly older than the cursor, with id as the tiebreaker.
      ...(c ? { OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }] } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    include: withSenderName,
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];

  return {
    messages: page.map(toDto),
    nextCursor: hasMore && last ? encodeMessageCursor({ createdAt: last.createdAt, id: last.id }) : null,
  };
}
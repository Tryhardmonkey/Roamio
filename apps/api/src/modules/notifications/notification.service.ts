import type { NotificationType, Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http-error.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { enqueueNotificationEmails } from '../../queue/queues.js';
import { renderNotification } from './notification.templates.js';

export async function displayNameOf(tx: Prisma.TransactionClient, userId: string): Promise<string> {
  const rows = await tx.$queryRaw<{ name: string }[]>`
    SELECT COALESCE(p.display_name, 'A traveller') AS name
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    WHERE u.id = ${userId}::uuid
  `;
  return rows[0]?.name ?? 'A traveller';
}

/** Call inside the same transaction as the state change: both commit, or neither does. */
export async function createNotificationInTx(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    type: NotificationType;
    tripId: string;
    requestId: string;
    tripTitle: string;
    actorName: string;
  },
): Promise<string> {
  const { title, body } = renderNotification(input.type, {
    tripTitle: input.tripTitle,
    actorName: input.actorName,
  });
  const created = await tx.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title,
      body,
      tripId: input.tripId,
      requestId: input.requestId,
    },
    select: { id: true },
  });
  return created.id;
}

/** Fast path after commit. A failure is fine: the sweeper enqueues anything that was missed. */
export async function enqueueAfterCommit(notificationIds: string[]): Promise<void> {
  try {
    await enqueueNotificationEmails(notificationIds);
  } catch (err) {
    logger.warn({ err, notificationIds }, 'could not enqueue notification email; the sweeper will retry');
  }
}

export async function listNotifications(userId: string, unreadOnly: boolean) {
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId, ...(unreadOnly ? { readAt: null } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        tripId: true,
        requestId: true,
        readAt: true,
        createdAt: true,
      },
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { notifications, unreadCount };
}

export async function markRead(userId: string, id: string): Promise<void> {
  const result = await prisma.notification.updateMany({
    where: { id, userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (result.count === 0) {
    // Either already read (fine, idempotent) or not yours / not found.
    const exists = await prisma.notification.findFirst({ where: { id, userId }, select: { id: true } });
    if (!exists) throw new HttpError(404, 'Notification not found');
  }
}

export async function markAllRead(userId: string): Promise<void> {
  await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}
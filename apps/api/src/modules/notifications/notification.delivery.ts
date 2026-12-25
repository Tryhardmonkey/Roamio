import { logger } from '../../lib/logger.js';
import { sendMail } from '../../lib/mailer.js';
import { prisma } from '../../lib/prisma.js';
import { enqueueNotificationEmails } from '../../queue/queues.js';

const SWEEP_AFTER_MS = 60_000;
const SWEEP_BATCH = 200;

interface NotificationDelegate {
  findUnique(args: unknown): Promise<{
    title: string;
    body: string;
    emailState: string;
    user: { email: string };
  } | null>;
  findMany(args: unknown): Promise<Array<{ id: string }>>;
  update(args: unknown): Promise<unknown>;
  updateMany(args: unknown): Promise<{ count: number }>;
}

const notificationPrisma = (prisma as unknown as { notification: NotificationDelegate }).notification;

/**
 * Idempotent: the queue delivers at least once, so this can run twice for one notification.
 * Already-sent notifications are skipped, so a duplicate job does not send a duplicate email.
 */
export async function deliverNotificationEmail(notificationId: string): Promise<'sent' | 'skipped'> {
  const notification = await notificationPrisma.findUnique({
    where: { id: notificationId },
    include: { user: { select: { email: true } } },
  });
  if (!notification) return 'skipped'; // recipient deleted: nothing to do
  if (notification.emailState === 'SENT') return 'skipped';

  try {
    await sendMail({
      to: notification.user.email,
      subject: notification.title,
      text: `${notification.body}\n\n- Roamio`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    try {
      await notificationPrisma.updateMany({
        where: { id: notificationId },
        data: { emailAttempts: { increment: 1 }, lastError: message.slice(0, 500) },
      });
    } catch (updateErr) {
      logger.warn({ err: updateErr, notificationId }, 'could not record the failed email attempt');
    }
    throw err; // lets BullMQ schedule the retry
  }

  await notificationPrisma.update({
    where: { id: notificationId },
    data: { emailState: 'SENT', emailSentAt: new Date(), lastError: null, emailAttempts: { increment: 1 } },
  });
  return 'sent';
}

export async function markEmailFailed(notificationId: string, message: string): Promise<void> {
  await notificationPrisma.updateMany({
    where: { id: notificationId, emailState: { not: 'SENT' } },
    data: { emailState: 'FAILED', lastError: message.slice(0, 500) },
  });
}

/**
 * The outbox safety net: anything still PENDING after a minute was never enqueued (crash between
 * commit and enqueue, or Redis was down). Jobs that already exist are ignored by their jobId.
 */
export async function sweepPendingNotifications(): Promise<number> {
  const stale = await notificationPrisma.findMany({
    where: { emailState: 'PENDING', createdAt: { lt: new Date(Date.now() - SWEEP_AFTER_MS) } },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: SWEEP_BATCH,
  });
  if (stale.length === 0) return 0;
  await enqueueNotificationEmails(stale.map((n) => n.id));
  return stale.length;
}
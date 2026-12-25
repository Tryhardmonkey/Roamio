import { Worker, type Job } from 'bullmq';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import {
  deliverNotificationEmail,
  markEmailFailed,
  sweepPendingNotifications,
} from './modules/notifications/notification.delivery.js';
import { workerConnection } from './queue/connection.js';
import {
  JOB_NAMES,
  QUEUE_NAMES,
  closeQueues,
  getDeadLetterQueue,
  getNotificationsQueue,
  type DeadLetterData,
  type EmailJobData,
} from './queue/queues.js';

async function processor(job: Job): Promise<unknown> {
  switch (job.name) {
    case JOB_NAMES.email: {
      const { notificationId } = job.data as EmailJobData;
      const outcome = await deliverNotificationEmail(notificationId);
      logger.info(
        { jobId: job.id, notificationId, outcome, attempt: job.attemptsMade + 1 },
        'notification email processed',
      );
      return outcome;
    }
    case JOB_NAMES.sweep: {
      const enqueued = await sweepPendingNotifications();
      if (enqueued > 0) logger.info({ enqueued }, 'sweeper re-enqueued stale notifications');
      return enqueued;
    }
    default:
      throw new Error(`Unknown job name: ${job.name}`);
  }
}

const worker = new Worker(QUEUE_NAMES.notifications, processor, {
  connection: workerConnection(),
  concurrency: 5,
});

async function onJobFailed(job: Job | undefined, err: Error): Promise<void> {
  if (!job) return;
  const maxAttempts = job.opts.attempts ?? 1;
  logger.warn(
    { jobId: job.id, name: job.name, attempt: job.attemptsMade, maxAttempts, err: err.message },
    'job failed',
  );

  // Only the final failure of an email job goes to the dead-letter queue.
  if (job.name !== JOB_NAMES.email || job.attemptsMade < maxAttempts) return;

  const { notificationId } = job.data as EmailJobData;
  await markEmailFailed(notificationId, err.message);
  await getDeadLetterQueue().add('dead-email', {
    notificationId,
    error: err.message,
    attempts: job.attemptsMade,
    failedAt: new Date().toISOString(),
  } satisfies DeadLetterData);
  logger.error({ notificationId }, 'email exhausted its retries and was moved to the dead-letter queue');
}

worker.on('failed', (job, err) => {
  onJobFailed(job, err).catch((handlerErr: unknown) =>
    logger.error({ err: handlerErr }, 'failure handler crashed'),
  );
});
worker.on('error', (err) => logger.error({ err }, 'worker error'));

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'worker shutting down: letting active jobs finish');

  const forceExit = setTimeout(() => {
    logger.error('shutdown timed out; forcing exit');
    process.exit(1);
  }, 25_000);
  forceExit.unref();

  try {
    await worker.close(); // waits for in-flight jobs, takes no new ones
    await closeQueues();
    await prisma.$disconnect();
    logger.info('worker shut down cleanly');
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'error during shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

async function main(): Promise<void> {
  // Idempotent: restarting the worker updates the schedule instead of duplicating it.
  await getNotificationsQueue().upsertJobScheduler(
    'sweep-notifications',
    { every: 60_000 },
    { name: JOB_NAMES.sweep, opts: { removeOnComplete: true, removeOnFail: 20 } },
  );
  logger.info('notification worker started');
}

main().catch((err: unknown) => {
  logger.error({ err }, 'worker failed to start');
  process.exit(1);
});
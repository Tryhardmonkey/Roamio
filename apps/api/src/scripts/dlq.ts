import { prisma } from '../lib/prisma.js';
import {
  EMAIL_JOB_OPTIONS,
  JOB_NAMES,
  closeQueues,
  getDeadLetterQueue,
  getNotificationsQueue,
  type DeadLetterData,
} from '../queue/queues.js';

async function main(): Promise<void> {
  const command = process.argv[2];
  const deadLetters = await getDeadLetterQueue().getWaiting(0, 200);

  if (command === 'list') {
    console.log(`${deadLetters.length} dead letter(s)`);
    for (const job of deadLetters) {
      const d = job.data as DeadLetterData;
      console.log(`${d.notificationId}  attempts=${d.attempts}  failedAt=${d.failedAt}  error=${d.error}`);
    }
  } else if (command === 'retry-all') {
    for (const job of deadLetters) {
      const d = job.data as DeadLetterData;
      await prisma.notification.updateMany({
        where: { id: d.notificationId },
        data: { emailState: 'PENDING', emailAttempts: 0, lastError: null },
      });
      // The original job id still exists in the failed set, so the retry needs a fresh id.
      await getNotificationsQueue().add(
        JOB_NAMES.email,
        { notificationId: d.notificationId },
        { ...EMAIL_JOB_OPTIONS, jobId: `${d.notificationId}-retry-${Date.now()}` },
      );
      await job.remove();
      console.log(`re-queued ${d.notificationId}`);
    }
  } else {
    console.log('usage: npm run dlq -- list | retry-all');
  }

  await closeQueues();
  await prisma.$disconnect();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
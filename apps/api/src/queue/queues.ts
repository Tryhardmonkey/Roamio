import { Queue, type JobsOptions } from 'bullmq';
import { producerConnection } from './connection.js';

export const QUEUE_NAMES = { notifications: 'notifications', deadLetter: 'notifications-dead' } as const;
export const JOB_NAMES = { email: 'send-notification-email', sweep: 'sweep-notifications' } as const;

export interface EmailJobData {
  notificationId: string;
}

export interface DeadLetterData {
  notificationId: string;
  error: string;
  attempts: number;
  failedAt: string;
}

// 5 attempts, waiting 5s, 10s, 20s, 40s between them (about 75s in total).
export const EMAIL_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: { age: 3_600, count: 1_000 },
  removeOnFail: { age: 7 * 24 * 3_600 },
};

// Created on first use, so importing the app (e.g. in tests) never opens a Redis connection.
let notificationsQueue: Queue | undefined;
let deadLetterQueue: Queue | undefined;

export function getNotificationsQueue(): Queue {
  notificationsQueue ??= new Queue(QUEUE_NAMES.notifications, { connection: producerConnection() });
  return notificationsQueue;
}

export function getDeadLetterQueue(): Queue {
  deadLetterQueue ??= new Queue(QUEUE_NAMES.deadLetter, { connection: producerConnection() });
  return deadLetterQueue;
}

export async function closeQueues(): Promise<void> {
  await Promise.all([notificationsQueue?.close(), deadLetterQueue?.close()]);
}

/**
 * jobId = notification id: adding the same notification twice is a no-op while the job exists,
 * which makes the fast path and the sweeper safe to run together.
 */
export async function enqueueNotificationEmails(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  await getNotificationsQueue().addBulk(
    notificationIds.map((id) => ({
      name: JOB_NAMES.email,
      data: { notificationId: id } satisfies EmailJobData,
      opts: { ...EMAIL_JOB_OPTIONS, jobId: id },
    })),
  );
}
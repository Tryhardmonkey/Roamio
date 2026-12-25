import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  notification: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
}));
const sendMailMock = vi.hoisted(() => vi.fn());
const enqueueMock = vi.hoisted(() => vi.fn());

vi.mock('../../lib/prisma.js', () => ({ prisma: prismaMock }));
vi.mock('../../lib/mailer.js', () => ({ sendMail: sendMailMock }));
vi.mock('../../queue/queues.js', () => ({ enqueueNotificationEmails: enqueueMock }));
vi.mock('../../lib/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { deliverNotificationEmail, sweepPendingNotifications } from './notification.delivery.js';

const pending = {
  id: 'n1',
  title: 'Your request was accepted',
  body: 'Asha accepted your request.',
  emailState: 'PENDING',
  user: { email: 'rider@example.com' },
};

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.notification.update.mockResolvedValue({});
  prismaMock.notification.updateMany.mockResolvedValue({ count: 1 });
  sendMailMock.mockResolvedValue(undefined);
  enqueueMock.mockResolvedValue(undefined);
});

describe('deliverNotificationEmail', () => {
  it('sends the email and marks the notification SENT', async () => {
    prismaMock.notification.findUnique.mockResolvedValue(pending);

    expect(await deliverNotificationEmail('n1')).toBe('sent');
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'rider@example.com', subject: 'Your request was accepted' }),
    );
    expect(prismaMock.notification.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'n1' }, data: expect.objectContaining({ emailState: 'SENT' }) }),
    );
  });

  it('is idempotent: an already-sent notification is not emailed again', async () => {
    prismaMock.notification.findUnique.mockResolvedValue({ ...pending, emailState: 'SENT' });

    expect(await deliverNotificationEmail('n1')).toBe('skipped');
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('skips quietly when the notification no longer exists', async () => {
    prismaMock.notification.findUnique.mockResolvedValue(null);

    expect(await deliverNotificationEmail('gone')).toBe('skipped');
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('records the failed attempt and rethrows so the queue can retry', async () => {
    prismaMock.notification.findUnique.mockResolvedValue(pending);
    sendMailMock.mockRejectedValue(new Error('connect ECONNREFUSED'));

    await expect(deliverNotificationEmail('n1')).rejects.toThrow('ECONNREFUSED');
    expect(prismaMock.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ emailAttempts: { increment: 1 } }),
      }),
    );
    expect(prismaMock.notification.update).not.toHaveBeenCalled();
  });
});

describe('sweepPendingNotifications', () => {
  it('re-enqueues notifications that are still pending after a minute', async () => {
    prismaMock.notification.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);

    expect(await sweepPendingNotifications()).toBe(2);
    expect(enqueueMock).toHaveBeenCalledWith(['a', 'b']);
  });

  it('does nothing when nothing is stale', async () => {
    prismaMock.notification.findMany.mockResolvedValue([]);

    expect(await sweepPendingNotifications()).toBe(0);
    expect(enqueueMock).not.toHaveBeenCalled();
  });
});
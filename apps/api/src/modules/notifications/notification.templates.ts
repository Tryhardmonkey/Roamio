import type { NotificationType } from '@prisma/client';

export function renderNotification(
  type: NotificationType,
  ctx: { tripTitle: string; actorName: string },
): { title: string; body: string } {
  const trip = `"${ctx.tripTitle}"`;
  switch (type) {
    case 'REQUEST_CREATED':
      return { title: 'New request to join your trip', body: `${ctx.actorName} would like to join ${trip}.` };
    case 'REQUEST_ACCEPTED':
      return { title: 'Your request was accepted', body: `${ctx.actorName} accepted your request to join ${trip}.` };
    case 'REQUEST_DECLINED':
      return { title: 'Your request was declined', body: `${ctx.actorName} declined your request to join ${trip}.` };
    case 'REQUEST_CANCELLED':
      return { title: 'A request was withdrawn', body: `${ctx.actorName} withdrew their request to join ${trip}.` };
  }
}
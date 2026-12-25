import type { NotificationType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { renderNotification } from './notification.templates.js';

const TYPES: NotificationType[] = [
  'REQUEST_CREATED',
  'REQUEST_ACCEPTED',
  'REQUEST_DECLINED',
  'REQUEST_CANCELLED',
];

describe('renderNotification', () => {
  it('mentions the trip and the other person for every type', () => {
    for (const type of TYPES) {
      const { title, body } = renderNotification(type, { tripTitle: 'Goa beaches', actorName: 'Asha' });
      expect(title.length).toBeGreaterThan(0);
      expect(body).toContain('Goa beaches');
      expect(body).toContain('Asha');
      expect(body).not.toContain('undefined');
    }
  });

  it('gives each type its own title', () => {
    const titles = TYPES.map((t) => renderNotification(t, { tripTitle: 'x', actorName: 'y' }).title);
    expect(new Set(titles).size).toBe(TYPES.length);
  });
});
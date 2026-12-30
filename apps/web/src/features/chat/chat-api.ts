import { api } from '../../lib/api';
import type { MessagesPage } from './chat-types';

export const chatApi = {
  history: (tripId: string, cursor?: string) =>
    api.get<MessagesPage>(
      `/trips/${tripId}/messages?limit=30${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
};
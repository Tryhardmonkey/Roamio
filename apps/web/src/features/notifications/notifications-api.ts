import { api } from '../../lib/api';

export type NotificationType =
  | 'REQUEST_CREATED'
  | 'REQUEST_ACCEPTED'
  | 'REQUEST_DECLINED'
  | 'REQUEST_CANCELLED';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  tripId: string | null;
  requestId: string | null;
  readAt: string | null;
  createdAt: string;
}

export const notificationsApi = {
  list: () => api.get<{ notifications: AppNotification[]; unreadCount: number }>('/notifications'),
  markRead: (id: string) => api.post<void>(`/notifications/${id}/read`),
  markAllRead: () => api.post<void>('/notifications/read-all'),
};
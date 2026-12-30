import { api } from '../../lib/api';

export type RequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';

export interface MyRequest {
  id: string;
  tripId: string;
  message: string | null;
  status: RequestStatus;
  createdAt: string;
  respondedAt: string | null;
  tripTitle: string;
  destinationName: string;
  startDate: string;
  endDate: string;
  tripStatus: string;
}

export interface TripRequest {
  id: string;
  tripId: string;
  senderId: string;
  message: string | null;
  status: RequestStatus;
  createdAt: string;
  respondedAt: string | null;
  senderName: string | null;
  interests: string[];
}

export const requestsApi = {
  create: (tripId: string, message: string) =>
    api.post<{ request: { id: string; status: RequestStatus } }>(`/trips/${tripId}/requests`, {
      message: message.trim() === '' ? undefined : message.trim(),
    }),
  mine: () => api.get<{ requests: MyRequest[] }>('/requests/mine'),
  forTrip: (tripId: string) => api.get<{ requests: TripRequest[] }>(`/trips/${tripId}/requests`),
  accept: (id: string) => api.post<unknown>(`/requests/${id}/accept`),
  decline: (id: string) => api.post<unknown>(`/requests/${id}/decline`),
  cancel: (id: string) => api.post<unknown>(`/requests/${id}/cancel`),
};
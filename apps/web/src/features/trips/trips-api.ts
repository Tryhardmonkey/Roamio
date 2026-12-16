import { api } from '../../lib/api';
import type { GeoPoint, Pace } from '../profile/profile-api';

export const SEARCH_PAGE_SIZE = 12;

export interface Trip {
  id: string;
  ownerId: string;
  title: string;
  description: string | null;
  destinationName: string;
  destination: GeoPoint | null;
  startDate: string;
  endDate: string;
  budgetMin: number;
  budgetMax: number;
  maxCompanions: number;
  pace: string;
  status: string;
  createdAt: string;
}

export interface TripWithDistance extends Trip {
  distanceKm: number | null;
}

export interface TripInput {
  title: string;
  description?: string;
  destinationName: string;
  destination: GeoPoint;
  startDate: string;
  endDate: string;
  budgetMin: number;
  budgetMax: number;
  maxCompanions: number;
  pace: Pace;
}

export interface SearchFilters {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  from?: string;
  to?: string;
  minBudget?: number;
  maxBudget?: number;
  pace?: Pace;
}

export interface SearchPage {
  trips: TripWithDistance[];
  nextCursor: string | null;
}

export interface TripMatch {
  trip: Trip;
  ownerName: string | null;
  score: number;
  components: { dates: number; budget: number; proximity: number; interests: number };
  overlapDays: number;
  distanceKm: number | null;
  sharedInterests: string[];
}

function toQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') qs.set(key, String(value));
  }
  const text = qs.toString();
  return text ? `?${text}` : '';
}

export const tripsApi = {
  create: (input: TripInput) => api.post<{ trip: Trip }>('/trips', input),
  get: (id: string) => api.get<{ trip: Trip }>(`/trips/${id}`),
  mine: () => api.get<{ trips: Trip[] }>('/trips/mine'),
  remove: (id: string) => api.delete<void>(`/trips/${id}`),
  search: (filters: SearchFilters, cursor?: string) =>
    api.get<SearchPage>(`/trips${toQuery({ ...filters, limit: SEARCH_PAGE_SIZE, cursor })}`),
  matches: (id: string) => api.get<{ matches: TripMatch[] }>(`/trips/${id}/matches?limit=20`),
};
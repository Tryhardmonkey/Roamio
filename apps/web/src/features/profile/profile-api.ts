import { api } from '../../lib/api';

// Must match the TravelPace enum in apps/api/prisma/schema.prisma
export const PACES = ['RELAXED', 'BALANCED', 'ADVENTUROUS'] as const;
export type Pace = (typeof PACES)[number];

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Profile {
  displayName: string;
  bio: string | null;
  interests: string[];
  pace: Pace;
  homeCity: string | null;
  homeLocation: GeoPoint | null;
}

export interface ProfileInput {
  displayName: string;
  bio: string;
  interests: string[];
  pace: Pace;
  homeCity: string | null;
  homeLocation: GeoPoint | null;
}

export const PROFILE_QUERY_KEY = ['profile', 'me'] as const;

// Response shape is kept as { profile } so the cache entry matches what the
// home page already stores under the same query key.
export const profileApi = {
  getMe: () => api.get<{ profile: Profile }>('/profiles/me'),
  updateMe: (input: ProfileInput) => api.put<{ profile: Profile }>('/profiles/me', input),
};
import { create } from 'zustand';

export interface AuthUser {
  id: string;
  email: string;
}

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthState {
  status: Status;
  accessToken: string | null;
  user: AuthUser | null;
  setSession: (user: AuthUser, accessToken: string) => void;
  setAccessToken: (accessToken: string) => void;
  clear: () => void;
}

// The access token lives only in memory: a page reload loses it on purpose,
// and the httpOnly refresh cookie restores it (see features/auth/session.ts).
export const useAuthStore = create<AuthState>()((set) => ({
  status: 'loading',
  accessToken: null,
  user: null,
  setSession: (user, accessToken) => set({ status: 'authenticated', user, accessToken }),
  setAccessToken: (accessToken) => set({ accessToken }),
  clear: () => set({ status: 'anonymous', user: null, accessToken: null }),
}));
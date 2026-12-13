import { api } from '../../lib/api';
import type { AuthUser } from '../../stores/auth-store';

export interface Credentials {
  email: string;
  password: string;
}

interface AuthResponse {
  user: AuthUser;
  accessToken: string;
}

export const authApi = {
  register: (input: Credentials) =>
    api.post<AuthResponse>('/auth/register', input, { skipRefresh: true }),
  login: (input: Credentials) =>
    api.post<AuthResponse>('/auth/login', input, { skipRefresh: true }),
  logout: () => api.post<void>('/auth/logout', undefined, { skipRefresh: true }),
  me: () => api.get<{ user: AuthUser }>('/auth/me'),
};
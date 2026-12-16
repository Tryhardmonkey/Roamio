import { useAuthStore } from '../stores/auth-store';

const BASE_URL = '/api';

export interface FieldIssue {
  path: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly details: FieldIssue[];

  constructor(status: number, message: string, details: FieldIssue[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Auth endpoints must not trigger refresh-and-retry on 401. */
  skipRefresh?: boolean;
}

function rawRequest(path: string, options: RequestOptions, token: string | null) {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  return fetch(`${BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    credentials: 'same-origin', // sends the httpOnly refresh cookie
  });
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as { error?: string; details?: FieldIssue[] };
    return new ApiError(res.status, data.error ?? res.statusText, data.details ?? []);
  } catch {
    return new ApiError(res.status, res.statusText);
  }
}

async function doRefresh(): Promise<string | null> {
  try {
    const res = await rawRequest('/auth/refresh', { method: 'POST' }, null);
    if (!res.ok) return null;
    const data = (await res.json()) as { accessToken: string };
    useAuthStore.getState().setAccessToken(data.accessToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

// Single flight: refresh tokens are one-time-use (rotation), so if several requests
// get a 401 together they must share ONE refresh call. A second call with the same
// cookie would be rejected by the server and log the user out.
let refreshInFlight: Promise<string | null> | null = null;

export function refreshAccessToken(): Promise<string | null> {
  refreshInFlight ??= doRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let res = await rawRequest(path, options, useAuthStore.getState().accessToken);

  if (res.status === 401 && !options.skipRefresh) {
    const fresh = await refreshAccessToken();
    if (fresh) {
      res = await rawRequest(path, options, fresh);
    } else {
      useAuthStore.getState().clear();
    }
  }

  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown, options?: Pick<RequestOptions, 'skipRefresh'>) =>
    request<T>(path, { method: 'POST', body, ...options }),
  put: <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

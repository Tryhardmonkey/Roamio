import { refreshAccessToken } from '../../lib/api';
import { useAuthStore } from '../../stores/auth-store';
import { authApi } from './auth-api';

// Runs once per page load. Module-level, so React StrictMode's double-invoked
// effect in development doesn't fire two refreshes.
let bootstrapPromise: Promise<void> | null = null;

export function bootstrapSession(): Promise<void> {
  bootstrapPromise ??= (async () => {
    const { setSession, clear } = useAuthStore.getState();

    const token = await refreshAccessToken();
    if (!token) {
      clear();
      return;
    }
    try {
      const { user } = await authApi.me();
      setSession(user, token);
    } catch {
      clear();
    }
  })();
  return bootstrapPromise;
}
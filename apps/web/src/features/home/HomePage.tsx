import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../auth/auth-api';
import { ApiError, api } from '../../lib/api';
import { useAuthStore } from '../../stores/auth-store';

export function HomePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);

  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => api.get<unknown>('/health'),
  });

  const profile = useQuery({
    queryKey: ['profile', 'me'],
    queryFn: () => api.get<unknown>('/profiles/me'),
    retry: false,
  });

  const logout = useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      clear();
      queryClient.clear();
      navigate('/login', { replace: true });
    },
  });

  const profileStatus = profile.isPending
    ? 'loading…'
    : profile.error instanceof ApiError && profile.error.status === 404
      ? 'no profile yet (404)'
      : profile.error
        ? `error: ${profile.error.message}`
        : 'loaded';

  return (
    <main className="mx-auto mt-16 w-full max-w-xl space-y-4 px-4">
      <h1 className="text-2xl font-semibold text-slate-900">Roamio</h1>
      <p className="text-slate-700">Signed in as {user?.email}</p>
      <p className="text-sm text-slate-600">API health: {JSON.stringify(health.data ?? null)}</p>
      <p className="text-sm text-slate-600">Profile: {profileStatus}</p>

      <div className="flex gap-3">
        <button
          onClick={() => void profile.refetch()}
          className="rounded border border-slate-300 px-3 py-2 text-sm"
        >
          Refetch /profiles/me
        </button>
        <button
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
          className="rounded bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-60"
        >
          Log out
        </button>
        <Link 
            to="/profile"   
            className="rounded border border-slate-300 px-3 py-2 text-sm">
            Edit profile
        </Link>
      </div>
    </main>
  );
}
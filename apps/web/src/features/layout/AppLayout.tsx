import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth-store';
import { useRealtimeStore } from '../../stores/realtime-store';
import { authApi } from '../auth/auth-api';
import { NotificationBell } from '../notifications/NotificationBell';
import { RealtimeBridge } from '../realtime/RealtimeBridge';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm ${isActive ? 'font-semibold text-slate-900' : 'text-slate-600'}`;

export function AppLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clear = useAuthStore((s) => s.clear);
  const connected = useRealtimeStore((s) => s.connected);

  const logout = useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      clear();
      queryClient.clear();
      navigate('/login', { replace: true });
    },
  });

  return (
    <>
      <RealtimeBridge />
      <nav className="flex items-center gap-4 border-b border-slate-200 px-4 py-3">
        <span className="font-semibold text-slate-900">Roamio</span>
        <NavLink to="/" end className={linkClass}>
          Home
        </NavLink>
        <NavLink to="/trips" end className={linkClass}>
          My trips
        </NavLink>
        <NavLink to="/search" className={linkClass}>
          Find trips
        </NavLink>
        <NavLink to="/requests" className={linkClass}>
          Requests
        </NavLink>
        <NavLink to="/profile" className={linkClass}>
          Profile
        </NavLink>

        <div className="ml-auto flex items-center gap-4">
          <span
            title={connected ? 'Live updates connected' : 'Live updates disconnected'}
            className={`h-2 w-2 rounded-full ${connected ? 'bg-green-500' : 'bg-slate-300'}`}
          />
          <NotificationBell />
          <button onClick={() => logout.mutate()} className="text-sm text-slate-600 underline">
            Log out
          </button>
        </div>
      </nav>
      <Outlet />
    </>
  );
}
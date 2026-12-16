import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { authApi } from '../auth/auth-api';
import { useAuthStore } from '../../stores/auth-store';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm ${isActive ? 'font-semibold text-slate-900' : 'text-slate-600'}`;

export function AppLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clear = useAuthStore((s) => s.clear);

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
        <NavLink to="/profile" className={linkClass}>
          Profile
        </NavLink>
        <button onClick={() => logout.mutate()} className="ml-auto text-sm text-slate-600 underline">
          Log out
        </button>
      </nav>
      <Outlet />
    </>
  );
}
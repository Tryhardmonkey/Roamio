import { useMutation } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth-store';
import { AuthForm } from './AuthForm';
import { authApi } from './auth-api';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuthStore((s) => s.setSession);
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: ({ user, accessToken }) => {
      setSession(user, accessToken);
      navigate(from, { replace: true });
    },
  });

  return (
    <AuthForm
      title="Log in to Roamio"
      submitLabel="Log in"
      isPending={login.isPending}
      error={login.error}
      onSubmit={(values) => login.mutate(values)}
      footer={
        <>
          No account?{' '}
          <Link to="/register" className="font-medium underline">
            Register
          </Link>
        </>
      }
    />
  );
}
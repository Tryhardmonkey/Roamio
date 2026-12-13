import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth-store';
import { AuthForm } from './AuthForm';
import { authApi } from './auth-api';

export function RegisterPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);

  const register = useMutation({
    mutationFn: authApi.register,
    onSuccess: ({ user, accessToken }) => {
      setSession(user, accessToken);
      navigate('/', { replace: true });
    },
  });

  return (
    <AuthForm
      title="Create your account"
      submitLabel="Register"
      minPasswordLength={8}
      isPending={register.isPending}
      error={register.error}
      onSubmit={(values) => register.mutate(values)}
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-medium underline">
            Log in
          </Link>
        </>
      }
    />
  );
}
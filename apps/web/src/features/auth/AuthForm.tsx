import { useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../../lib/api';
import type { Credentials } from './auth-api';

interface Props {
  title: string;
  submitLabel: string;
  isPending: boolean;
  error: Error | null;
  minPasswordLength?: number;
  footer: ReactNode;
  onSubmit: (values: Credentials) => void;
}

export function AuthForm({
  title,
  submitLabel,
  isPending,
  error,
  minPasswordLength = 1,
  footer,
  onSubmit,
}: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSubmit({ email, password });
  }

  return (
    <main className="mx-auto mt-24 w-full max-w-sm px-4">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">{title}</h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm font-medium text-slate-700">
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>

        <label className="block text-sm font-medium text-slate-700">
          Password
          <input
            type="password"
            required
            minLength={minPasswordLength}
            autoComplete={minPasswordLength > 1 ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>

        {error && (
          <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
            <p>{error.message}</p>
            {error instanceof ApiError && error.details.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {error.details.map((d) => (
                  <li key={d.path + d.message}>
                    {d.path}: {d.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded bg-slate-900 py-2 font-medium text-white disabled:opacity-60"
        >
          {isPending ? 'Please wait…' : submitLabel}
        </button>
      </form>

      <p className="mt-4 text-sm text-slate-600">{footer}</p>
    </main>
  );
}
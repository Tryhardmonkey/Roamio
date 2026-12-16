import { ApiError } from '../lib/api';

export function ErrorAlert({ error }: { error: Error | string | null }) {
  if (!error) return null;
  const message = typeof error === 'string' ? error : error.message;
  const details = error instanceof ApiError ? error.details : [];

  return (
    <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
      <p>{message}</p>
      {details.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {details.map((d) => (
            <li key={d.path + d.message}>
              {d.path}: {d.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
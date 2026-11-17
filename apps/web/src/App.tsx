import { useQuery } from '@tanstack/react-query';
import { apiGet } from './lib/api';

type HealthResponse = {
  status: string;
  uptime: number;
  timestamp: string;
};

export default function App() {
  const { data, isPending, isError, error } = useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<HealthResponse>('/health'),
  });

  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-3xl font-bold">Roamio</h1>
      <p className="mt-4 text-sm text-gray-600">API status:</p>

      {isPending && <p>Checking...</p>}
      {isError && <p className="text-red-600">Error: {error.message}</p>}
      {data && (
        <pre className="mt-2 rounded bg-gray-100 p-4 text-sm">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </main>
  );
}
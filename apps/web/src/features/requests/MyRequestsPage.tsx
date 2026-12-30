import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { timeAgo } from '../../lib/time';
import { secondaryButton } from '../../lib/ui';
import { requestsApi } from './requests-api';
import { StatusBadge } from './StatusBadge';

export function MyRequestsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['requests', 'mine'], queryFn: requestsApi.mine });
  const cancel = useMutation({
    mutationFn: requestsApi.cancel,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['requests'] }),
  });

  return (
    <main className="mx-auto mt-8 w-full max-w-2xl space-y-4 px-4 pb-12">
      <h1 className="text-2xl font-semibold text-slate-900">My requests</h1>

      {query.isPending && <p className="text-slate-500">Loading…</p>}
      <ErrorAlert error={query.error ?? cancel.error} />

      {query.data?.requests.length === 0 && (
        <p className="text-slate-600">
          You haven't asked to join any trips yet. <Link to="/search" className="underline">Find trips</Link>
        </p>
      )}

      {query.data?.requests.map((r) => (
        <article key={r.id} className="rounded border border-slate-200 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">{r.tripTitle}</h2>
              <p className="text-sm text-slate-600">
                {r.destinationName} · {r.startDate} to {r.endDate}
              </p>
            </div>
            <StatusBadge status={r.status} />
          </div>

          {r.message && <p className="mt-2 text-sm text-slate-700">"{r.message}"</p>}
          <p className="mt-1 text-xs text-slate-400">Sent {timeAgo(r.createdAt)}</p>
          {r.status === 'PENDING' && r.tripStatus === 'CLOSED' && (
            <p className="mt-1 text-xs text-amber-700">This trip is currently full. You stay on the list if a seat frees up.</p>
          )}

          <div className="mt-3 flex gap-2">
            {r.status === 'ACCEPTED' && (
              <Link to={`/trips/${r.tripId}/chat`} className={secondaryButton}>
                Open chat
              </Link>
            )}
            {(r.status === 'PENDING' || r.status === 'ACCEPTED') && (
              <button
                className={secondaryButton}
                disabled={cancel.isPending}
                onClick={() => {
                  if (window.confirm(r.status === 'ACCEPTED' ? 'Leave this trip?' : 'Withdraw this request?')) {
                    cancel.mutate(r.id);
                  }
                }}
              >
                {r.status === 'ACCEPTED' ? 'Leave trip' : 'Withdraw'}
              </button>
            )}
          </div>
        </article>
      ))}
    </main>
  );
}
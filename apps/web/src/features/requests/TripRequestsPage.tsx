import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { timeAgo } from '../../lib/time';
import { primaryButton, secondaryButton } from '../../lib/ui';
import { tripsApi } from '../trips/trips-api';
import { requestsApi, type RequestStatus } from './requests-api';
import { StatusBadge } from './StatusBadge';

const ORDER: Record<RequestStatus, number> = { PENDING: 0, ACCEPTED: 1, DECLINED: 2, CANCELLED: 3 };

export function TripRequestsPage() {
  const { id = '' } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const trip = useQuery({ queryKey: ['trips', 'detail', id], queryFn: () => tripsApi.get(id), retry: false });
  const requests = useQuery({
    queryKey: ['requests', 'trip', id],
    queryFn: () => requestsApi.forTrip(id),
    retry: false,
  });

  const act = useMutation({
    mutationFn: ({ requestId, action }: { requestId: string; action: 'accept' | 'decline' }) =>
      requestsApi[action](requestId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
      void queryClient.invalidateQueries({ queryKey: ['trips'] }); // the trip may have just filled up
    },
  });

  const list = [...(requests.data?.requests ?? [])].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const accepted = list.filter((r) => r.status === 'ACCEPTED').length;
  const capacity = trip.data?.trip.maxCompanions;

  return (
    <main className="mx-auto mt-8 w-full max-w-2xl space-y-4 px-4 pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Requests</h1>
          {trip.data && (
            <p className="text-sm text-slate-600">
              {trip.data.trip.title} · {accepted}
              {capacity !== undefined ? ` / ${capacity}` : ''} seats filled
              {trip.data.trip.status === 'CLOSED' ? ' (full)' : ''}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Link to={`/trips/${id}/chat`} className={secondaryButton}>
            Open chat
          </Link>
          <Link to="/trips" className="self-center text-sm underline">
            My trips
          </Link>
        </div>
      </div>

      {requests.isPending && <p className="text-slate-500">Loading…</p>}
      <ErrorAlert error={requests.error ?? act.error} />
      {requests.data && list.length === 0 && <p className="text-slate-600">No requests yet.</p>}

      {list.map((r) => (
        <article key={r.id} className="rounded border border-slate-200 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">{r.senderName ?? 'A traveller'}</h2>
              <p className="text-xs text-slate-400">Sent {timeAgo(r.createdAt)}</p>
            </div>
            <StatusBadge status={r.status} />
          </div>

          {r.message && <p className="mt-2 text-sm text-slate-700">"{r.message}"</p>}
          {r.interests.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-1.5">
              {r.interests.map((interest) => (
                <span key={interest} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">
                  {interest}
                </span>
              ))}
            </p>
          )}

          {r.status === 'PENDING' && (
            <div className="mt-3 flex gap-2">
              <button
                className={primaryButton}
                disabled={act.isPending}
                onClick={() => act.mutate({ requestId: r.id, action: 'accept' })}
              >
                Accept
              </button>
              <button
                className={secondaryButton}
                disabled={act.isPending}
                onClick={() => act.mutate({ requestId: r.id, action: 'decline' })}
              >
                Decline
              </button>
            </div>
          )}
        </article>
      ))}
    </main>
  );
}
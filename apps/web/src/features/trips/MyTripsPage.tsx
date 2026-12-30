import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { secondaryButton } from '../../lib/ui';
import { TripCard } from './TripCard';
import { tripsApi } from './trips-api';

export function MyTripsPage() {
  const queryClient = useQueryClient();

  const trips = useQuery({ queryKey: ['trips', 'mine'], queryFn: tripsApi.mine });

  const remove = useMutation({
    mutationFn: tripsApi.remove,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['trips'] }),
  });

  return (
    <main className="mx-auto mt-8 w-full max-w-2xl space-y-4 px-4 pb-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">My trips</h1>
        <Link to="/trips/new" className="rounded bg-slate-900 px-3 py-2 text-sm text-white">
          New trip
        </Link>
      </div>

      {trips.isPending && <p className="text-slate-500">Loading…</p>}
      <ErrorAlert error={trips.error ?? remove.error} />

      {trips.data?.trips.length === 0 && (
        <p className="text-slate-600">No trips yet. Create one to start finding companions.</p>
      )}

      {trips.data?.trips.map((trip) => (
        <TripCard
          key={trip.id}
          trip={trip}
          actions={
            <>
              <Link to={`/trips/${trip.id}/matches`} className={secondaryButton}>
                Find matches
              </Link>
              <button
                className={secondaryButton}
                disabled={remove.isPending}
                onClick={() => {
                  if (window.confirm(`Delete "${trip.title}"?`)) remove.mutate(trip.id);
                }}
              >
                Delete
              </button>
              <Link to={`/trips/${trip.id}/requests`} className={secondaryButton}>
                Requests
              </Link>
              <Link to={`/trips/${trip.id}/chat`} className={secondaryButton}>
                Chat
              </Link>
            </>
          }
        />
      ))}
    </main>
  );
}
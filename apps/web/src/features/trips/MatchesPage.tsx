import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { TripCard } from './TripCard';
import { tripsApi, type TripMatch } from './trips-api';
import { RequestToJoin } from '../requests/RequestToJoin';

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs text-slate-600">
        <span>{label}</span>
        <span>{Math.round(value * 100)}%</span>
      </div>
      <div className="h-1.5 rounded bg-slate-200">
        <div className="h-1.5 rounded bg-slate-900" style={{ width: `${value * 100}%` }} />
      </div>
    </div>
  );
}

function MatchCard({ match }: { match: TripMatch }) {
  return (
    <div className="space-y-3 rounded border border-slate-200 p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-700">
          {match.ownerName ?? 'Another traveller'} · {match.overlapDays} shared day
          {match.overlapDays === 1 ? '' : 's'}
          {match.distanceKm !== null && ` · ${match.distanceKm} km apart`}
        </p>
        <span className="rounded bg-slate-900 px-3 py-1 text-lg font-semibold text-white">
          {match.score}
        </span>
      </div>

      <TripCard trip={match.trip} actions={<RequestToJoin tripId={match.trip.id} />} />

      <div className="grid grid-cols-2 gap-3">
        <ScoreBar label="Dates" value={match.components.dates} />
        <ScoreBar label="Proximity" value={match.components.proximity} />
        <ScoreBar label="Budget" value={match.components.budget} />
        <ScoreBar label="Interests" value={match.components.interests} />
      </div>

      {match.sharedInterests.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          Shared interests:
          {match.sharedInterests.map((interest) => (
            <span key={interest} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">
              {interest}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

export function MatchesPage() {
  const { id = '' } = useParams<{ id: string }>();

  const trip = useQuery({ queryKey: ['trips', 'detail', id], queryFn: () => tripsApi.get(id), retry: false });
  const matches = useQuery({ queryKey: ['trips', 'matches', id], queryFn: () => tripsApi.matches(id), retry: false });

  return (
    <main className="mx-auto mt-8 w-full max-w-2xl space-y-4 px-4 pb-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">
          Matches{trip.data ? ` for ${trip.data.trip.title}` : ''}
        </h1>
        <Link to="/trips" className="text-sm underline">
          My trips
        </Link>
      </div>

      {matches.isPending && <p className="text-slate-500">Finding matches…</p>}
      <ErrorAlert error={matches.error} />

      {matches.data?.matches.length === 0 && (
        <p className="text-slate-600">
          No matches yet. Matches need overlapping dates and a destination within 300 km.
        </p>
      )}

      {matches.data?.matches.map((match) => (
        <MatchCard key={match.trip.id} match={match} />
      ))}
    </main>
  );
}
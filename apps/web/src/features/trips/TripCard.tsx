import type { ReactNode } from 'react';
import type { Trip } from './trips-api';

interface Props {
  trip: Trip & { distanceKm?: number | null };
  actions?: ReactNode;
}

export function TripCard({ trip, actions }: Props) {
  return (
    <article className="rounded border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">{trip.title}</h2>
          <p className="text-sm text-slate-600">{trip.destinationName}</p>
        </div>
        {trip.distanceKm != null && (
          <span className="whitespace-nowrap rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">
            {trip.distanceKm} km away
          </span>
        )}
      </div>

      <p className="mt-2 text-sm text-slate-700">
        {trip.startDate} to {trip.endDate} · budget {trip.budgetMin}–{trip.budgetMax} · up to{' '}
        {trip.maxCompanions} companion{trip.maxCompanions === 1 ? '' : 's'} ·{' '}
        {trip.pace.toLowerCase()} pace
      </p>
      {trip.description && <p className="mt-2 text-sm text-slate-600">{trip.description}</p>}

      {actions && <div className="mt-3 flex gap-2">{actions}</div>}
    </article>
  );
}
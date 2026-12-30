import { useState, type FormEvent } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ErrorAlert } from '../../components/ErrorAlert';
import { parseCoordinates } from '../../lib/geo';
import { inputClass, labelClass, primaryButton, secondaryButton } from '../../lib/ui';
import { PACES, type Pace } from '../profile/profile-api';
import { DestinationPicker } from './DestinationPicker';
import { TripCard } from './TripCard';
import { tripsApi, type SearchFilters } from './trips-api';
import { RequestToJoin } from '../requests/RequestToJoin';

function optionalNumber(text: string): number | undefined | 'invalid' {
  if (text.trim() === '') return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : 'invalid';
}

export function SearchPage() {
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [radiusKm, setRadiusKm] = useState('50');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [minBudget, setMinBudget] = useState('');
  const [maxBudget, setMaxBudget] = useState('');
  const [pace, setPace] = useState<Pace | ''>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Filters only change on submit, so typing doesn't fire a request per keystroke.
  const [applied, setApplied] = useState<SearchFilters>({});

  const query = useInfiniteQuery({
    queryKey: ['trips', 'search', applied],
    queryFn: ({ pageParam }) => tripsApi.search(applied, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    retry: false,
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const point = parseCoordinates(lat, lng);
    const radius = optionalNumber(radiusKm);
    const min = optionalNumber(minBudget);
    const max = optionalNumber(maxBudget);

    if (point === 'invalid') {
      setFormError('Enter both latitude and longitude with valid values, or leave both empty.');
      return;
    }
    if (radius === 'invalid' || min === 'invalid' || max === 'invalid') {
      setFormError('Radius and budgets must be numbers.');
      return;
    }
    if (from && to && from > to) {
      setFormError('"From" must be on or before "to".');
      return;
    }
    if (min !== undefined && max !== undefined && min > max) {
      setFormError('Minimum budget must not exceed maximum budget.');
      return;
    }

    setApplied({
      lat: point?.lat,
      lng: point?.lng,
      radiusKm: point ? radius : undefined,
      from: from || undefined,
      to: to || undefined,
      minBudget: min,
      maxBudget: max,
      pace: pace || undefined,
    });
  }

  function reset() {
    setLat('');
    setLng('');
    setRadiusKm('50');
    setFrom('');
    setTo('');
    setMinBudget('');
    setMaxBudget('');
    setPace('');
    setFormError(null);
    setApplied({});
  }

  const trips = query.data?.pages.flatMap((page) => page.trips) ?? [];
  const sortedByDistance = applied.lat !== undefined;

  return (
    <main className="mx-auto mt-8 w-full max-w-2xl space-y-4 px-4 pb-12">
      <h1 className="text-2xl font-semibold text-slate-900">Find trips</h1>

      <form onSubmit={handleSubmit} className="space-y-3 rounded border border-slate-200 p-4">
        <DestinationPicker
          onPick={(d) => {
            setLat(String(d.lat));
            setLng(String(d.lng));
          }}
        />

        <div className="grid grid-cols-3 gap-3">
          <label className={labelClass}>
            Latitude
            <input inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            Longitude
            <input inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            Radius (km)
            <input inputMode="decimal" value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)} className={inputClass} />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            From
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            To
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <label className={labelClass}>
            Min budget
            <input inputMode="numeric" value={minBudget} onChange={(e) => setMinBudget(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            Max budget
            <input inputMode="numeric" value={maxBudget} onChange={(e) => setMaxBudget(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            Pace
            <select value={pace} onChange={(e) => setPace(e.target.value as Pace | '')} className={inputClass}>
              <option value="">Any</option>
              {PACES.map((p) => (
                <option key={p} value={p}>
                  {p.charAt(0) + p.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </label>
        </div>

        <ErrorAlert error={formError} />

        <div className="flex gap-3">
          <button type="submit" className={primaryButton}>
            Search
          </button>
          <button type="button" onClick={reset} className={secondaryButton}>
            Reset
          </button>
        </div>
      </form>

      {query.isPending && <p className="text-slate-500">Searching…</p>}
      <ErrorAlert error={query.error} />

      {query.isSuccess && trips.length === 0 && (
        <p className="text-slate-600">No trips match these filters.</p>
      )}

      {query.isSuccess && trips.length > 0 && (
        <p className="text-sm text-slate-500">
          {sortedByDistance ? 'Nearest first' : 'Earliest start date first'}
        </p>
      )}

      {trips.map((trip) => (
        <TripCard key={trip.id} trip={trip} actions={<RequestToJoin tripId={trip.id} />} />
      ))}

      {query.hasNextPage && (
        <button onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage} className={secondaryButton}>
          {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </main>
  );
}
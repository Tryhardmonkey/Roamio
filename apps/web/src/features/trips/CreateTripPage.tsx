import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorAlert } from '../../components/ErrorAlert';
import { parseCoordinates } from '../../lib/geo';
import { inputClass, labelClass, primaryButton } from '../../lib/ui';
import { PACES, type Pace } from '../profile/profile-api';
import { DestinationPicker } from './DestinationPicker';
import { tripsApi, type TripInput } from './trips-api';

export function CreateTripPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [destinationName, setDestinationName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [maxCompanions, setMaxCompanions] = useState('1');
  const [pace, setPace] = useState<Pace>('BALANCED');
  const [formError, setFormError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: tripsApi.create,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['trips'] });
      navigate('/trips');
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const destination = parseCoordinates(lat, lng);
    if (destination === null || destination === 'invalid') {
      setFormError('Enter a valid latitude and longitude, or quick-pick a destination.');
      return;
    }
    if (endDate < startDate) {
      setFormError('The end date must be on or after the start date.');
      return;
    }
    const min = Number(budgetMin);
    const max = Number(budgetMax);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < min) {
      setFormError('Budget must be whole numbers, with the maximum at least the minimum.');
      return;
    }
    const companions = Number(maxCompanions);
    if (!Number.isInteger(companions) || companions < 1 || companions > 10) {
      setFormError('Companions must be a whole number from 1 to 10.');
      return;
    }

    const input: TripInput = {
      title,
      description: description.trim() === '' ? undefined : description,
      destinationName,
      destination,
      startDate,
      endDate,
      budgetMin: min,
      budgetMax: max,
      maxCompanions: companions,
      pace,
    };
    create.mutate(input);
  }

  return (
    <main className="mx-auto mt-8 w-full max-w-xl space-y-4 px-4 pb-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">New trip</h1>
        <Link to="/trips" className="text-sm underline">
          Cancel
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className={labelClass}>
          Title
          <input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </label>

        <label className={labelClass}>
          Description (optional)
          <textarea rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </label>

        <DestinationPicker
          onPick={(d) => {
            setDestinationName(d.name);
            setLat(String(d.lat));
            setLng(String(d.lng));
          }}
        />

        <label className={labelClass}>
          Destination name
          <input required maxLength={100} value={destinationName} onChange={(e) => setDestinationName(e.target.value)} className={inputClass} />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Latitude
            <input required inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            Longitude
            <input required inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} className={inputClass} />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Start date
            <input required type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            End date
            <input required type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputClass} />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Budget min
            <input required inputMode="numeric" value={budgetMin} onChange={(e) => setBudgetMin(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            Budget max
            <input required inputMode="numeric" value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} className={inputClass} />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Max companions (1–10)
            <input required inputMode="numeric" value={maxCompanions} onChange={(e) => setMaxCompanions(e.target.value)} className={inputClass} />
          </label>
          <label className={labelClass}>
            Pace
            <select value={pace} onChange={(e) => setPace(e.target.value as Pace)} className={inputClass}>
              {PACES.map((p) => (
                <option key={p} value={p}>
                  {p.charAt(0) + p.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </label>
        </div>

        <ErrorAlert error={formError ?? create.error} />

        <button type="submit" disabled={create.isPending} className={primaryButton}>
          {create.isPending ? 'Saving…' : 'Create trip'}
        </button>
      </form>
    </main>
  );
}
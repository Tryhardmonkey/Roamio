import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ApiError } from '../../lib/api';
import {
  PACES,
  PROFILE_QUERY_KEY,
  profileApi,
  type GeoPoint,
  type Pace,
  type Profile,
  type ProfileInput,
} from './profile-api';

function parseCoordinates(lat: string, lng: string): GeoPoint | null | 'invalid' {
  const latText = lat.trim();
  const lngText = lng.trim();
  if (latText === '' && lngText === '') return null;
  if (latText === '' || lngText === '') return 'invalid';

  const latNum = Number(latText);
  const lngNum = Number(lngText);
  const ok =
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180;
  return ok ? { lat: latNum, lng: lngNum } : 'invalid';
}

function ProfileForm({ initial }: { initial: Profile | null }) {
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState(initial?.displayName ?? '');
  const [bio, setBio] = useState(initial?.bio ?? '');
  const [interestsText, setInterestsText] = useState((initial?.interests ?? []).join(', '));
  const [pace, setPace] = useState<Pace>(initial?.pace ?? 'BALANCED');
  const [homeCity, setHomeCity] = useState(initial?.homeCity ?? '');
  const [lat, setLat] = useState(initial?.homeLocation ? String(initial.homeLocation.lat) : '');
  const [lng, setLng] = useState(initial?.homeLocation ? String(initial.homeLocation.lng) : '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: profileApi.updateMe,
    onSuccess: (data) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, data);
      setSaved(true);
    },
  });

  function useCurrentLocation() {
    setFormError(null);
    if (!navigator.geolocation) {
      setFormError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5));
        setLng(pos.coords.longitude.toFixed(5));
        setSaved(false);
      },
      () => setFormError('Could not get your location. Enter the coordinates manually.'),
    );
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    setFormError(null);

    const homeLocation = parseCoordinates(lat, lng);
    if (homeLocation === 'invalid') {
      setFormError('Enter both latitude (-90 to 90) and longitude (-180 to 180), or leave both empty.');
      return;
    }

    const input: ProfileInput = {
      displayName,
      bio,
      interests: interestsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      pace,
      homeCity: homeCity.trim() === '' ? null : homeCity.trim(),
      homeLocation,
    };
    save.mutate(input);
  }

  const inputClass = 'mt-1 w-full rounded border border-slate-300 px-3 py-2';
  const labelClass = 'block text-sm font-medium text-slate-700';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label className={labelClass}>
        Display name
        <input
          required
          maxLength={60}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          className={inputClass}
        />
      </label>

      <label className={labelClass}>
        Bio
        <textarea
          rows={3}
          maxLength={500}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          className={inputClass}
        />
      </label>

      <label className={labelClass}>
        Interests (comma separated, up to 20)
        <input
          value={interestsText}
          onChange={(e) => setInterestsText(e.target.value)}
          placeholder="hiking, street food, photography"
          className={inputClass}
        />
      </label>

      <label className={labelClass}>
        Travel pace
        <select value={pace} onChange={(e) => setPace(e.target.value as Pace)} className={inputClass}>
          {PACES.map((p) => (
            <option key={p} value={p}>
              {p.charAt(0) + p.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
      </label>

      <label className={labelClass}>
        Home city
        <input
          maxLength={80}
          value={homeCity}
          onChange={(e) => setHomeCity(e.target.value)}
          className={inputClass}
        />
      </label>

      <fieldset className="space-y-2 rounded border border-slate-200 p-3">
        <legend className="px-1 text-sm font-medium text-slate-700">Home location</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Latitude
            <input
              inputMode="decimal"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            Longitude
            <input
              inputMode="decimal"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              className={inputClass}
            />
          </label>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={useCurrentLocation}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm"
          >
            Use my current location
          </button>
          <button
            type="button"
            onClick={() => {
              setLat('');
              setLng('');
            }}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm"
          >
            Clear
          </button>
        </div>
      </fieldset>

      {(formError || save.error) && (
        <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
          <p>{formError ?? save.error?.message}</p>
          {!formError && save.error instanceof ApiError && save.error.details.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {save.error.details.map((d) => (
                <li key={d.path + d.message}>
                  {d.path}: {d.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {saved && (
        <p role="status" className="rounded bg-green-50 p-3 text-sm text-green-700">
          Profile saved.
        </p>
      )}

      <button
        type="submit"
        disabled={save.isPending}
        className="rounded bg-slate-900 px-4 py-2 font-medium text-white disabled:opacity-60"
      >
        {save.isPending ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  );
}

export function ProfilePage() {
  const query = useQuery({
    queryKey: PROFILE_QUERY_KEY,
    queryFn: profileApi.getMe,
    retry: false,
  });

  const noProfileYet = query.error instanceof ApiError && query.error.status === 404;

  return (
    <main className="mx-auto mt-12 w-full max-w-xl space-y-4 px-4 pb-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Your profile</h1>
        <Link to="/" className="text-sm underline">
          Back home
        </Link>
      </div>

      {query.isPending && <p className="text-slate-500">Loading…</p>}

      {query.error && !noProfileYet && (
        <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">
          Could not load your profile: {query.error.message}
        </p>
      )}

      {(query.data || noProfileYet) && <ProfileForm initial={query.data?.profile ?? null} />}
    </main>
  );
}
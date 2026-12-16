import type { GeoPoint } from '../features/profile/profile-api';

/** Both empty -> null, both valid -> point, anything else -> 'invalid'. */
export function parseCoordinates(lat: string, lng: string): GeoPoint | null | 'invalid' {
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
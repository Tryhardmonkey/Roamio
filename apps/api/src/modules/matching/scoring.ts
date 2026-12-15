export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface MatchSubject {
  tripId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  budgetMin: number;
  budgetMax: number;
  destination: GeoPoint | null;
  interests: readonly string[];
}

export interface MatchWeights {
  dates: number;
  proximity: number;
  budget: number;
  interests: number;
}

export interface MatchConfig {
  weights: MatchWeights;
  maxDistanceKm: number;
}

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  weights: { dates: 0.35, proximity: 0.25, budget: 0.2, interests: 0.2 },
  maxDistanceKm: 300,
};

export interface MatchResult {
  /** 0 to 100 */
  score: number;
  /** Each component is 0 to 1 */
  components: { dates: number; budget: number; proximity: number; interests: number };
  overlapDays: number;
  distanceKm: number | null;
  sharedInterests: string[];
}

const MS_PER_DAY = 86_400_000;

const dayNumber = (isoDate: string) => Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / MS_PER_DAY);

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Inclusive length: a trip from the 10th to the 10th is 1 day. */
export function durationDays(t: Pick<MatchSubject, 'startDate' | 'endDate'>): number {
  return dayNumber(t.endDate) - dayNumber(t.startDate) + 1;
}

export function overlapDays(
  a: Pick<MatchSubject, 'startDate' | 'endDate'>,
  b: Pick<MatchSubject, 'startDate' | 'endDate'>,
): number {
  const start = Math.max(dayNumber(a.startDate), dayNumber(b.startDate));
  const end = Math.min(dayNumber(a.endDate), dayNumber(b.endDate));
  return Math.max(0, end - start + 1);
}

export function budgetScore(
  a: Pick<MatchSubject, 'budgetMin' | 'budgetMax'>,
  b: Pick<MatchSubject, 'budgetMin' | 'budgetMax'>,
): number {
  const low = Math.max(a.budgetMin, b.budgetMin);
  const high = Math.min(a.budgetMax, b.budgetMax);
  if (low > high) return 0;

  const narrower = Math.min(a.budgetMax - a.budgetMin, b.budgetMax - b.budgetMin);
  // A fixed price that falls inside the other range is a full match.
  if (narrower === 0) return 1;
  return (high - low) / narrower;
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const EARTH_RADIUS_KM = 6371.0088;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const normalize = (list: readonly string[]) =>
  new Set(list.map((s) => s.trim().toLowerCase()).filter(Boolean));

export function sharedInterests(a: readonly string[], b: readonly string[]): string[] {
  const other = normalize(b);
  return [...normalize(a)].filter((x) => other.has(x)).sort();
}

/** Jaccard similarity. Two empty lists score 0: no information is not a match. */
export function interestsScore(a: readonly string[], b: readonly string[]): number {
  const setA = normalize(a);
  const setB = normalize(b);
  const shared = [...setA].filter((x) => setB.has(x)).length;
  const union = setA.size + setB.size - shared;
  return union === 0 ? 0 : shared / union;
}

/** Returns null when the pair can never travel together (the gates). */
export function scoreMatch(
  a: MatchSubject,
  b: MatchSubject,
  config: MatchConfig = DEFAULT_MATCH_CONFIG,
): MatchResult | null {
  const overlap = overlapDays(a, b);
  if (overlap === 0) return null;

  const distanceKm = a.destination && b.destination ? haversineKm(a.destination, b.destination) : null;
  if (distanceKm !== null && distanceKm > config.maxDistanceKm) return null;

  const components = {
    dates: overlap / Math.min(durationDays(a), durationDays(b)),
    budget: budgetScore(a, b),
    // Unknown destination: no proximity credit, but the pair stays eligible.
    proximity: distanceKm === null ? 0 : Math.max(0, 1 - distanceKm / config.maxDistanceKm),
    interests: interestsScore(a.interests, b.interests),
  };

  const w = config.weights;
  const total =
    w.dates * components.dates +
    w.proximity * components.proximity +
    w.budget * components.budget +
    w.interests * components.interests;

  return {
    score: Math.round(total * 100),
    components: {
      dates: round3(components.dates),
      budget: round3(components.budget),
      proximity: round3(components.proximity),
      interests: round3(components.interests),
    },
    overlapDays: overlap,
    distanceKm: distanceKm === null ? null : Math.round(distanceKm * 10) / 10,
    sharedInterests: sharedInterests(a.interests, b.interests),
  };
}

/** Best matches first. Ties break on overlap, then id, so ordering is deterministic. */
export function rankCandidates<T extends MatchSubject>(
  seeker: MatchSubject,
  candidates: readonly T[],
  limit: number,
  config: MatchConfig = DEFAULT_MATCH_CONFIG,
): { candidate: T; match: MatchResult }[] {
  const scored: { candidate: T; match: MatchResult }[] = [];

  for (const candidate of candidates) {
    if (candidate.tripId === seeker.tripId) continue;
    const match = scoreMatch(seeker, candidate, config);
    if (match) scored.push({ candidate, match });
  }

  scored.sort(
    (x, y) =>
      y.match.score - x.match.score ||
      y.match.overlapDays - x.match.overlapDays ||
      (x.candidate.tripId < y.candidate.tripId ? -1 : 1),
  );

  return scored.slice(0, limit);
}
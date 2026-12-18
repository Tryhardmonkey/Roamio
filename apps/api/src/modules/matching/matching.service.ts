import { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/prisma.js';
import { TRIP_COLUMNS, getTripById, toTrip, type Trip, type TripRow } from '../trips/trip.service.js';
import {
  DEFAULT_MATCH_CONFIG,
  rankCandidates,
  type MatchResult,
  type MatchSubject,
} from './scoring.js';
import { cacheAside, getTripsVersion } from '../../lib/cache.js';

// Bounds the work done in TypeScript. Nearest/earliest candidates win the cap.
const CANDIDATE_CAP = 500;

type CandidateRow = TripRow & { interests: string[]; ownerName: string | null };

interface Candidate extends MatchSubject {
  trip: Trip;
  ownerName: string | null;
}

export interface TripMatch {
  trip: Trip;
  ownerName: string | null;
  score: number;
  components: MatchResult['components'];
  overlapDays: number;
  distanceKm: number | null;
  sharedInterests: string[];
}

function toSubject(trip: Trip, interests: string[]): MatchSubject {
  return {
    tripId: trip.id,
    startDate: trip.startDate,
    endDate: trip.endDate,
    budgetMin: trip.budgetMin,
    budgetMax: trip.budgetMax,
    destination: trip.destination,
    interests,
  };
}

async function getInterests(userId: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ interests: string[] }[]>`
    SELECT interests FROM profiles WHERE user_id = ${userId}::uuid
  `;
  return rows[0]?.interests ?? [];
}

async function fetchCandidates(trip: Trip, userId: string): Promise<Candidate[]> {
  const point = trip.destination
    ? Prisma.sql`ST_SetSRID(ST_MakePoint(${trip.destination.lng}::float8, ${trip.destination.lat}::float8), 4326)::geography`
    : null;

  // Same gates as scoreMatch, applied in SQL so the indexes do the heavy lifting.
  // This is an optimization only: scoreMatch remains the source of truth.
  const conditions: Prisma.Sql[] = [
    Prisma.sql`t.status = 'OPEN'::"TripStatus"`,
    Prisma.sql`t.owner_id <> ${userId}::uuid`,
    Prisma.sql`t.start_date <= ${trip.endDate}::date`,
    Prisma.sql`t.end_date >= ${trip.startDate}::date`,
  ];
  if (point) {
    conditions.push(
      Prisma.sql`ST_DWithin(t.destination, ${point}, ${DEFAULT_MATCH_CONFIG.maxDistanceKm * 1000}::float8)`,
    );
  }

  const orderBy = point
    ? Prisma.sql`ST_Distance(t.destination, ${point}), t.id`
    : Prisma.sql`t.start_date, t.id`;

  const rows = await prisma.$queryRaw<CandidateRow[]>`
    SELECT ${TRIP_COLUMNS},
           COALESCE(p.interests, ARRAY[]::text[]) AS interests,
           p.display_name AS "ownerName"
    FROM trips t
    LEFT JOIN profiles p ON p.user_id = t.owner_id
    WHERE ${Prisma.join(conditions, ' AND ')}
    ORDER BY ${orderBy}
    LIMIT ${CANDIDATE_CAP}
  `;

  return rows.map((row) => {
    const candidateTrip = toTrip(row);
    return { ...toSubject(candidateTrip, row.interests), trip: candidateTrip, ownerName: row.ownerName };
  });
}

const MATCHES_TTL_SECONDS = 120;

export async function findMatches(
  userId: string,
  tripId: string,
  limit: number,
): Promise<{ matches: TripMatch[]; hit: boolean }> {
  const trip = await getTripById(tripId);
  // Authorization first, so a cached entry can never be served to the wrong user.
  if (trip.ownerId !== userId) {
    throw new HttpError(404, 'Trip not found');
  }

  const version = await getTripsVersion();
  const { value, hit } = await cacheAside(
    `cache:v${version}:matches:${tripId}:${limit}`,
    MATCHES_TTL_SECONDS,
    async () => {
      const seeker = toSubject(trip, await getInterests(userId));
      const candidates = await fetchCandidates(trip, userId);

      return rankCandidates(seeker, candidates, limit).map(({ candidate, match }) => ({
        trip: candidate.trip,
        ownerName: candidate.ownerName,
        score: match.score,
        components: match.components,
        overlapDays: match.overlapDays,
        distanceKm: match.distanceKm,
        sharedInterests: match.sharedInterests,
      }));
    },
  );

  return { matches: value, hit };
}
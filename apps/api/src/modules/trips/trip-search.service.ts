import { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/prisma.js';
import { decodeCursor, encodeCursor } from './trip-cursor.js';
import type { SearchTripsQuery } from './trip-search.schemas.js';
import { TRIP_COLUMNS, toTrip, type Trip, type TripRow } from './trip.service.js';
import { cacheAside, getTripsVersion, hashParts } from '../../lib/cache.js';

type SearchRow = TripRow & { sortKey: string; distance_m: number | null };

const SEARCH_TTL_SECONDS = 60;

export interface TripSearchResult {
  trips: (Trip & { distanceKm: number | null })[];
  nextCursor: string | null;
}

export async function searchTrips(userId: string, q: SearchTripsQuery): Promise<TripSearchResult> {
  const point =
    q.lat !== undefined && q.lng !== undefined
      ? Prisma.sql`ST_SetSRID(ST_MakePoint(${q.lng}::float8, ${q.lat}::float8), 4326)::geography`
      : null;

  const conditions: Prisma.Sql[] = [
    Prisma.sql`t.status = 'OPEN'::"TripStatus"`,
    Prisma.sql`t.owner_id <> ${userId}::uuid`,
  ];

  // ST_DWithin (meters, for geography) is index-assisted. Trips with no
  // destination drop out automatically, because NULL is never "within" anything.
  if (point) {
    conditions.push(Prisma.sql`ST_DWithin(t.destination, ${point}, ${q.radiusKm * 1000}::float8)`);
  }
  // Overlap of [trip.start, trip.end] with [from, to]; either side may be open.
  if (q.from) conditions.push(Prisma.sql`t.end_date >= ${q.from}::date`);
  if (q.to) conditions.push(Prisma.sql`t.start_date <= ${q.to}::date`);
  // Overlap of [trip.min, trip.max] with [minBudget, maxBudget].
  if (q.minBudget !== undefined) conditions.push(Prisma.sql`t.budget_max >= ${q.minBudget}`);
  if (q.maxBudget !== undefined) conditions.push(Prisma.sql`t.budget_min <= ${q.maxBudget}`);
  if (q.pace) conditions.push(Prisma.sql`t.pace = ${q.pace}::"TravelPace"`);

  const mode = point ? 'distance' : 'date';
  const sortExpr = point ? Prisma.sql`ST_Distance(t.destination, ${point})` : Prisma.sql`t.start_date`;
  const distanceExpr = point ? sortExpr : Prisma.sql`NULL::float8`;

  let cursorFilter = Prisma.empty;
  if (q.cursor) {
    const c = decodeCursor(q.cursor);
    if (c.m !== mode) {
      throw new HttpError(400, 'Cursor does not match this search');
    }
    const keyValue = c.m === 'distance' ? Prisma.sql`${c.s}::float8` : Prisma.sql`${c.s}::date`;
    // Row comparison: "after (sort_key, id)" in the ORDER BY order below.
    cursorFilter = Prisma.sql`WHERE (sort_key, id) > (${keyValue}, ${c.id}::uuid)`;
  }

  // Fetch one extra row: if it exists there is a next page, without a COUNT query.
  const rows = await prisma.$queryRaw<SearchRow[]>`
    WITH candidates AS (
      SELECT ${TRIP_COLUMNS}, ${sortExpr} AS sort_key, ${distanceExpr} AS distance_m
      FROM trips t
      WHERE ${Prisma.join(conditions, ' AND ')}
    )
    SELECT candidates.*, sort_key::text AS "sortKey"
    FROM candidates
    ${cursorFilter}
    ORDER BY sort_key ASC, id ASC
    LIMIT ${q.limit + 1}
  `;

  const hasMore = rows.length > q.limit;
  const page = hasMore ? rows.slice(0, q.limit) : rows;
  const last = page[page.length - 1];

  const nextCursor =
    hasMore && last
      ? encodeCursor(
          mode === 'distance'
            ? { m: 'distance', s: last.sortKey, id: last.id }
            : { m: 'date', s: last.sortKey, id: last.id },
        )
      : null;

  return {
    trips: page.map((row) => ({
      ...toTrip(row),
      distanceKm: row.distance_m === null ? null : Math.round(row.distance_m / 100) / 10,
    })),
    nextCursor,
  };
}

export async function searchTripsCached(userId: string, q: SearchTripsQuery) {
  const version = await getTripsVersion();
  // An array has a fixed order, so equal queries always hash to the same key.
  const hash = hashParts([
    q.lat, q.lng, q.radiusKm, q.from, q.to, q.minBudget, q.maxBudget, q.pace, q.limit, q.cursor ?? null,
  ]);
  return cacheAside(`cache:v${version}:search:${userId}:${hash}`, SEARCH_TTL_SECONDS, () =>
    searchTrips(userId, q),
  );
}
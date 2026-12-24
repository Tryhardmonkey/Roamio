import { Prisma, type TripStatus } from '@prisma/client';
import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/prisma.js';
import type { TripInput } from './trip.schemas.js';
import { bumpTripsVersion } from '../../lib/cache.js';
import { tripStatusAfter } from '../requests/request-state.js';

export interface Trip {
  id: string;
  ownerId: string;
  title: string;
  description: string | null;
  destinationName: string;
  destination: { lat: number; lng: number } | null;
  startDate: string;
  endDate: string;
  budgetMin: number;
  budgetMax: number;
  maxCompanions: number;
  pace: string;
  status: string;
  createdAt: Date;
}

export type TripRow = Omit<Trip, 'destination'> & { lat: number | null; lng: number | null };

export function toTrip(row: TripRow): Trip {
  return {
    id: row.id,
    ownerId: row.ownerId,
    title: row.title,
    description: row.description,
    destinationName: row.destinationName,
    destination: row.lat === null || row.lng === null ? null : { lat: row.lat, lng: row.lng },
    startDate: row.startDate,
    endDate: row.endDate,
    budgetMin: row.budgetMin,
    budgetMax: row.budgetMax,
    maxCompanions: row.maxCompanions,
    pace: row.pace,
    status: row.status,
    createdAt: row.createdAt,
  };
}

// One place that knows how a trips row maps to the API shape.
// to_char works whether the column is `date` or `timestamp`.
export const TRIP_COLUMNS = Prisma.sql`
  t.id,
  t.owner_id AS "ownerId",
  t.title,
  t.description,
  t.destination_name AS "destinationName",
  ST_Y(t.destination::geometry) AS lat,
  ST_X(t.destination::geometry) AS lng,
  to_char(t.start_date, 'YYYY-MM-DD') AS "startDate",
  to_char(t.end_date, 'YYYY-MM-DD') AS "endDate",
  t.budget_min AS "budgetMin",
  t.budget_max AS "budgetMax",
  t.max_companions AS "maxCompanions",
  t.pace::text AS pace,
  t.status::text AS status,
  t.created_at AS "createdAt"
`;

export async function getTripById(id: string): Promise<Trip> {
  const rows = await prisma.$queryRaw<TripRow[]>`
    SELECT ${TRIP_COLUMNS} FROM trips t WHERE t.id = ${id}::uuid
  `;
  const row = rows[0];
  if (!row) throw new HttpError(404, 'Trip not found');
  return toTrip(row);
}

export async function listTripsByOwner(ownerId: string): Promise<Trip[]> {
  const rows = await prisma.$queryRaw<TripRow[]>`
    SELECT ${TRIP_COLUMNS} FROM trips t
    WHERE t.owner_id = ${ownerId}::uuid
    ORDER BY t.start_date ASC, t.created_at DESC
  `;
  return rows.map(toTrip);
}

export async function createTrip(ownerId: string, input: TripInput): Promise<Trip> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    INSERT INTO trips (
      id, owner_id, title, description, destination_name, destination,
      start_date, end_date, budget_min, budget_max, max_companions, pace, updated_at
    )
    VALUES (
      gen_random_uuid(), ${ownerId}::uuid, ${input.title}, ${input.description}, ${input.destinationName},
      ST_SetSRID(ST_MakePoint(${input.destination.lng}::float8, ${input.destination.lat}::float8), 4326)::geography,
      ${input.startDate}::date, ${input.endDate}::date,
      ${input.budgetMin}, ${input.budgetMax}, ${input.maxCompanions},
      ${input.pace}::"TravelPace", now()
    )
    RETURNING id
  `;
  await bumpTripsVersion();
  return getTripById(rows[0]!.id);
}

export async function updateTrip(id: string, ownerId: string, input: TripInput): Promise<Trip> {
  await prisma.$transaction(async (tx) => {
    // Same lock the request workflow takes, so the accepted count can't change under us.
    // Ownership is part of the WHERE clause: check and lock in one statement.
    const locked = await tx.$queryRaw<{ status: string }[]>`
      SELECT status::text AS status FROM trips
      WHERE id = ${id}::uuid AND owner_id = ${ownerId}::uuid
      FOR UPDATE
    `;
    const current = locked[0];
    // 404 (not 403) for someone else's trip, so ids can't be probed for existence.
    if (!current) throw new HttpError(404, 'Trip not found');

    const counted = await tx.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM companion_requests
      WHERE trip_id = ${id}::uuid AND status = 'ACCEPTED'::"RequestStatus"
    `;
    const accepted = counted[0]?.n ?? 0;
    if (input.maxCompanions < accepted) {
      throw new HttpError(
        409,
        `${accepted} companions are already accepted, so maxCompanions cannot be lower`,
      );
    }

    const status = tripStatusAfter({
      status: current.status as TripStatus,
      maxCompanions: input.maxCompanions,
      acceptedCount: accepted,
    });

    await tx.$executeRaw`
      UPDATE trips SET
        title = ${input.title},
        description = ${input.description ?? null}::text,
        destination_name = ${input.destinationName},
        destination = ST_SetSRID(ST_MakePoint(${input.destination.lng}::float8, ${input.destination.lat}::float8), 4326)::geography,
        start_date = ${input.startDate}::date,
        end_date = ${input.endDate}::date,
        budget_min = ${input.budgetMin},
        budget_max = ${input.budgetMax},
        max_companions = ${input.maxCompanions},
        pace = ${input.pace}::"TravelPace",
        status = ${status}::"TripStatus",
        updated_at = now()
      WHERE id = ${id}::uuid
    `;
  });

  await bumpTripsVersion();
  return getTripById(id);
}

export async function deleteTrip(id: string, ownerId: string): Promise<void> {
  const affected = await prisma.$executeRaw`
    DELETE FROM trips WHERE id = ${id}::uuid AND owner_id = ${ownerId}::uuid
  `;
  if (affected === 0) throw new HttpError(404, 'Trip not found');
  await bumpTripsVersion();
}
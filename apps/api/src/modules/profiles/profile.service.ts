import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/prisma.js';
import type { UpdateProfileInput } from './profile.schemas.js';
import { bumpTripsVersion } from '../../lib/cache.js';

async function readLocation(userId: string) {
  // home_location is `Unsupported` in Prisma, so it can only be read with raw SQL.
  // ST_Y = latitude, ST_X = longitude. Values are parameterized, not interpolated.
  const rows = await prisma.$queryRaw<{ lat: number | null; lng: number | null }[]>`
    SELECT ST_Y(home_location::geometry) AS lat,
           ST_X(home_location::geometry) AS lng
    FROM profiles
    WHERE user_id = ${userId}::uuid
  `;
  const row = rows[0];
  if (!row || row.lat === null || row.lng === null) return null;
  return { lat: row.lat, lng: row.lng };
}

export async function getProfile(userId: string) {
  const profile = await prisma.profile.findUnique({ where: { userId } });
  if (!profile) {
    throw new HttpError(404, 'Profile not found');
  }
  const homeLocation = await readLocation(userId);
  return { ...profile, homeLocation };
}

export async function upsertProfile(userId: string, input: UpdateProfileInput) {
  const { homeLocation, ...fields } = input;

  // One transaction: the profile row and its location change together or not at all.
  await prisma.$transaction(async (tx) => {
    await tx.profile.upsert({
      where: { userId },
      create: { userId, ...fields },
      update: fields,
    });

    if (homeLocation === null) {
      await tx.$executeRaw`
        UPDATE profiles SET home_location = NULL WHERE user_id = ${userId}::uuid
      `;
    } else if (homeLocation) {
      // ST_MakePoint takes (longitude, latitude), the reverse of how people say it.
      await tx.$executeRaw`
        UPDATE profiles
        SET home_location = ST_SetSRID(
          ST_MakePoint(${homeLocation.lng}::float8, ${homeLocation.lat}::float8), 4326
        )::geography
        WHERE user_id::text = ${userId}
      `;
    }
  });

  await bumpTripsVersion(); // profile changes can affect trip matches
  return getProfile(userId);
}
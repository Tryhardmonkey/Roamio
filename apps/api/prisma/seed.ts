import { PrismaClient, TravelPace } from '@prisma/client';

const prisma = new PrismaClient();

const seedUsers = [
  { email: 'aarav@example.com', name: 'Aarav', interests: ['trekking', 'photography'], pace: TravelPace.PACKED },
  { email: 'meera@example.com', name: 'Meera', interests: ['culture', 'food', 'photography'], pace: TravelPace.BALANCED },
  { email: 'kabir@example.com', name: 'Kabir', interests: ['trekking', 'camping'], pace: TravelPace.PACKED },
  { email: 'sara@example.com', name: 'Sara', interests: ['beaches', 'food'], pace: TravelPace.RELAXED },
];

const seedTrips = [
  { owner: 0, title: 'Winter in Manali', place: 'Manali', lat: 32.2396, lng: 77.1887, start: '2027-01-10', end: '2027-01-17', min: 15000, max: 30000, pace: TravelPace.PACKED },
  { owner: 2, title: 'Snow trek near Manali', place: 'Manali', lat: 32.2432, lng: 77.1892, start: '2027-01-12', end: '2027-01-18', min: 12000, max: 25000, pace: TravelPace.PACKED },
  { owner: 1, title: 'Ladakh road trip', place: 'Leh', lat: 34.1526, lng: 77.5771, start: '2027-06-05', end: '2027-06-15', min: 40000, max: 70000, pace: TravelPace.BALANCED },
  { owner: 3, title: 'Goa beach break', place: 'Goa', lat: 15.2993, lng: 74.124, start: '2027-02-01', end: '2027-02-06', min: 20000, max: 35000, pace: TravelPace.RELAXED },
  { owner: 1, title: 'Bali with friends', place: 'Bali', lat: -8.4095, lng: 115.1889, start: '2027-03-10', end: '2027-03-20', min: 60000, max: 100000, pace: TravelPace.BALANCED },
];

async function main() {
  await prisma.companionRequest.deleteMany();
  await prisma.trip.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.user.deleteMany();

  const users = [];
  for (const u of seedUsers) {
    users.push(
      await prisma.user.create({
        data: {
          email: u.email,
          passwordHash: 'seed-placeholder-hash', // real hashing arrives with auth in Week 2
          profile: { create: { displayName: u.name, interests: u.interests, pace: u.pace } },
        },
      }),
    );
  }

  const trips = [];
  for (const t of seedTrips) {
    const trip = await prisma.trip.create({
      data: {
        ownerId: users[t.owner]!.id,
        title: t.title,
        destinationName: t.place,
        startDate: new Date(t.start),
        endDate: new Date(t.end),
        budgetMin: t.min,
        budgetMax: t.max,
        pace: t.pace,
      },
    });
    await prisma.$executeRaw`
      UPDATE trips
      SET destination = ST_SetSRID(ST_MakePoint(${t.lng}::float8, ${t.lat}::float8), 4326)::geography
      WHERE id = ${trip.id}::uuid
    `;
    trips.push(trip);
  }

  await prisma.companionRequest.create({
    data: {
      tripId: trips[0]!.id,
      senderId: users[2]!.id,
      message: 'Our dates overlap, want to share a cab from Chandigarh?',
    },
  });

  console.log(`Seeded ${users.length} users, ${trips.length} trips`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
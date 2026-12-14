import { describe, expect, it } from 'vitest';
import { tripIdParamSchema, tripSchema } from './trip.schemas.js';

const valid = {
  title: 'Portugal road trip',
  description: 'A trip to explore Portugal',
  destinationName: 'Lisbon',
  destination: { lat: 38.7223, lng: -9.1393 },
  startDate: '2027-03-10',
  endDate: '2027-03-17',
  budgetMin: 500,
  budgetMax: 1500,
  maxCompanions: 3,
  pace: 'BALANCED',
};

describe('tripSchema', () => {
  it('requires a title', () => {
    expect(tripSchema.safeParse({ ...valid, title: '  ' }).success).toBe(false);
  });

  it('accepts a valid trip', () => {
    expect(tripSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects an end date before the start date', () => {
    expect(tripSchema.safeParse({ ...valid, endDate: '2027-03-09' }).success).toBe(false);
  });

  it('accepts a one-day trip (end equals start)', () => {
    expect(tripSchema.safeParse({ ...valid, endDate: valid.startDate }).success).toBe(true);
  });

  it('rejects budgetMax below budgetMin', () => {
    expect(tripSchema.safeParse({ ...valid, budgetMax: 100 }).success).toBe(false);
  });

  it('enforces companions between 1 and 10', () => {
    expect(tripSchema.safeParse({ ...valid, maxCompanions: 0 }).success).toBe(false);
    expect(tripSchema.safeParse({ ...valid, maxCompanions: 11 }).success).toBe(false);
  });

  it('rejects malformed dates and out-of-range coordinates', () => {
    expect(tripSchema.safeParse({ ...valid, startDate: '10/03/2027' }).success).toBe(false);
    expect(
      tripSchema.safeParse({ ...valid, destination: { lat: 91, lng: 0 } }).success,
    ).toBe(false);
  });
});

describe('tripIdParamSchema', () => {
  it('only accepts UUIDs', () => {
    expect(tripIdParamSchema.safeParse({ id: 'not-a-uuid' }).success).toBe(false);
    expect(
      tripIdParamSchema.safeParse({ id: '8f091c2c-cb36-4d93-a4ad-586c9f5105d3' }).success,
    ).toBe(true);
  });
});
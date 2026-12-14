import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from './trip-cursor.js';
import { searchTripsQuerySchema } from './trip-search.schemas.js';

const id = '8f091c2c-cb36-4d93-a4ad-586c9f5105d3';

describe('cursor', () => {
  it('round-trips both modes', () => {
    const d = { m: 'date', s: '2027-03-10', id } as const;
    const k = { m: 'distance', s: '274103.5', id } as const;
    expect(decodeCursor(encodeCursor(d))).toEqual(d);
    expect(decodeCursor(encodeCursor(k))).toEqual(k);
  });

  it('rejects garbage and tampered values with a 400', () => {
    expect(() => decodeCursor('garbage')).toThrow(expect.objectContaining({ status: 400 }));
    const tampered = Buffer.from(JSON.stringify({ m: 'date', s: "1'; DROP", id })).toString('base64url');
    expect(() => decodeCursor(tampered)).toThrow(expect.objectContaining({ status: 400 }));
  });
});

describe('searchTripsQuerySchema', () => {
  it('applies defaults and coerces query strings', () => {
    const q = searchTripsQuerySchema.parse({ lat: '38.7', lng: '-9.1' });
    expect(q).toMatchObject({ lat: 38.7, lng: -9.1, radiusKm: 50, limit: 20 });
  });

  it('requires lat and lng together', () => {
    expect(searchTripsQuerySchema.safeParse({ lat: '10' }).success).toBe(false);
  });

  it('rejects inverted ranges and oversized limits', () => {
    expect(searchTripsQuerySchema.safeParse({ from: '2027-05-01', to: '2027-04-01' }).success).toBe(false);
    expect(searchTripsQuerySchema.safeParse({ minBudget: '900', maxBudget: '100' }).success).toBe(false);
    expect(searchTripsQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
  });
});
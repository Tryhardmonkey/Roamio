import { describe, expect, it } from 'vitest';
import { updateProfileSchema } from './profile.schemas.js';

const base = { displayName: 'Asha', interests: [] };

describe('updateProfileSchema', () => {
  it('normalizes and de-duplicates interests', () => {
    const result = updateProfileSchema.parse({
      ...base,
      interests: [' Hiking ', 'hiking', 'Food'],
    });
    expect(result.interests).toEqual(['hiking', 'food']);
  });

  it('rejects out-of-range coordinates', () => {
    expect(
      updateProfileSchema.safeParse({ ...base, homeLocation: { lat: 91, lng: 0 } }).success,
    ).toBe(false);
    expect(
      updateProfileSchema.safeParse({ ...base, homeLocation: { lat: 0, lng: 181 } }).success,
    ).toBe(false);
  });

  it('accepts null (clear) and omitted (leave unchanged) locations', () => {
    expect(updateProfileSchema.parse({ ...base, homeLocation: null }).homeLocation).toBeNull();
    expect(updateProfileSchema.parse(base).homeLocation).toBeUndefined();
  });

  it('rejects an empty display name and too many interests', () => {
    expect(updateProfileSchema.safeParse({ ...base, displayName: '  ' }).success).toBe(false);
    expect(
      updateProfileSchema.safeParse({
        ...base,
        interests: Array.from({ length: 21 }, (_, i) => `i${i}`),
      }).success,
    ).toBe(false);
  });
});
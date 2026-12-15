import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MATCH_CONFIG,
  budgetScore,
  haversineKm,
  interestsScore,
  overlapDays,
  rankCandidates,
  scoreMatch,
  type MatchSubject,
} from './scoring.js';

const LISBON = { lat: 38.7223, lng: -9.1393 };
const PORTO = { lat: 41.1579, lng: -8.6291 };
const SINTRA = { lat: 38.8029, lng: -9.3817 };
const GOA = { lat: 15.2993, lng: 74.124 };

const base: MatchSubject = {
  tripId: 'a',
  startDate: '2027-03-10',
  endDate: '2027-03-17',
  budgetMin: 500,
  budgetMax: 1500,
  destination: LISBON,
  interests: ['hiking', 'food'],
};

const other = (over: Partial<MatchSubject> = {}): MatchSubject => ({ ...base, tripId: 'b', ...over });

describe('overlapDays', () => {
  it('counts days inclusively', () => {
    expect(overlapDays(base, other())).toBe(8);
    expect(overlapDays(base, other({ startDate: '2027-03-15', endDate: '2027-03-20' }))).toBe(3);
  });

  it('counts a shared single day and returns 0 for disjoint trips', () => {
    expect(overlapDays(base, other({ startDate: '2027-03-17', endDate: '2027-03-20' }))).toBe(1);
    expect(overlapDays(base, other({ startDate: '2027-03-18', endDate: '2027-03-20' }))).toBe(0);
  });
});

describe('budgetScore', () => {
  it('scores identical ranges 1 and disjoint ranges 0', () => {
    expect(budgetScore(base, other())).toBe(1);
    expect(budgetScore(base, other({ budgetMin: 2000, budgetMax: 3000 }))).toBe(0);
  });

  it('scores partial overlap relative to the narrower range', () => {
    expect(budgetScore(base, other({ budgetMin: 1000, budgetMax: 2000 }))).toBeCloseTo(0.5);
  });

  it('treats a fixed price inside the other range as a full match', () => {
    expect(budgetScore(base, other({ budgetMin: 800, budgetMax: 800 }))).toBe(1);
  });
});

describe('haversineKm', () => {
  it('is 0 for the same point and about 274 km from Lisbon to Porto', () => {
    expect(haversineKm(LISBON, LISBON)).toBe(0);
    expect(Math.abs(haversineKm(LISBON, PORTO) - 274)).toBeLessThan(5);
  });
});

describe('interestsScore', () => {
  it('is the Jaccard similarity', () => {
    expect(interestsScore(['a', 'b'], ['b', 'c'])).toBeCloseTo(1 / 3);
  });

  it('ignores case and whitespace', () => {
    expect(interestsScore([' Hiking '], ['hiking'])).toBe(1);
  });

  it('gives no credit when there is no information', () => {
    expect(interestsScore([], [])).toBe(0);
    expect(interestsScore(['a'], [])).toBe(0);
  });
});

describe('scoreMatch', () => {
  it('gives identical trips a perfect score', () => {
    const result = scoreMatch(base, other());
    expect(result?.score).toBe(100);
    expect(result?.components).toEqual({ dates: 1, budget: 1, proximity: 1, interests: 1 });
  });

  it('combines partial components', () => {
    const result = scoreMatch(
      base,
      other({
        startDate: '2027-03-12',
        endDate: '2027-03-20',
        budgetMin: 800,
        budgetMax: 2000,
        destination: SINTRA,
        interests: ['hiking', 'food', 'surf'],
      }),
    );
    expect(result).not.toBeNull();
    expect(result!.overlapDays).toBe(6);
    expect(result!.components.dates).toBeCloseTo(0.75);
    expect(result!.components.budget).toBeCloseTo(0.7);
    expect(result!.components.interests).toBeCloseTo(2 / 3, 2);
    expect(result!.components.proximity).toBeGreaterThan(0.9);
    expect(result!.components.proximity).toBeLessThan(0.95);
    expect(result!.score).toBeGreaterThanOrEqual(75);
    expect(result!.score).toBeLessThanOrEqual(79);
    expect(result!.sharedInterests).toEqual(['food', 'hiking']);
  });

  it('rejects pairs with no date overlap or too far apart', () => {
    expect(scoreMatch(base, other({ startDate: '2027-04-01', endDate: '2027-04-05' }))).toBeNull();
    expect(scoreMatch(base, other({ destination: GOA }))).toBeNull();
  });

  it('keeps pairs eligible when a destination is unknown, with no proximity credit', () => {
    const result = scoreMatch(base, other({ destination: null }));
    expect(result).not.toBeNull();
    expect(result!.components.proximity).toBe(0);
    expect(result!.distanceKm).toBeNull();
  });

  it('is symmetric', () => {
    const b = other({ destination: SINTRA, budgetMin: 900, budgetMax: 1200, interests: ['food'] });
    expect(scoreMatch(base, b)?.score).toBe(scoreMatch(b, base)?.score);
  });

  it('has default weights that sum to 1', () => {
    const sum = Object.values(DEFAULT_MATCH_CONFIG.weights).reduce((x, y) => x + y, 0);
    expect(sum).toBeCloseTo(1);
  });
});

describe('rankCandidates', () => {
  it('orders by score, drops ineligible trips and skips the seeker itself', () => {
    const strong = other({ tripId: 'strong' });
    const medium = other({ tripId: 'medium', budgetMin: 1400, budgetMax: 3000, interests: [] });
    const impossible = other({ tripId: 'impossible', startDate: '2027-06-01', endDate: '2027-06-05' });
    const self = { ...base };

    const ranked = rankCandidates(base, [impossible, medium, self, strong], 10);
    expect(ranked.map((r) => r.candidate.tripId)).toEqual(['strong', 'medium']);
  });

  it('breaks ties deterministically and applies the limit', () => {
    const ranked = rankCandidates(base, [other({ tripId: 'c2' }), other({ tripId: 'c1' })], 10);
    expect(ranked.map((r) => r.candidate.tripId)).toEqual(['c1', 'c2']);
    expect(rankCandidates(base, [other({ tripId: 'c2' }), other({ tripId: 'c1' })], 1)).toHaveLength(1);
  });
});
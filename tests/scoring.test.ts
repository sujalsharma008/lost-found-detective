import { describe, expect, it } from 'vitest';
import {
  calculateLocationScore,
  calculateTimeScore,
  computeCompositeMatchScore,
  isQualifyingMatch,
} from '@/lib/services/scoring';

describe('Deterministic Scoring & Composite Match Scoring', () => {
  it('scores identical campus locations as 100', () => {
    expect(calculateLocationScore('main-library', 'main-library')).toBe(100);
  });

  it('scores nearby same-zone locations higher than distant cross-campus locations', () => {
    const closeSameZone = calculateLocationScore('student-union', 'campus-cafe');
    const farDifferentZone = calculateLocationScore('parking-deck', 'sports-center');

    expect(closeSameZone).toBeGreaterThan(80);
    expect(farDifferentZone).toBeLessThan(35);
    expect(closeSameZone).toBeGreaterThan(farDifferentZone);
  });

  it('scores items found shortly after being lost at 100 and decays over days', () => {
    const lostAt = '2026-12-09T10:00:00.000Z';
    const foundOneHourLater = '2026-12-09T11:00:00.000Z';
    const foundThreeDaysLater = '2026-12-12T10:00:00.000Z';
    const foundMuchEarlier = '2026-12-08T10:00:00.000Z';

    expect(calculateTimeScore(lostAt, foundOneHourLater)).toBe(100);
    expect(calculateTimeScore(lostAt, foundThreeDaysLater)).toBeLessThan(70);
    expect(calculateTimeScore(lostAt, foundMuchEarlier)).toBe(10);
  });

  it('computes weighted composite score (65% Gemini, 20% location, 15% time) and enforces > 60 threshold', () => {
    const strong = computeCompositeMatchScore({
      geminiScore: 90,
      locationScore: 100,
      timeScore: 95,
    });
    expect(strong).toBe(93);
    expect(isQualifyingMatch(strong)).toBe(true);

    const weakGeminiEvenClose = computeCompositeMatchScore({
      geminiScore: 20,
      locationScore: 100,
      timeScore: 100,
    });
    expect(weakGeminiEvenClose).toBe(48);
    expect(isQualifyingMatch(weakGeminiEvenClose)).toBe(false);

    // Strictly greater than 60 is required
    expect(isQualifyingMatch(60)).toBe(false);
    expect(isQualifyingMatch(61)).toBe(true);
  });
});

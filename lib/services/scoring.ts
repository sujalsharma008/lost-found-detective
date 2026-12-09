import { CAMPUS_LOCATION_MAP } from '@/lib/services/campus-locations';
import type { CampusLocationId } from '@/lib/types/domain';

export const MATCH_SCORE_THRESHOLD = 60;

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Deterministic spatial proximity score (0-100) between two campus locations.
 * Accounts for Euclidean distance across campus coordinates plus shared functional zone.
 */
export function calculateLocationScore(
  locationA: CampusLocationId,
  locationB: CampusLocationId
): number {
  if (locationA === locationB) return 100;

  const locA = CAMPUS_LOCATION_MAP[locationA];
  const locB = CAMPUS_LOCATION_MAP[locationB];
  if (!locA || !locB) return 40;

  const distance = Math.hypot(locA.x - locB.x, locA.y - locB.y);
  // Campus span is roughly ~600m diagonally
  const baseScore = Math.max(10, 95 - (distance / 550) * 80);
  const zoneBonus = locA.zone === locB.zone ? 8 : 0;

  return clampScore(baseScore + zoneBonus);
}

/**
 * Deterministic temporal compatibility score (0-100).
 * Found items typically occur at or after the lost timestamp.
 */
export function calculateTimeScore(lostAtIso: string, foundAtIso: string): number {
  const lostMs = Date.parse(lostAtIso);
  const foundMs = Date.parse(foundAtIso);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) return 50;

  const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);

  // Small negative delta (<= 2 hours) tolerated for approximate user estimates
  if (diffHours < -12) {
    return 10;
  }
  if (diffHours < -2) {
    return 35;
  }
  if (diffHours < 0) {
    return 82;
  }

  if (diffHours <= 2) return 100;
  if (diffHours <= 8) return 92;
  if (diffHours <= 24) return 82;
  if (diffHours <= 48) return 72;
  if (diffHours <= 96) return 56;
  if (diffHours <= 168) return 40;

  const days = diffHours / 24;
  return clampScore(Math.max(10, 38 - (days - 7) * 2));
}

export interface CompositeScoreInput {
  geminiScore: number;
  locationScore: number;
  timeScore: number;
}

/**
 * Weighted composite score (0-100):
 * - 65% Gemini multimodal/semantic similarity
 * - 20% Campus location proximity
 * - 15% Temporal gap compatibility
 */
export function computeCompositeMatchScore(input: CompositeScoreInput): number {
  const g = clampScore(input.geminiScore);
  const l = clampScore(input.locationScore);
  const t = clampScore(input.timeScore);

  return clampScore(g * 0.65 + l * 0.2 + t * 0.15);
}

export function isQualifyingMatch(totalScore: number): boolean {
  return totalScore > MATCH_SCORE_THRESHOLD;
}

export function formatTimeGapDescription(lostAtIso: string, foundAtIso: string): string {
  const lostMs = Date.parse(lostAtIso);
  const foundMs = Date.parse(foundAtIso);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) return 'unknown time gap';

  const diffHours = Math.round(((foundMs - lostMs) / (1000 * 60 * 60)) * 10) / 10;
  if (Math.abs(diffHours) < 1) {
    const mins = Math.max(1, Math.round(Math.abs(foundMs - lostMs) / 60000));
    return diffHours >= 0 ? `found ${mins}m after lost` : `found ${mins}m before reported lost`;
  }
  if (diffHours >= 0) {
    return diffHours >= 24
      ? `found ${Math.round(diffHours / 24)}d after lost`
      : `found ${diffHours}h after lost`;
  }
  return `found ${Math.abs(diffHours)}h before reported lost`;
}

import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { toPublicItem, toPublicVerificationSession } from '@/lib/security/sanitize';
import { MATCH_SCORE_THRESHOLD } from '@/lib/services/scoring';

export async function GET(req: NextRequest) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'matches-get',
    limit: 120,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const repo = await getRepository();
  const matches = await repo.listMatches({ minScore: MATCH_SCORE_THRESHOLD });

  const enriched = await Promise.all(
    matches.map(async (match) => {
      const [lostItem, foundItem, verification] = await Promise.all([
        repo.getItemById(match.lostItemId),
        repo.getItemById(match.foundItemId),
        repo.getVerificationByMatchId(match.id),
      ]);

      return {
        ...match,
        lostItem: lostItem ? toPublicItem(lostItem) : null,
        foundItem: foundItem ? toPublicItem(foundItem) : null,
        verification: verification ? toPublicVerificationSession(verification) : null,
      };
    })
  );

  return NextResponse.json({ matches: enriched });
}

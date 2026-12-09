import { randomUUID } from 'node:crypto';
import type { GeminiClientInterface } from '@/lib/agents/gemini-client';
import type { LostFoundRepository } from '@/lib/repositories/types';
import { getLocationLabel } from '@/lib/services/campus-locations';
import {
  calculateLocationScore,
  calculateTimeScore,
  clampScore,
  computeCompositeMatchScore,
  formatTimeGapDescription,
  isQualifyingMatch,
} from '@/lib/services/scoring';
import type { ItemReport, MatchRecord } from '@/lib/types/domain';

export class MatchingAgent {
  constructor(
    private readonly repo: LostFoundRepository,
    private readonly gemini: GeminiClientInterface
  ) {}

  async findMatchesForItem(sourceItem: ItemReport): Promise<MatchRecord[]> {
    const start = Date.now();
    const oppositeType = sourceItem.type === 'lost' ? 'found' : 'lost';
    const oppositeItems = await this.repo.listItems({ type: oppositeType });

    // Efficiency: exclude already Recovered items and already-evaluated pairs
    const candidatesToEvaluate: ItemReport[] = [];
    const existingMatches: MatchRecord[] = [];

    for (const candidate of oppositeItems) {
      if (candidate.status === 'Recovered') continue;
      const lostId = sourceItem.type === 'lost' ? sourceItem.id : candidate.id;
      const foundId = sourceItem.type === 'found' ? sourceItem.id : candidate.id;
      const existing = await this.repo.getMatchByPair(lostId, foundId);
      if (existing) {
        if (isQualifyingMatch(existing.totalScore)) {
          existingMatches.push(existing);
        }
      } else {
        candidatesToEvaluate.push(candidate);
      }
    }

    if (candidatesToEvaluate.length === 0) {
      await this.repo.appendAgentLog({
        id: `log-${randomUUID()}`,
        timestamp: new Date().toISOString(),
        agent: 'Matching Agent',
        action: 'evaluate_candidates',
        status: 'skipped',
        model: this.gemini.getModelName(),
        latencyMs: Date.now() - start,
        itemId: sourceItem.id,
        summary: 'No uncached opposite-type active candidates to evaluate.',
        metadata: { candidateCount: 0 },
      });
      return existingMatches;
    }

    // Efficiency: single batched Gemini call for all active opposite-type candidates
    const { results, mode } = await this.gemini.scoreMatchCandidates({
      source: sourceItem,
      candidates: candidatesToEvaluate,
    });

    const qualifyingMatches: MatchRecord[] = [...existingMatches];
    const now = new Date().toISOString();

    for (const candidate of candidatesToEvaluate) {
      const geminiResult = results.find((r) => r.candidateId === candidate.id);
      const geminiScore = clampScore(geminiResult?.similarityScore ?? 0);

      const lostItem = sourceItem.type === 'lost' ? sourceItem : candidate;
      const foundItem = sourceItem.type === 'found' ? sourceItem : candidate;

      const locationScore = calculateLocationScore(lostItem.location, foundItem.location);
      const timeScore = calculateTimeScore(lostItem.occurredAt, foundItem.occurredAt);
      const totalScore = computeCompositeMatchScore({
        geminiScore,
        locationScore,
        timeScore,
      });

      const gapSummary = formatTimeGapDescription(lostItem.occurredAt, foundItem.occurredAt);
      const locSummary =
        lostItem.location === foundItem.location
          ? `same location (${getLocationLabel(lostItem.location)})`
          : `${getLocationLabel(lostItem.location)} ↔ ${getLocationLabel(foundItem.location)}`;

      const reason = `${geminiResult?.reason ?? 'Semantic comparison completed.'} Spatial/time context: ${locSummary}, ${gapSummary}.`;

      const matchRecord: MatchRecord = {
        id: `match-${randomUUID()}`,
        lostItemId: lostItem.id,
        foundItemId: foundItem.id,
        geminiScore,
        locationScore,
        timeScore,
        totalScore,
        reason,
        status: 'Matched',
        createdAt: now,
        updatedAt: now,
      };

      // Cache all pair evaluations in repo so we never re-score the same pair
      await this.repo.saveMatch(matchRecord);

      if (isQualifyingMatch(totalScore)) {
        qualifyingMatches.push(matchRecord);

        if (lostItem.status === 'Reported') {
          await this.repo.updateItemStatus(lostItem.id, 'Matched');
        }
        if (foundItem.status === 'Reported') {
          await this.repo.updateItemStatus(foundItem.id, 'Matched');
        }

        await this.repo.saveNotification({
          id: `notif-${randomUUID()}`,
          type: 'match',
          title: `Potential Match Found (${totalScore}% confidence)`,
          message: `"${lostItem.title}" may match "${foundItem.title}" (${locSummary}, ${gapSummary}). Start ownership verification to claim.`,
          itemId: sourceItem.id,
          matchId: matchRecord.id,
          read: false,
          createdAt: now,
        });

        await this.repo.appendAgentLog({
          id: `log-${randomUUID()}`,
          timestamp: now,
          agent: 'Notification Agent',
          action: 'notify_match',
          status: 'success',
          model: 'in-app-dispatcher',
          latencyMs: 1,
          itemId: sourceItem.id,
          matchId: matchRecord.id,
          summary: `Dispatched new match notification (${totalScore}%) for ${lostItem.title} ↔ ${foundItem.title}.`,
        });
      }
    }

    await this.repo.appendAgentLog({
      id: `log-${randomUUID()}`,
      timestamp: new Date().toISOString(),
      agent: 'Matching Agent',
      action: 'score_opposite_items',
      status: mode === 'gemini' ? 'success' : 'fallback',
      model: this.gemini.getModelName(),
      latencyMs: Date.now() - start,
      itemId: sourceItem.id,
      summary: `Evaluated ${candidatesToEvaluate.length} candidate(s) in 1 batched call; found ${qualifyingMatches.length} qualifying match(es) > 60.`,
      metadata: {
        evaluated: candidatesToEvaluate.length,
        qualifying: qualifyingMatches.length,
      },
    });

    return qualifyingMatches.sort((a, b) => b.totalScore - a.totalScore);
  }
}

import { randomUUID } from 'node:crypto';
import type { GeminiClientInterface } from '@/lib/agents/gemini-client';
import type { LostFoundRepository } from '@/lib/repositories/types';
import { CAMPUS_LOCATION_MAP } from '@/lib/services/campus-locations';
import { toPublicVerificationSession } from '@/lib/security/sanitize';
import type {
  PublicVerificationSession,
  VerificationSession,
} from '@/lib/types/domain';

function createPickupCode(): string {
  return `LFD-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.floor(
    100 + Math.random() * 900
  )}`;
}

export class VerificationAgent {
  constructor(
    private readonly repo: LostFoundRepository,
    private readonly gemini: GeminiClientInterface
  ) {}

  async startVerification(matchId: string): Promise<PublicVerificationSession> {
    const start = Date.now();
    const match = await this.repo.getMatchById(matchId);
    if (!match) {
      throw new Error('Match not found.');
    }
    if (match.totalScore <= 60) {
      throw new Error('Match score must be above 60 to start ownership verification.');
    }

    const existing = await this.repo.getVerificationByMatchId(matchId);
    if (existing) {
      await this.repo.appendAgentLog({
        id: `log-${randomUUID()}`,
        timestamp: new Date().toISOString(),
        agent: 'Verification Agent',
        action: 'load_verification_questions',
        status: 'cached',
        model: this.gemini.getModelName(),
        latencyMs: Date.now() - start,
        matchId,
        summary: 'Reused existing 3 ownership verification questions without redundant Gemini call.',
      });
      return toPublicVerificationSession(existing);
    }

    const [foundItem, lostItem] = await Promise.all([
      this.repo.getItemById(match.foundItemId),
      this.repo.getItemById(match.lostItemId),
    ]);

    if (!foundItem || !lostItem) {
      throw new Error('Matched items no longer exist.');
    }

    const { questions, mode } = await this.gemini.generateVerificationQuestions({
      foundItem,
      lostItem,
    });

    const session: VerificationSession = {
      id: `ver-${randomUUID()}`,
      matchId,
      lostItemId: lostItem.id,
      foundItemId: foundItem.id,
      questions: questions.map((q, index) => ({
        id: `q-${index + 1}`,
        prompt: q.prompt,
      })),
      expectedCriteria: questions.map((q) => q.expectedCriterion),
      createdAt: new Date().toISOString(),
    };

    await this.repo.saveVerification(session);
    await this.repo.updateMatchStatus(matchId, 'Verification Pending');
    await this.repo.updateItemStatus(lostItem.id, 'Verification Pending');
    await this.repo.updateItemStatus(foundItem.id, 'Verification Pending');

    await this.repo.appendAgentLog({
      id: `log-${randomUUID()}`,
      timestamp: new Date().toISOString(),
      agent: 'Verification Agent',
      action: 'generate_questions',
      status: mode === 'gemini' ? 'success' : 'fallback',
      model: this.gemini.getModelName(),
      latencyMs: Date.now() - start,
      matchId,
      itemId: foundItem.id,
      summary: `Generated 3 non-leading ownership questions from hidden details of ${foundItem.title}; criteria kept server-side.`,
    });

    return toPublicVerificationSession(session);
  }

  async submitAnswers(
    matchId: string,
    answers: Array<{ questionId: string; answer: string }>
  ): Promise<PublicVerificationSession> {
    const start = Date.now();
    const session = await this.repo.getVerificationByMatchId(matchId);
    if (!session) {
      throw new Error('Verification session has not been started for this match.');
    }

    const foundItem = await this.repo.getItemById(session.foundItemId);
    if (!foundItem) {
      throw new Error('Found item record not found.');
    }

    const judgement = await this.gemini.judgeVerificationAnswers({
      foundItem,
      questions: session.questions,
      expectedCriteria: session.expectedCriteria,
      answers,
    });

    const now = new Date().toISOString();
    const campusLoc = CAMPUS_LOCATION_MAP[foundItem.location];
    const pickupDetails = judgement.verified
      ? {
          desk: campusLoc?.nearestDesk ?? 'Campus Central Lost & Found Desk',
          hours: 'Mon–Fri 08:00–19:00, Sat 10:00–15:00',
          code: createPickupCode(),
          instructions:
            'Present your campus photo ID and pickup code at the desk to collect your item.',
        }
      : undefined;

    const updatedSession: VerificationSession = {
      ...session,
      claimantAnswers: answers,
      verified: judgement.verified,
      confidence: Math.round(judgement.confidence),
      judgementReason: judgement.reasoning,
      pickupDetails,
      completedAt: now,
    };

    await this.repo.saveVerification(updatedSession);

    if (judgement.verified && pickupDetails) {
      await this.repo.updateMatchStatus(matchId, 'Verified');
      await this.repo.updateItemStatus(session.lostItemId, 'Verified', {
        pickupLocation: pickupDetails.desk,
        pickupCode: pickupDetails.code,
      });
      await this.repo.updateItemStatus(session.foundItemId, 'Verified', {
        pickupLocation: pickupDetails.desk,
        pickupCode: pickupDetails.code,
      });

      await this.repo.saveNotification({
        id: `notif-${randomUUID()}`,
        type: 'verification',
        title: `Ownership Verified (${Math.round(judgement.confidence)}% confidence)`,
        message: `${judgement.reasoning} Your claim for "${foundItem.title}" is approved.`,
        itemId: session.lostItemId,
        matchId,
        read: false,
        createdAt: now,
      });

      await this.repo.saveNotification({
        id: `notif-${randomUUID()}`,
        type: 'pickup',
        title: `Pickup Ready: ${pickupDetails.code}`,
        message: `Collect "${foundItem.title}" at ${pickupDetails.desk} (${pickupDetails.hours}). Pickup code: ${pickupDetails.code}.`,
        itemId: session.lostItemId,
        matchId,
        read: false,
        createdAt: now,
      });
    } else {
      await this.repo.updateMatchStatus(matchId, 'Verification Pending');
      await this.repo.saveNotification({
        id: `notif-${randomUUID()}`,
        type: 'verification',
        title: `Verification Needs More Detail (${Math.round(judgement.confidence)}% confidence)`,
        message: `${judgement.reasoning} You may retry with more specific ownership details.`,
        itemId: session.lostItemId,
        matchId,
        read: false,
        createdAt: now,
      });
    }

    await this.repo.appendAgentLog({
      id: `log-${randomUUID()}`,
      timestamp: now,
      agent: 'Verification Agent',
      action: 'judge_answers',
      status: judgement.mode === 'gemini' ? 'success' : 'fallback',
      model: this.gemini.getModelName(),
      latencyMs: Date.now() - start,
      matchId,
      itemId: session.foundItemId,
      summary: `Judged verification: verified=${judgement.verified} (${Math.round(judgement.confidence)}% confidence).`,
      metadata: {
        verified: judgement.verified,
        confidence: Math.round(judgement.confidence),
      },
    });

    await this.repo.appendAgentLog({
      id: `log-${randomUUID()}`,
      timestamp: now,
      agent: 'Notification Agent',
      action: 'notify_verification_result',
      status: 'success',
      model: 'in-app-dispatcher',
      latencyMs: 1,
      matchId,
      itemId: session.lostItemId,
      summary: judgement.verified
        ? `Sent verification approval and pickup instructions (${pickupDetails?.code}).`
        : 'Sent verification unsuccessful notice to claimant.',
    });

    return toPublicVerificationSession(updatedSession);
  }
}

import { describe, expect, it, vi } from 'vitest';
import type { GeminiClientInterface } from '@/lib/agents/gemini-client';
import { MemoryRepository } from '@/lib/repositories/memory-repository';
import { LostFoundService } from '@/lib/services/item-service';
import { createSeedPayload } from '@/lib/services/seed-data';

function createMockGeminiClient(): GeminiClientInterface {
  return {
    isConfigured: () => true,
    getModelName: () => 'gemini-2.5-flash-mock',
    extractItemAttributes: vi.fn<GeminiClientInterface['extractItemAttributes']>(
      async ({ description }) => ({
        mode: 'gemini' as const,
        attributes: {
          category: 'Wallet & ID',
          colour: 'Black',
          brand: 'Fossil',
          uniqueMarks: ['Scratch on corner'],
          summary: description.slice(0, 100),
          hiddenDetails: ['Campus transit card #9921', 'Small receipt from Bean & Bytes'],
        },
      })
    ),
    scoreMatchCandidates: vi.fn<GeminiClientInterface['scoreMatchCandidates']>(
      async ({ candidates }) => ({
        mode: 'gemini' as const,
        results: candidates.map((c) => ({
          candidateId: c.id,
          similarityScore: c.id === 'lost-5' ? 92 : 12,
          reason:
            c.id === 'lost-5'
              ? 'Both describe a black Fossil leather bifold wallet with transit pass.'
              : 'Different item category.',
        })),
      })
    ),
    generateVerificationQuestions: vi.fn<GeminiClientInterface['generateVerificationQuestions']>(
      async () => ({
        mode: 'gemini' as const,
        questions: [
          {
            prompt: 'What stickers are on the top lid of your laptop?',
            expectedCriterion: 'Holographic rocket sticker',
          },
          {
            prompt: 'What colour is the webcam cover attached above the screen?',
            expectedCriterion: 'Blue plastic webcam slider',
          },
          {
            prompt: 'What image is shown on the lock screen wallpaper?',
            expectedCriterion: 'Mountain lake wallpaper',
          },
        ],
      })
    ),
    judgeVerificationAnswers: vi.fn<GeminiClientInterface['judgeVerificationAnswers']>(
      async ({ answers }) => {
        const joined = answers.map((a) => a.answer.toLowerCase()).join(' ');
        const ok = joined.includes('rocket') && joined.includes('blue') && joined.includes('mountain');
        return {
          mode: 'gemini' as const,
          verified: ok,
          confidence: ok ? 95 : 22,
          reasoning: ok
            ? 'All three private details matched the found item record.'
            : 'Submitted answers did not match the hidden verification details.',
        };
      }
    ),
  };
}

describe('Agentic Workflow & Ownership Verification Flow (Mocked Gemini)', () => {
  it('never leaks expected answers when generating questions and verifies true owner with pickup details', async () => {
    const repo = new MemoryRepository();
    await repo.seed(createSeedPayload());
    const mockGemini = createMockGeminiClient();
    const service = new LostFoundService(repo, mockGemini);

    // Match-1 is lost-1 <-> found-1 (MacBook Pro) in "Matched" status
    const session = await service.startVerification('match-1');

    // Security assertion: expectedCriteria must never be returned to claimant
    expect('expectedCriteria' in session).toBe(false);
    expect(session.questions).toHaveLength(3);
    expect(JSON.stringify(session.questions)).not.toContain('Mountain lake wallpaper');

    // Starting verification moves both items and match to Verification Pending
    const lostItemPending = await repo.getItemById('lost-1');
    expect(lostItemPending?.status).toBe('Verification Pending');

    // Wrong answers should fail verification without issuing pickup details
    const failedAttempt = await service.submitVerification('match-1', [
      { questionId: 'q-1', answer: 'No stickers' },
      { questionId: 'q-2', answer: 'Red tape' },
      { questionId: 'q-3', answer: 'Solid black' },
    ]);
    expect(failedAttempt.verified).toBe(false);
    expect(failedAttempt.pickupDetails).toBeUndefined();

    // Correct answers should verify ownership, generate pickup details, and dispatch notifications
    const verifiedAttempt = await service.submitVerification('match-1', [
      { questionId: 'q-1', answer: 'A holographic rocket sticker' },
      { questionId: 'q-2', answer: 'Blue plastic webcam slider' },
      { questionId: 'q-3', answer: 'A mountain lake photo' },
    ]);
    expect(verifiedAttempt.verified).toBe(true);
    expect(verifiedAttempt.confidence).toBe(95);
    expect(verifiedAttempt.pickupDetails?.code).toMatch(/^LFD-/);

    const verifiedItem = await repo.getItemById('lost-1');
    expect(verifiedItem?.status).toBe('Verified');

    // Marking recovered closes both lost and found records
    const recovered = await service.updateItemStatus('lost-1', 'Recovered');
    expect(recovered?.status).toBe('Recovered');
    expect((await repo.getItemById('found-1'))?.status).toBe('Recovered');

    const notifications = await repo.listNotifications();
    expect(notifications.some((n) => n.type === 'pickup' && n.matchId === 'match-1')).toBe(true);
  });

  it('caches extraction results by content hash to avoid redundant Gemini calls and discovers new matches > 60', async () => {
    const repo = new MemoryRepository();
    await repo.seed(createSeedPayload());
    const mockGemini = createMockGeminiClient();
    const service = new LostFoundService(repo, mockGemini);

    const reportPayload = {
      type: 'found' as const,
      description:
        'Found a black Fossil leather bifold wallet near the Performing Arts Auditorium with a transit card.',
      location: 'auditorium' as const,
      occurredAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
      reporterName: 'Usher Staff',
      hiddenNotes: 'Campus transit card #9921 inside',
    };

    const first = await service.reportItem(reportPayload);
    expect(first.extractionCacheHit).toBe(false);
    expect(first.matches.length).toBe(1);
    expect(first.matches[0].lostItemId).toBe('lost-5');
    expect(first.matches[0].totalScore).toBeGreaterThan(60);

    // Submitting identical content again should hit extraction cache (no 2nd extractItemAttributes call)
    const second = await service.reportItem(reportPayload);
    expect(second.extractionCacheHit).toBe(true);
    expect(mockGemini.extractItemAttributes).toHaveBeenCalledTimes(1);

    const logs = await repo.listAgentLogs();
    expect(logs.some((l) => l.agent === 'Extraction Agent' && l.status === 'cached')).toBe(true);
    expect(logs.some((l) => l.agent === 'Matching Agent')).toBe(true);
  });
});

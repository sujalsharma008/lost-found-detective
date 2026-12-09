import { randomUUID } from 'node:crypto';
import { ExtractionAgent } from '@/lib/agents/extraction-agent';
import { GeminiClient, type GeminiClientInterface } from '@/lib/agents/gemini-client';
import { MatchingAgent } from '@/lib/agents/matching-agent';
import { VerificationAgent } from '@/lib/agents/verification-agent';
import type { LostFoundRepository } from '@/lib/repositories/types';
import { normalizeText, toPublicItem } from '@/lib/security/sanitize';
import { createSeedPayload } from '@/lib/services/seed-data';
import type { CreateItemInput } from '@/lib/validation/schemas';
import type {
  ItemReport,
  ItemStatus,
  MatchRecord,
  PublicItemReport,
  PublicVerificationSession,
} from '@/lib/types/domain';

export class LostFoundService {
  private readonly extractionAgent: ExtractionAgent;
  private readonly matchingAgent: MatchingAgent;
  private readonly verificationAgent: VerificationAgent;

  constructor(
    private readonly repo: LostFoundRepository,
    gemini: GeminiClientInterface = new GeminiClient()
  ) {
    this.extractionAgent = new ExtractionAgent(repo, gemini);
    this.matchingAgent = new MatchingAgent(repo, gemini);
    this.verificationAgent = new VerificationAgent(repo, gemini);
  }

  async reportItem(input: CreateItemInput): Promise<{
    item: PublicItemReport;
    matches: MatchRecord[];
    extractionCacheHit: boolean;
  }> {
    const itemId = `${input.type}-${randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    const description = normalizeText(input.description);
    const hiddenNotes = input.hiddenNotes ? normalizeText(input.hiddenNotes) : undefined;
    const reporterName = normalizeText(input.reporterName);

    const { attributes, contentHash, cacheHit } = await this.extractionAgent.extract({
      itemId,
      description,
      imageDataUrl: input.imageDataUrl,
      hiddenNotes: input.type === 'found' ? hiddenNotes : undefined,
    });

    const titleBrand =
      attributes.brand && !/unknown|unbranded/i.test(attributes.brand)
        ? `${attributes.brand} `
        : '';
    const titleColour =
      attributes.colour && !/unspecified/i.test(attributes.colour)
        ? `${attributes.colour} `
        : '';
    const title = `${titleColour}${titleBrand}${attributes.category}`.trim() || 'Reported Item';

    const mimeMatch = input.imageDataUrl?.match(/^data:(image\/[a-z+]+);base64,/);

    const item: ItemReport = {
      id: itemId,
      type: input.type,
      title,
      description,
      location: input.location,
      occurredAt: new Date(input.occurredAt).toISOString(),
      createdAt: now,
      status: 'Reported',
      reporterName,
      imageDataUrl: input.imageDataUrl,
      imageMimeType: mimeMatch?.[1],
      contentHash,
      extracted: attributes,
      hiddenNotes: input.type === 'found' ? hiddenNotes : undefined,
    };

    await this.repo.saveItem(item);

    const matches = await this.matchingAgent.findMatchesForItem(item);
    const latestItem = (await this.repo.getItemById(item.id)) ?? item;

    return {
      item: toPublicItem(latestItem),
      matches,
      extractionCacheHit: cacheHit,
    };
  }

  async startVerification(matchId: string): Promise<PublicVerificationSession> {
    return this.verificationAgent.startVerification(matchId);
  }

  async submitVerification(
    matchId: string,
    answers: Array<{ questionId: string; answer: string }>
  ): Promise<PublicVerificationSession> {
    return this.verificationAgent.submitAnswers(matchId, answers);
  }

  async updateItemStatus(itemId: string, status: ItemStatus): Promise<PublicItemReport | null> {
    const updated = await this.repo.updateItemStatus(itemId, status);
    if (!updated) return null;

    if (status === 'Recovered') {
      const relatedMatches = await this.repo.listMatches({ itemId });
      for (const match of relatedMatches) {
        if (match.status === 'Verified' || match.status === 'Matched' || match.status === 'Verification Pending') {
          await this.repo.updateMatchStatus(match.id, 'Recovered');
          const counterpartId = match.lostItemId === itemId ? match.foundItemId : match.lostItemId;
          await this.repo.updateItemStatus(counterpartId, 'Recovered');
        }
      }

      await this.repo.saveNotification({
        id: `notif-${randomUUID()}`,
        type: 'pickup',
        title: `Item Recovered: ${updated.title}`,
        message: `"${updated.title}" has been marked as Recovered and the case is closed.`,
        itemId: updated.id,
        read: false,
        createdAt: new Date().toISOString(),
      });

      await this.repo.appendAgentLog({
        id: `log-${randomUUID()}`,
        timestamp: new Date().toISOString(),
        agent: 'Notification Agent',
        action: 'mark_recovered',
        status: 'success',
        model: 'in-app-dispatcher',
        latencyMs: 1,
        itemId: updated.id,
        summary: `Closed recovery loop for ${updated.title} and notified parties.`,
      });
    }

    return toPublicItem(updated);
  }

  async resetDemoData(): Promise<void> {
    await this.repo.reset(createSeedPayload());
  }
}

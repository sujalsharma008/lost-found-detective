import { createHash, randomUUID } from 'node:crypto';
import type { GeminiClientInterface } from '@/lib/agents/gemini-client';
import type { LostFoundRepository } from '@/lib/repositories/types';
import type { ExtractedAttributes } from '@/lib/types/domain';

export function computeExtractionContentHash(input: {
  description: string;
  imageDataUrl?: string;
  hiddenNotes?: string;
}): string {
  return createHash('sha256')
    .update(input.description.trim())
    .update('|')
    .update(input.imageDataUrl ?? '')
    .update('|')
    .update(input.hiddenNotes ?? '')
    .digest('hex');
}

export class ExtractionAgent {
  constructor(
    private readonly repo: LostFoundRepository,
    private readonly gemini: GeminiClientInterface
  ) {}

  async extract(input: {
    itemId: string;
    description: string;
    imageDataUrl?: string;
    hiddenNotes?: string;
  }): Promise<{
    attributes: ExtractedAttributes;
    contentHash: string;
    cacheHit: boolean;
  }> {
    const start = Date.now();
    const contentHash = computeExtractionContentHash(input);
    const cached = await this.repo.getCachedExtraction(contentHash);

    if (cached) {
      await this.repo.appendAgentLog({
        id: `log-${randomUUID()}`,
        timestamp: new Date().toISOString(),
        agent: 'Extraction Agent',
        action: 'extract_attributes',
        status: 'cached',
        model: this.gemini.getModelName(),
        latencyMs: Date.now() - start,
        itemId: input.itemId,
        summary: `Cache hit for content hash ${contentHash.slice(0, 10)}; skipped redundant Gemini call (${cached.category} / ${cached.colour}).`,
        metadata: { cacheHit: true, category: cached.category },
      });
      return { attributes: cached, contentHash, cacheHit: true };
    }

    const { attributes, mode } = await this.gemini.extractItemAttributes({
      description: input.description,
      imageDataUrl: input.imageDataUrl,
      hiddenNotes: input.hiddenNotes,
    });

    await this.repo.setCachedExtraction(contentHash, attributes);

    await this.repo.appendAgentLog({
      id: `log-${randomUUID()}`,
      timestamp: new Date().toISOString(),
      agent: 'Extraction Agent',
      action: 'extract_attributes',
      status: mode === 'gemini' ? 'success' : 'fallback',
      model: this.gemini.getModelName(),
      latencyMs: Date.now() - start,
      itemId: input.itemId,
      summary: `Extracted ${attributes.category} (${attributes.colour}, ${attributes.brand}) with ${attributes.uniqueMarks.length} unique mark(s).`,
      metadata: {
        cacheHit: false,
        hasImage: Boolean(input.imageDataUrl),
        category: attributes.category,
      },
    });

    return { attributes, contentHash, cacheHit: false };
  }
}

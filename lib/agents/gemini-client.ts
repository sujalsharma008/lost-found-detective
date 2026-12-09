import { GoogleGenAI, Type, type Schema } from '@google/genai';
import {
  extractedAttributesSchema,
  geminiMatchResultSchema,
  geminiVerificationJudgementSchema,
  geminiVerificationQuestionsSchema,
} from '@/lib/validation/schemas';
import type { ExtractedAttributes, ItemReport, VerificationQuestion } from '@/lib/types/domain';
import { getLocationLabel } from '@/lib/services/campus-locations';

export type AgentExecutionMode = 'gemini' | 'fallback';

export interface GeminiClientInterface {
  isConfigured(): boolean;
  getModelName(): string;
  extractItemAttributes(input: {
    description: string;
    imageDataUrl?: string;
    hiddenNotes?: string;
  }): Promise<{ attributes: ExtractedAttributes; mode: AgentExecutionMode }>;
  scoreMatchCandidates(input: {
    source: ItemReport;
    candidates: ItemReport[];
  }): Promise<{
    results: Array<{ candidateId: string; similarityScore: number; reason: string }>;
    mode: AgentExecutionMode;
  }>;
  generateVerificationQuestions(input: {
    foundItem: ItemReport;
    lostItem: ItemReport;
  }): Promise<{
    questions: Array<{ prompt: string; expectedCriterion: string }>;
    mode: AgentExecutionMode;
  }>;
  judgeVerificationAnswers(input: {
    foundItem: ItemReport;
    questions: VerificationQuestion[];
    expectedCriteria: string[];
    answers: Array<{ questionId: string; answer: string }>;
  }): Promise<{
    verified: boolean;
    confidence: number;
    reasoning: string;
    mode: AgentExecutionMode;
  }>;
}

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

function parseInlineImage(dataUrl?: string): { mimeType: string; data: string } | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
}

/** Deterministic fallback extractor used ONLY when GEMINI_API_KEY is not configured. */
function fallbackExtractAttributes(input: {
  description: string;
  hiddenNotes?: string;
}): ExtractedAttributes {
  const text = `${input.description} ${input.hiddenNotes ?? ''}`.trim();
  const lower = text.toLowerCase();

  const categoryRules: Array<[string, RegExp]> = [
    ['Electronics', /\b(laptop|macbook|ipad|tablet|airpods|earbuds|headphones|phone|iphone|charger|kindle|watch)\b/],
    ['Water Bottle', /\b(bottle|hydro\s?flask|stanley|thermos|tumbler|flask|mug)\b/],
    ['Wallet & ID', /\b(wallet|cardholder|id card|student id|passport|license|purse)\b/],
    ['Keys', /\b(key|keys|keychain|lanyard|fob)\b/],
    ['Eyewear', /\b(glasses|sunglasses|ray-?ban|frames|case)\b/],
    ['Bags', /\b(backpack|bag|tote|duffel|pouch|messenger)\b/],
    ['Clothing', /\b(jacket|hoodie|coat|scarf|hat|cap|beanie|sweater)\b/],
  ];

  const colourList = [
    'black', 'navy', 'blue', 'silver', 'space gray', 'gray', 'grey', 'white',
    'red', 'orange', 'green', 'olive', 'brown', 'tortoiseshell', 'gold', 'pink', 'purple',
  ];
  const brandList = [
    'Apple', 'MacBook', 'Sony', 'Hydro Flask', 'Stanley', 'Ray-Ban', 'Casio',
    'Nike', 'North Face', 'Fjallraven', 'Logitech', 'Samsung', 'Herschel',
  ];

  const category = categoryRules.find(([, re]) => re.test(lower))?.[0] ?? 'Personal Item';
  const colour = colourList.find((c) => lower.includes(c)) ?? 'Unspecified';
  const brand = brandList.find((b) => lower.includes(b.toLowerCase())) ?? 'Unbranded / Unknown';

  const sentences = input.description
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const uniqueMarks = sentences
    .filter((s) => /\b(sticker|scratch|dent|engraving|initial|crack|tag|charm|inside|case|band)\b/i.test(s))
    .slice(0, 4);

  const hiddenDetails = [
    ...(input.hiddenNotes ? [input.hiddenNotes] : []),
    ...uniqueMarks,
  ].slice(0, 4);

  if (hiddenDetails.length === 0) {
    hiddenDetails.push(`Item reported with description: ${input.description.slice(0, 120)}`);
  }

  return {
    category,
    colour: colour.replace(/\b\w/g, (c) => c.toUpperCase()),
    brand,
    uniqueMarks: uniqueMarks.length > 0 ? uniqueMarks : [sentences[0] ?? input.description.slice(0, 80)],
    summary: `${colour} ${brand !== 'Unbranded / Unknown' ? brand + ' ' : ''}${category.toLowerCase()} — ${input.description.slice(0, 120)}`.trim(),
    hiddenDetails,
  };
}

export class GeminiClient implements GeminiClientInterface {
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private ai: GoogleGenAI | null = null;

  constructor(
    apiKey = process.env.GEMINI_API_KEY,
    model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL
  ) {
    const trimmedKey = apiKey?.trim();
    this.apiKey =
      trimmedKey && trimmedKey !== 'your_gemini_api_key_here' ? trimmedKey : undefined;
    this.model = model?.trim() || DEFAULT_GEMINI_MODEL;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  getModelName(): string {
    return this.isConfigured() ? this.model : 'local-heuristic-fallback';
  }

  private getSdk(): GoogleGenAI {
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY is not configured');
    }
    if (!this.ai) {
      this.ai = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.ai;
  }

  async extractItemAttributes(input: {
    description: string;
    imageDataUrl?: string;
    hiddenNotes?: string;
  }): Promise<{ attributes: ExtractedAttributes; mode: AgentExecutionMode }> {
    if (!this.isConfigured()) {
      return {
        attributes: fallbackExtractAttributes(input),
        mode: 'fallback',
      };
    }

    const ai = this.getSdk();
    const inlineImage = parseInlineImage(input.imageDataUrl);

    const promptText = [
      'You are the Extraction Agent for a campus Lost & Found platform.',
      'Analyze the provided item description, optional photo, and optional finder hidden notes.',
      'Return structured JSON describing the physical item accurately.',
      'Put specific internal/non-obvious details (e.g., contents, serial fragments, sticker text, lockscreen details, inner engravings) in hiddenDetails so they can later be used for ownership verification without exposing them publicly.',
      '',
      `Description: ${input.description}`,
      input.hiddenNotes ? `Finder Hidden Notes: ${input.hiddenNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const contents: Array<string | { inlineData: { mimeType: string; data: string } }> = [promptText];
    if (inlineImage) {
      contents.push({ inlineData: inlineImage });
    }

    const schema: Schema = {
      type: Type.OBJECT,
      properties: {
        category: { type: Type.STRING },
        colour: { type: Type.STRING },
        brand: { type: Type.STRING },
        uniqueMarks: { type: Type.ARRAY, items: { type: Type.STRING } },
        summary: { type: Type.STRING },
        hiddenDetails: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['category', 'colour', 'brand', 'uniqueMarks', 'summary', 'hiddenDetails'],
    };

    const response = await ai.models.generateContent({
      model: this.model,
      contents,
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    });

    const parsed = extractedAttributesSchema.parse(JSON.parse(response.text ?? '{}'));
    return { attributes: parsed, mode: 'gemini' };
  }

  async scoreMatchCandidates(input: {
    source: ItemReport;
    candidates: ItemReport[];
  }): Promise<{
    results: Array<{ candidateId: string; similarityScore: number; reason: string }>;
    mode: AgentExecutionMode;
  }> {
    if (input.candidates.length === 0) {
      return { results: [], mode: this.isConfigured() ? 'gemini' : 'fallback' };
    }

    if (!this.isConfigured()) {
      const sourceTokens = tokenize(
        `${input.source.extracted.category} ${input.source.extracted.colour} ${input.source.extracted.brand} ${input.source.description} ${input.source.extracted.uniqueMarks.join(' ')}`
      );
      const results = input.candidates.map((cand) => {
        const candTokens = tokenize(
          `${cand.extracted.category} ${cand.extracted.colour} ${cand.extracted.brand} ${cand.description} ${cand.extracted.uniqueMarks.join(' ')}`
        );
        const sameCategory =
          input.source.extracted.category.toLowerCase() === cand.extracted.category.toLowerCase();
        let overlap = 0;
        for (const tok of sourceTokens) {
          if (candTokens.has(tok)) overlap++;
        }
        const union = new Set([...sourceTokens, ...candTokens]).size || 1;
        const jaccard = overlap / union;
        const score = Math.min(
          96,
          Math.round((sameCategory ? 38 : 5) + jaccard * 85)
        );
        return {
          candidateId: cand.id,
          similarityScore: score,
          reason: sameCategory
            ? `Matching ${cand.extracted.category} category with ${overlap} shared descriptive attributes.`
            : `Different item categories (${input.source.extracted.category} vs ${cand.extracted.category}).`,
        };
      });
      return { results, mode: 'fallback' };
    }

    const ai = this.getSdk();
    const sourcePayload = {
      id: input.source.id,
      type: input.source.type,
      location: getLocationLabel(input.source.location),
      occurredAt: input.source.occurredAt,
      category: input.source.extracted.category,
      colour: input.source.extracted.colour,
      brand: input.source.extracted.brand,
      uniqueMarks: input.source.extracted.uniqueMarks,
      summary: input.source.extracted.summary,
      description: input.source.description,
    };

    const candidatesPayload = input.candidates.map((c) => ({
      candidateId: c.id,
      type: c.type,
      location: getLocationLabel(c.location),
      occurredAt: c.occurredAt,
      category: c.extracted.category,
      colour: c.extracted.colour,
      brand: c.extracted.brand,
      uniqueMarks: c.extracted.uniqueMarks,
      summary: c.extracted.summary,
      description: c.description,
    }));

    const prompt = [
      'You are the Matching Agent for a campus Lost & Found system.',
      'Compare the SOURCE item against every CANDIDATE opposite-type item.',
      'Score visual and semantic item identity similarity from 0 to 100 (100 = clearly the exact same physical item; <25 = clearly different items).',
      'Provide a concise 1-sentence reason for each candidate.',
      'Never leak private hiddenDetails in your reason.',
      '',
      `SOURCE: ${JSON.stringify(sourcePayload)}`,
      `CANDIDATES: ${JSON.stringify(candidatesPayload)}`,
    ].join('\n');

    const schema: Schema = {
      type: Type.OBJECT,
      properties: {
        matches: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              candidateId: { type: Type.STRING },
              similarityScore: { type: Type.NUMBER },
              reason: { type: Type.STRING },
            },
            required: ['candidateId', 'similarityScore', 'reason'],
          },
        },
      },
      required: ['matches'],
    };

    const response = await ai.models.generateContent({
      model: this.model,
      contents: prompt,
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    });

    const parsed = geminiMatchResultSchema.parse(JSON.parse(response.text ?? '{}'));
    return { results: parsed.matches, mode: 'gemini' };
  }

  async generateVerificationQuestions(input: {
    foundItem: ItemReport;
    lostItem: ItemReport;
  }): Promise<{
    questions: Array<{ prompt: string; expectedCriterion: string }>;
    mode: AgentExecutionMode;
  }> {
    if (!this.isConfigured()) {
      const details = [
        ...input.foundItem.extracted.hiddenDetails,
        ...input.foundItem.extracted.uniqueMarks,
      ];
      const d1 = details[0] ?? `${input.foundItem.extracted.colour} ${input.foundItem.extracted.brand}`;
      const d2 = details[1] ?? input.foundItem.description.slice(0, 80);
      const d3 = details[2] ?? getLocationLabel(input.foundItem.location);

      return {
        questions: [
          {
            prompt: `Can you describe any specific stickers, markings, engravings, or wear on your ${input.foundItem.extracted.category.toLowerCase()}?`,
            expectedCriterion: d1,
          },
          {
            prompt: `What distinctive accessory, case, or contents were inside or attached to this ${input.foundItem.extracted.category.toLowerCase()}?`,
            expectedCriterion: d2,
          },
          {
            prompt: `Approximately where and what colour/brand details confirm this item belongs to you?`,
            expectedCriterion: `${input.foundItem.extracted.colour} ${input.foundItem.extracted.brand} near ${d3}`,
          },
        ],
        mode: 'fallback',
      };
    }

    const ai = this.getSdk();
    const foundSecrets = {
      category: input.foundItem.extracted.category,
      colour: input.foundItem.extracted.colour,
      brand: input.foundItem.extracted.brand,
      uniqueMarks: input.foundItem.extracted.uniqueMarks,
      hiddenDetails: input.foundItem.extracted.hiddenDetails,
      hiddenNotes: input.foundItem.hiddenNotes ?? '',
      description: input.foundItem.description,
    };

    const prompt = [
      'You are the Verification Agent for a campus Lost & Found system.',
      'Generate EXACTLY 3 ownership verification questions based on the FOUND item details below.',
      'CRITICAL SECURITY RULE: Never reveal or hint at the answers inside the question prompt! Ask open-ended, non-leading questions that only the true owner can answer.',
      'For each question, also output expectedCriterion (stored privately on the server for grading, never shown to the claimant).',
      '',
      `FOUND ITEM PRIVATE RECORD: ${JSON.stringify(foundSecrets)}`,
      `LOST CLAIM SUMMARY: ${input.lostItem.extracted.summary}`,
    ].join('\n');

    const schema: Schema = {
      type: Type.OBJECT,
      properties: {
        questions: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              prompt: { type: Type.STRING },
              expectedCriterion: { type: Type.STRING },
            },
            required: ['prompt', 'expectedCriterion'],
          },
        },
      },
      required: ['questions'],
    };

    const response = await ai.models.generateContent({
      model: this.model,
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    });

    const parsed = geminiVerificationQuestionsSchema.parse(JSON.parse(response.text ?? '{}'));
    return { questions: parsed.questions, mode: 'gemini' };
  }

  async judgeVerificationAnswers(input: {
    foundItem: ItemReport;
    questions: VerificationQuestion[];
    expectedCriteria: string[];
    answers: Array<{ questionId: string; answer: string }>;
  }): Promise<{
    verified: boolean;
    confidence: number;
    reasoning: string;
    mode: AgentExecutionMode;
  }> {
    if (!this.isConfigured()) {
      const answerText = input.answers.map((a) => a.answer.toLowerCase()).join(' ');
      const criteriaTokens = tokenize(
        `${input.expectedCriteria.join(' ')} ${input.foundItem.extracted.hiddenDetails.join(' ')} ${input.foundItem.extracted.uniqueMarks.join(' ')} ${input.foundItem.extracted.brand} ${input.foundItem.extracted.colour}`
      );
      const answerTokens = tokenize(answerText);

      let hits = 0;
      for (const tok of answerTokens) {
        if (criteriaTokens.has(tok)) hits++;
      }

      const ratio = criteriaTokens.size > 0 ? hits / Math.min(8, criteriaTokens.size) : 0;
      const confidence = Math.min(98, Math.max(15, Math.round(ratio * 100)));
      const verified = hits >= 2 && confidence >= 55;

      return {
        verified,
        confidence,
        reasoning: verified
          ? `Claimant responses matched ${hits} hidden verification details from the found item record.`
          : 'Claimant responses did not sufficiently match the hidden ownership details on file.',
        mode: 'fallback',
      };
    }

    const ai = this.getSdk();
    const qaPairs = input.questions.map((q, idx) => {
      const ans = input.answers.find((a) => a.questionId === q.id)?.answer ?? '';
      return {
        question: q.prompt,
        expectedCriterion: input.expectedCriteria[idx] ?? '',
        claimantAnswer: ans,
      };
    });

    const prompt = [
      'You are the Verification Judge Agent for a campus Lost & Found system.',
      'Compare the claimant answers against the FOUND item hidden details and expected criteria.',
      'Be fair to paraphrasing and approximate wording, but reject vague guesses or contradictory facts.',
      'Return verified (true only if the claimant clearly demonstrates genuine ownership), confidence (0-100), and a concise reasoning message (do NOT expose unmentioned hidden secrets if verified is false).',
      '',
      `FOUND ITEM HIDDEN RECORD: ${JSON.stringify({
        category: input.foundItem.extracted.category,
        colour: input.foundItem.extracted.colour,
        brand: input.foundItem.extracted.brand,
        uniqueMarks: input.foundItem.extracted.uniqueMarks,
        hiddenDetails: input.foundItem.extracted.hiddenDetails,
        hiddenNotes: input.foundItem.hiddenNotes ?? '',
      })}`,
      `Q&A EVALUATION: ${JSON.stringify(qaPairs)}`,
    ].join('\n');

    const schema: Schema = {
      type: Type.OBJECT,
      properties: {
        verified: { type: Type.BOOLEAN },
        confidence: { type: Type.NUMBER },
        reasoning: { type: Type.STRING },
      },
      required: ['verified', 'confidence', 'reasoning'],
    };

    const response = await ai.models.generateContent({
      model: this.model,
      contents: prompt,
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    });

    const parsed = geminiVerificationJudgementSchema.parse(JSON.parse(response.text ?? '{}'));
    return { ...parsed, mode: 'gemini' };
  }
}

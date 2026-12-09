import { z } from 'zod';
import { CAMPUS_LOCATIONS } from '@/lib/services/campus-locations';
import { ITEM_STATUSES, type CampusLocationId } from '@/lib/types/domain';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

/** Maximum raw base64 data URL size allowed (< 1 MB decoded image). */
export const MAX_IMAGE_DATA_URL_LENGTH = 1_400_000;
export const MAX_IMAGE_BYTES = 1024 * 1024;

const campusLocationIds = CAMPUS_LOCATIONS.map((loc) => loc.id) as [
  CampusLocationId,
  ...CampusLocationId[],
];

export const campusLocationSchema = z.enum(campusLocationIds);

const dataUrlRegex = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

export const safeImageDataUrlSchema = z
  .string()
  .max(MAX_IMAGE_DATA_URL_LENGTH, 'Image exceeds maximum allowed size of 1 MB.')
  .refine((val) => dataUrlRegex.test(val), {
    message: 'Only JPEG, PNG, WebP, or GIF image uploads are allowed.',
  })
  .refine((val) => {
    const match = val.match(dataUrlRegex);
    if (!match) return false;
    const base64Body = match[2];
    const padding = base64Body.endsWith('==') ? 2 : base64Body.endsWith('=') ? 1 : 0;
    const approxBytes = Math.floor((base64Body.length * 3) / 4) - padding;
    return approxBytes < MAX_IMAGE_BYTES;
  }, 'Image file size must be under 1 MB.');

export const createItemSchema = z.object({
  type: z.enum(['lost', 'found']),
  description: z
    .string()
    .trim()
    .min(10, 'Please provide a description of at least 10 characters.')
    .max(1200, 'Description must be 1200 characters or fewer.'),
  location: campusLocationSchema,
  occurredAt: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Please provide a valid date and time.',
    })
    .refine((val) => Date.parse(val) <= Date.now() + 15 * 60 * 1000, {
      message: 'Date and time cannot be far in the future.',
    }),
  reporterName: z
    .string()
    .trim()
    .min(2, 'Please enter your name or campus handle (at least 2 characters).')
    .max(80, 'Name must be 80 characters or fewer.')
    .default('Campus Reporter'),
  imageDataUrl: safeImageDataUrlSchema.optional().or(z.literal('')).transform((v) => v || undefined),
  hiddenNotes: z
    .string()
    .trim()
    .max(500, 'Hidden verification notes must be 500 characters or fewer.')
    .optional()
    .transform((v) => v || undefined),
});

export type CreateItemInput = z.infer<typeof createItemSchema>;

export const updateItemStatusSchema = z.object({
  status: z.enum(ITEM_STATUSES),
});

export const verifyAnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().trim().min(1).max(64),
        answer: z
          .string()
          .trim()
          .min(1, 'Please provide an answer for each verification question.')
          .max(400, 'Each answer must be 400 characters or fewer.'),
      })
    )
    .length(3, 'Exactly 3 answers are required for ownership verification.'),
});

export type VerifyAnswersInput = z.infer<typeof verifyAnswersSchema>;

export const extractedAttributesSchema = z.object({
  category: z.string().trim().min(1).max(60),
  colour: z.string().trim().min(1).max(60),
  brand: z.string().trim().min(1).max(60),
  uniqueMarks: z.array(z.string().trim().min(1).max(160)).max(8),
  summary: z.string().trim().min(5).max(320),
  hiddenDetails: z.array(z.string().trim().min(1).max(200)).max(6),
});

export const geminiMatchResultSchema = z.object({
  matches: z.array(
    z.object({
      candidateId: z.string().min(1),
      similarityScore: z.number().min(0).max(100),
      reason: z.string().trim().min(3).max(260),
    })
  ),
});

export const geminiVerificationQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        prompt: z.string().trim().min(8).max(240),
        expectedCriterion: z.string().trim().min(2).max(200),
      })
    )
    .length(3),
});

export const geminiVerificationJudgementSchema = z.object({
  verified: z.boolean(),
  confidence: z.number().min(0).max(100),
  reasoning: z.string().trim().min(5).max(400),
});

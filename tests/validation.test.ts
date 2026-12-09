import { describe, expect, it } from 'vitest';
import {
  createItemSchema,
  MAX_IMAGE_BYTES,
  safeImageDataUrlSchema,
  verifyAnswersSchema,
} from '@/lib/validation/schemas';

describe('Zod Input Validation & Upload Security', () => {
  it('accepts valid lost/found item submissions with safe PNG data URL', () => {
    const tinyPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const parsed = createItemSchema.safeParse({
      type: 'lost',
      description: 'Silver Casio watch with slightly bent clasp near the transit hub.',
      location: 'transit-hub',
      occurredAt: new Date(Date.now() - 3600_000).toISOString(),
      reporterName: 'Noah Brooks',
      imageDataUrl: `data:image/png;base64,${tinyPngBase64}`,
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects disallowed MIME types such as SVG or HTML scripts', () => {
    const svgUpload = 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+';
    const htmlUpload = 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==';

    expect(safeImageDataUrlSchema.safeParse(svgUpload).success).toBe(false);
    expect(safeImageDataUrlSchema.safeParse(htmlUpload).success).toBe(false);
  });

  it('rejects image uploads at or exceeding 1 MB limit', () => {
    // 1.1 MB worth of base64 'A' characters
    const oversizedBase64 = 'A'.repeat(Math.ceil((MAX_IMAGE_BYTES + 100_000) * (4 / 3)));
    const payload = `data:image/jpeg;base64,${oversizedBase64}`;

    expect(safeImageDataUrlSchema.safeParse(payload).success).toBe(false);
  });

  it('rejects unknown campus locations and overly short descriptions', () => {
    const parsed = createItemSchema.safeParse({
      type: 'found',
      description: 'short',
      location: 'off-campus-alley',
      occurredAt: new Date().toISOString(),
    });
    expect(parsed.success).toBe(false);
  });

  it('requires exactly 3 non-empty answers for verification submission', () => {
    const invalidTwoAnswers = verifyAnswersSchema.safeParse({
      answers: [
        { questionId: 'q-1', answer: 'Blue sticker' },
        { questionId: 'q-2', answer: 'Small dent' },
      ],
    });
    expect(invalidTwoAnswers.success).toBe(false);

    const validThree = verifyAnswersSchema.safeParse({
      answers: [
        { questionId: 'q-1', answer: 'Holographic rocket sticker' },
        { questionId: 'q-2', answer: 'Blue webcam slider' },
        { questionId: 'q-3', answer: 'Mountain lake wallpaper' },
      ],
    });
    expect(validThree.success).toBe(true);
  });
});

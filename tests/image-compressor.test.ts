import { describe, expect, it } from 'vitest';
import {
  compressImageOnCanvas,
  estimateDataUrlDecodedBytes,
  MAX_COMPRESSED_IMAGE_BYTES,
} from '@/lib/client/image-compressor';

function fakeBase64OfByteSize(bytes: number): string {
  const charLen = Math.ceil((bytes * 4) / 3);
  return 'A'.repeat(charLen);
}

describe('Client-side Image Resize & Compression (< 1 MB)', () => {
  it('compresses large PNG uploads by stepping down to JPEG under 1 MB', () => {
    const result = compressImageOnCanvas({
      sourceWidth: 3200,
      sourceHeight: 2400,
      sourceMimeType: 'image/png',
      createCanvas: (width, height) => ({
        width,
        height,
        drawScaled: () => {},
        toDataUrl: (mime, quality = 0.82) => {
          // Simulate oversized lossless PNG (1.8 MB) vs compressed JPEG
          if (mime === 'image/png') {
            return `data:image/png;base64,${fakeBase64OfByteSize(1_800_000)}`;
          }
          const estimatedBytes = Math.round(width * height * 0.65 * quality);
          return `data:${mime};base64,${fakeBase64OfByteSize(estimatedBytes)}`;
        },
      }),
    });

    expect(result.width).toBeLessThanOrEqual(800);
    expect(result.bytes).toBeLessThanOrEqual(MAX_COMPRESSED_IMAGE_BYTES);
    expect(result.bytes).toBeLessThan(1_000_000);
    expect(result.dataUrl.startsWith('data:image/jpeg;base64,')).toBe(true);
  });

  it('reduces dimensions and quality until decoded image fits under 1 MB', () => {
    const result = compressImageOnCanvas({
      sourceWidth: 4000,
      sourceHeight: 4000,
      sourceMimeType: 'image/jpeg',
      createCanvas: (width, height) => ({
        width,
        height,
        drawScaled: () => {},
        toDataUrl: (mime, quality = 0.82) => {
          // Force 800x800 high-quality outputs > 1 MB so step-down is exercised
          const estimatedBytes = Math.round(width * height * 2.5 * quality);
          return `data:${mime};base64,${fakeBase64OfByteSize(estimatedBytes)}`;
        },
      }),
    });

    expect(result.bytes).toBeLessThan(1_000_000);
    expect(result.width).toBeLessThanOrEqual(800);
    expect(estimateDataUrlDecodedBytes(result.dataUrl)).toBe(result.bytes);
  });
});

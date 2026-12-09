export const ALLOWED_CLIENT_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

/** Maximum raw selected file size before client-side resizing/compression (10 MB). */
export const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024;

/** Target maximum decoded image bytes after client-side compression (strictly under 1 MB). */
export const MAX_COMPRESSED_IMAGE_BYTES = 950 * 1024;

/** Target maximum serialized data URL length (keeps JSON payload well under 1.3 MB). */
export const MAX_COMPRESSED_DATA_URL_LENGTH = 1_300_000;

export const INITIAL_MAX_DIMENSION = 800;

export interface ResizableCanvas {
  width: number;
  height: number;
  drawScaled: (sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number) => void;
  toDataUrl: (mimeType: string, quality?: number) => string;
}

export function estimateDataUrlDecodedBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function isWithinCompressedImageBudget(dataUrl: string): boolean {
  const bytes = estimateDataUrlDecodedBytes(dataUrl);
  return (
    bytes > 0 &&
    bytes <= MAX_COMPRESSED_IMAGE_BYTES &&
    dataUrl.length <= MAX_COMPRESSED_DATA_URL_LENGTH
  );
}

/**
 * Iteratively scales dimensions and lowers lossy JPEG/WebP quality until the
 * resulting data URL is strictly under 1 MB.
 */
export function compressImageOnCanvas(params: {
  sourceWidth: number;
  sourceHeight: number;
  sourceMimeType: string;
  createCanvas: (width: number, height: number) => ResizableCanvas;
}): { dataUrl: string; width: number; height: number; bytes: number } {
  const dimensionSteps = [INITIAL_MAX_DIMENSION, 640, 480, 360];
  const qualitySteps = [0.82, 0.7, 0.56, 0.42, 0.3];

  const primaryMime =
    params.sourceMimeType === 'image/webp'
      ? 'image/webp'
      : params.sourceMimeType === 'image/png'
        ? 'image/png'
        : 'image/jpeg';

  for (const maxDim of dimensionSteps) {
    const scale = Math.min(1, maxDim / Math.max(1, params.sourceWidth, params.sourceHeight));
    const targetW = Math.max(1, Math.round(params.sourceWidth * scale));
    const targetH = Math.max(1, Math.round(params.sourceHeight * scale));
    const canvas = params.createCanvas(targetW, targetH);
    canvas.drawScaled(params.sourceWidth, params.sourceHeight, targetW, targetH);

    // If PNG is lossless and exceeds budget, fall back to JPEG so quality steps shrink it
    const candidateMimes =
      primaryMime === 'image/png' ? ['image/png', 'image/jpeg'] : [primaryMime, 'image/jpeg'];

    for (const mime of candidateMimes) {
      if (mime === 'image/png') {
        const candidate = canvas.toDataUrl('image/png');
        if (isWithinCompressedImageBudget(candidate)) {
          return {
            dataUrl: candidate,
            width: targetW,
            height: targetH,
            bytes: estimateDataUrlDecodedBytes(candidate),
          };
        }
        continue;
      }

      for (const quality of qualitySteps) {
        const candidate = canvas.toDataUrl(mime, quality);
        if (isWithinCompressedImageBudget(candidate)) {
          return {
            dataUrl: candidate,
            width: targetW,
            height: targetH,
            bytes: estimateDataUrlDecodedBytes(candidate),
          };
        }
      }
    }
  }

  throw new Error(
    'Unable to compress this image under 1 MB. Please choose a smaller photo.'
  );
}

export async function compressImageFile(
  file: File
): Promise<{ dataUrl: string; bytes: number }> {
  if (
    !ALLOWED_CLIENT_IMAGE_TYPES.includes(
      file.type as (typeof ALLOWED_CLIENT_IMAGE_TYPES)[number]
    )
  ) {
    throw new Error('Only JPEG, PNG, WebP, or GIF images are allowed.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Selected file is too large (max 10 MB before compression).');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result ?? '');

      // Keep small GIFs intact if already under the 1 MB budget
      if (file.type === 'image/gif' && isWithinCompressedImageBudget(rawDataUrl)) {
        resolve({
          dataUrl: rawDataUrl,
          bytes: estimateDataUrlDecodedBytes(rawDataUrl),
        });
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
      img.onload = () => {
        try {
          const result = compressImageOnCanvas({
            sourceWidth: img.width,
            sourceHeight: img.height,
            sourceMimeType: file.type,
            createCanvas: (width, height) => {
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              return {
                width,
                height,
                drawScaled: (_sw, _sh, tw, th) => {
                  ctx?.drawImage(img, 0, 0, tw, th);
                },
                toDataUrl: (mime, quality) => canvas.toDataURL(mime, quality),
              };
            },
          });
          resolve({ dataUrl: result.dataUrl, bytes: result.bytes });
        } catch (err) {
          reject(err);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

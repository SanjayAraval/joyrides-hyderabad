export const MAX_CAR_PHOTOS = 6;
export const MAX_CAR_RAW_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression limit
export const MAX_CAR_COMPRESSED_BYTES = 5 * 1024 * 1024; // 5 MB bucket limit
export const FULL_MAX_WIDTH = 1600;
export const THUMB_MAX_WIDTH = 600;
export const WEBP_QUALITY = 0.8;

const ACCEPTED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const ACCEPTED_EXT_REGEX = /\.(jpe?g|png|webp|heic|heif)$/i;

export interface CompressedCarImages {
  fullBlob: Blob;
  thumbBlob: Blob;
  fullWidth: number;
  fullHeight: number;
  thumbWidth: number;
  thumbHeight: number;
  originalBytes: number;
  fullBytes: number;
  thumbBytes: number;
}

/**
 * Derives the 600px thumbnail URL from an uploaded `-full.webp` URL.
 * Existing static `/images/*.webp` or legacy URLs are returned unchanged.
 */
export function getCarThumbnailUrl(fullUrl: string): string {
  if (!fullUrl) return fullUrl;
  return fullUrl.replace(/-full\.webp(\?.*)?$/i, '-thumb.webp$1');
}

export function deriveCarThumbStoragePath(fullPath: string): string | null {
  if (!/-full\.webp$/i.test(fullPath)) return null;
  return fullPath.replace(/-full\.webp$/i, '-thumb.webp');
}

export function validateRawCarPhotoFile(file: File): string | null {
  const mimeOk = file.type ? ACCEPTED_MIME_TYPES.has(file.type.toLowerCase()) : false;
  const extOk = ACCEPTED_EXT_REGEX.test(file.name);

  if (!mimeOk && !extOk) {
    return `"${file.name}" is not a supported image. Upload JPEG, PNG, WebP, or HEIC (if supported by your browser).`;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > MAX_CAR_RAW_BYTES) {
    return `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB (max 15 MB before compression).`;
  }
  return null;
}

interface DecodedSource {
  drawable: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function decodeImageWithOrientation(file: File): Promise<DecodedSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          drawable: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          release: () => bitmap.close(),
        };
      }
      bitmap.close();
    } catch {
      // Fall through to HTMLImageElement fallback (handles browsers lacking createImageBitmap options or unsupported decode)
    }
  }

  return await new Promise<DecodedSource>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error(`"${file.name}" has zero image dimensions.`));
        return;
      }
      resolve({
        drawable: img,
        width,
        height,
        release: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const isHeic = /\.heic$|\.heif$/i.test(file.name) || /heic|heif/i.test(file.type);
      reject(
        new Error(
          isHeic
            ? `This browser cannot decode HEIC photo "${file.name}". Please upload from iPhone Safari or switch Camera Format to Most Compatible (JPEG).`
            : `Could not decode "${file.name}". Please try a clear JPEG, PNG, or WebP photo.`
        )
      );
    };
    img.src = objectUrl;
  });
}

async function renderWebpVariant(
  drawable: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxWidth: number
): Promise<{ blob: Blob; width: number; height: number }> {
  const scale = Math.min(1, maxWidth / srcWidth);
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas 2D context is unavailable for compression.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(drawable, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), 'image/webp', WEBP_QUALITY);
  });

  // Free canvas backing store immediately on mobile devices
  canvas.width = 0;
  canvas.height = 0;

  if (!blob) {
    throw new Error('WebP conversion is not supported by this browser.');
  }
  if (blob.type !== 'image/webp') {
    throw new Error('Browser could not encode image as WebP.');
  }

  return { blob, width, height };
}

/**
 * Auto-rotates, resizes (max 1600px full + 600px thumbnail), and converts a phone photo
 * to WebP (quality 80) entirely in the browser before upload. Originals are never uploaded.
 */
export async function compressCarPhoto(file: File): Promise<CompressedCarImages> {
  const validationError = validateRawCarPhotoFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const decoded = await decodeImageWithOrientation(file);
  try {
    const full = await renderWebpVariant(
      decoded.drawable,
      decoded.width,
      decoded.height,
      FULL_MAX_WIDTH
    );
    const thumb = await renderWebpVariant(
      decoded.drawable,
      decoded.width,
      decoded.height,
      THUMB_MAX_WIDTH
    );

    if (full.blob.size > MAX_CAR_COMPRESSED_BYTES || thumb.blob.size > MAX_CAR_COMPRESSED_BYTES) {
      throw new Error(
        `Compressed photo "${file.name}" still exceeded 5 MB. Please crop or try a different photo.`
      );
    }

    return {
      fullBlob: full.blob,
      thumbBlob: thumb.blob,
      fullWidth: full.width,
      fullHeight: full.height,
      thumbWidth: thumb.width,
      thumbHeight: thumb.height,
      originalBytes: file.size,
      fullBytes: full.blob.size,
      thumbBytes: thumb.blob.size,
    };
  } finally {
    decoded.release();
  }
}

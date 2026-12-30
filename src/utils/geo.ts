/**
 * Returns great-circle distance in meters between two lat/lng coordinates using the Haversine formula.
 */
export function getDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const earthRadiusMeters = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusMeters * c);
}

export interface DuplicateCandidate {
  category: string;
  status: string;
  lat: number;
  lng: number;
}

/**
 * Finds the closest non-resolved issue matching the same category within maxDistanceMeters (default 50 m).
 */
export function findClosestDuplicateIssue<T extends DuplicateCandidate>(
  issues: T[],
  category: string,
  lat: number,
  lng: number,
  maxDistanceMeters = 50,
): { issue: T; distanceMeters: number } | null {
  let closest: { issue: T; distanceMeters: number } | null = null;

  for (const issue of issues) {
    if (issue.category !== category) continue;
    if (issue.status === 'Resolved') continue;

    const distance = getDistanceMeters(lat, lng, issue.lat, issue.lng);
    if (distance <= maxDistanceMeters && (!closest || distance < closest.distanceMeters)) {
      closest = { issue, distanceMeters: distance };
    }
  }

  return closest;
}

export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function formatReadableDate(date: Date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatReadableTimestamp(date: Date = new Date()): string {
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const MAX_FIRESTORE_PHOTO_BYTES = 600_000;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for compression.'));
    img.src = src;
  });
}

function renderCompressed(
  img: HTMLImageElement,
  maxWidth: number,
  quality: number,
): string {
  // Never upscale small images; preserve aspect ratio and clamp to >= 1 px.
  const scale = Math.min(1, maxWidth / Math.max(1, img.width));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses any image data URL iteratively so it stays well under Firestore's 1 MB document limit
 * (targeting <= 600 KB base64 payload).
 */
export async function compressDataUrlForFirestore(
  dataUrl: string,
  targetMaxBytes = MAX_FIRESTORE_PHOTO_BYTES,
): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) {
    return dataUrl;
  }
  if (dataUrl.length <= targetMaxBytes && dataUrl.startsWith('data:image/jpeg;base64,')) {
    return dataUrl;
  }

  const img = await loadImage(dataUrl);
  const attempts: Array<[number, number]> = [
    [960, 0.72],
    [840, 0.65],
    [720, 0.58],
    [600, 0.52],
    [480, 0.45],
    [380, 0.4],
  ];

  let result = dataUrl;
  for (const [maxWidth, quality] of attempts) {
    result = renderCompressed(img, maxWidth, quality);
    if (result.length <= targetMaxBytes) {
      return result;
    }
  }
  return result;
}

/**
 * Compresses an uploaded image file to a JPEG data URL well under Firestore's 1 MB document limit.
 */
export function compressImageToDataUrl(
  file: File,
  maxWidth = 960,
  quality = 0.72,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      try {
        const img = await loadImage(dataUrl);
        const firstPass = renderCompressed(img, maxWidth, quality);
        if (firstPass.length <= MAX_FIRESTORE_PHOTO_BYTES) {
          resolve(firstPass);
          return;
        }
        resolve(await compressDataUrlForFirestore(firstPass));
      } catch {
        reject(
          new Error('Unsupported or unreadable image format. Please choose a JPG, PNG, or WebP photo.'),
        );
      }
    };
    reader.readAsDataURL(file);
  });
}

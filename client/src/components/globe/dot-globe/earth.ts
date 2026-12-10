import type { EarthMapSources } from './scene';

/**
 * The realistic style's maps — a satellite-imagery Earth, baked to plain
 * equirectangular lat/long (row 0 = 90°N, column 0 = 180°W), so they wrap
 * any `SphereGeometry` (u + 0.25 = longitude / 360° + 0.5).
 *
 * - `earth-day.webp` 3072×1536, sRGB — satellite day colour.
 * - `earth-normal.webp` 2048×1024 — tangent-space relief, x = east, y = north.
 * - `earth-lights.webp` 4096×2048 — night-time city lights, grey,
 *   softened and upsampled so close-ups show glows, not bilinear squares.
 * - `clouds.webp` 1024×1024 — a tileable cloud sheet (grey = coverage),
 *   repeated 5×5 over the sphere.
 *
 * Fetched only when the realistic style is first shown (≈350 KB together),
 * then kept for the session. Each map is read as a data URL so the
 * "Live embed" export can inline it.
 */

export const EARTH_FILES = {
  day: 'earth-day.webp',
  normal: 'earth-normal.webp',
  lights: 'earth-lights.webp',
  clouds: 'clouds.webp',
} as const;

/** Where the maps are served from (ReliefSwarm: `client/public/globe/`, self-hosted, never hot-linked). */
export const EARTH_BASE = '/globe/';

export type EarthMaps = { [K in keyof EarthMapSources]: HTMLImageElement };

async function loadOne(url: string): Promise<HTMLImageElement> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Couldn't load ${url} (${res.status}).`);
  const blob = await res.blob();
  const src = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error(`Couldn't read ${url}.`));
    r.readAsDataURL(blob);
  });
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** The four maps, decoded (`img.src` is a data URL). */
export async function loadEarthMaps(base: string = EARTH_BASE): Promise<EarthMaps> {
  const [day, normal, lights, clouds] = await Promise.all(
    [EARTH_FILES.day, EARTH_FILES.normal, EARTH_FILES.lights, EARTH_FILES.clouds].map((f) =>
      loadOne(base + f),
    ),
  );
  return { day, normal, lights, clouds };
}

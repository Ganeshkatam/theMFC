import type { Branch } from "@/lib/types";

export function getBranchCoords(
  branch: Pick<Branch, "latitude" | "longitude"> | undefined
): [number, number] | null {
  if (
    branch &&
    typeof branch.latitude === "number" &&
    Number.isFinite(branch.latitude) &&
    typeof branch.longitude === "number" &&
    Number.isFinite(branch.longitude)
  ) {
    return [branch.latitude, branch.longitude];
  }
  return null;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  a: [number, number],
  b: [number, number]
): number {
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * sinLng * sinLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistanceKm(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function findNearestBranch(
  lat: number,
  lng: number,
  branches: Branch[]
): { branch: Branch; distanceKm: number } | null {
  let best: { branch: Branch; distanceKm: number } | null = null;
  for (const branch of branches) {
    const coords = getBranchCoords(branch);
    if (!coords) continue;
    const distanceKm = haversineDistanceKm([lat, lng], coords);
    if (!best || distanceKm < best.distanceKm) {
      best = { branch, distanceKm };
    }
  }
  return best;
}

/**
 * Formats structured or reverse-geocoded address parts into a clean single line:
 * - splits comma-separated chunks so nested Nominatim strings don't repeat
 * - removes redundant trailing/standalone "India"
 * - deduplicates repeated segments (case-insensitive)
 * - appends PIN code once (only if not already present)
 */
export function formatCleanAddress(
  parts: readonly (string | null | undefined)[],
  pin?: string | null
): string {
  const cleanPin = String(pin || "").trim();
  const seen = new Set<string>();
  const tokens: string[] = [];

  for (const part of parts) {
    const raw = String(part || "").trim();
    if (!raw) continue;
    for (const seg of raw.split(",")) {
      const cleaned = seg.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (key === "india") continue;
      if (seen.has(key)) continue;
      seen.add(key);
      tokens.push(cleaned);
    }
  }

  if (cleanPin && !seen.has(cleanPin.toLowerCase())) {
    tokens.push(cleanPin);
  }

  return tokens.join(", ");
}

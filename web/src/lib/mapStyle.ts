/**
 * Zero-cost 2D street basemap using OpenStreetMap standard tiles.
 * Shows full local street & landmark detail (e.g., colony names, hospitals) up
 * to zoom 19 with no API key required, and matches Nominatim geocoding 1-to-1.
 * Paired with a subtle warm CSS filter in globals.css to match MFC's palette.
 *
 * (CARTO `basemaps.cartocdn.com` now returns "API KEY REQUIRED" placeholders.)
 */
export const MFC_2D_MAP_TILES = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxNativeZoom: 19,
  maxZoom: 20,
} as const;

export function createStreetBasemapLayer(L: typeof import("leaflet")) {
  return L.tileLayer(MFC_2D_MAP_TILES.url, {
    attribution: MFC_2D_MAP_TILES.attribution,
    maxNativeZoom: MFC_2D_MAP_TILES.maxNativeZoom,
    maxZoom: MFC_2D_MAP_TILES.maxZoom,
  });
}

export function buildTeardropPinHtml({
  color = "#EA580C",
  innerHtml = '<span style="width:9px;height:9px;border-radius:9999px;background:#FFFFFF;display:block;"></span>',
  size = 34,
}: {
  color?: string;
  innerHtml?: string;
  size?: number;
}): string {
  return `<div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;transform:rotate(-45deg);border-radius:50% 50% 50% 0;background:${color};border:3px solid #FFFFFF;box-shadow:0 6px 16px rgba(36,19,9,0.28);"><div style="transform:rotate(45deg);display:flex;align-items:center;justify-content:center;">${innerHtml}</div></div>`;
}

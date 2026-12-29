/**
 * Crisp, zero-cost 2D street basemap matched to MFC's warm storefront aesthetic.
 * CARTO Voyager Retina (`{r}`) provides clean roads, parks, and legible labels
 * without the visual noise of default OSM tiles.
 */
export const MFC_2D_MAP_TILES = {
  url: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
  maxZoom: 20,
  subdomains: "abcd",
} as const;

export function createStreetBasemapLayer(L: typeof import("leaflet")) {
  return L.tileLayer(MFC_2D_MAP_TILES.url, {
    attribution: MFC_2D_MAP_TILES.attribution,
    maxZoom: MFC_2D_MAP_TILES.maxZoom,
    subdomains: MFC_2D_MAP_TILES.subdomains,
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

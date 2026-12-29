/**
 * Dynamic singleton loader for the Mappls (MapmyIndia) Web Maps JavaScript SDK v3.
 *
 * When `NEXT_PUBLIC_MAPPLS_API_KEY` is configured, maps automatically render
 * Mappls crisp 2D vector street maps of India. When unset (or if script loading
 * fails), callers cleanly fall back to OpenStreetMap + Leaflet so maps never break.
 */

export interface MapplsLatLng {
  lat: number;
  lng: number;
}

export interface MapplsEvent {
  lngLat?: MapplsLatLng | [number, number];
}

export interface MapplsInstance {
  on: (event: string, cb: (e: MapplsEvent) => void) => void;
  addListener?: (event: string, cb: (e: MapplsEvent) => void) => void;
  setCenter: (pos: MapplsLatLng | [number, number]) => void;
  setZoom: (zoom: number) => void;
  getZoom: () => number;
  panTo?: (pos: MapplsLatLng | [number, number]) => void;
  fitBounds?: (bounds: unknown, opts?: Record<string, unknown>) => void;
  remove?: () => void;
  resize?: () => void;
}

export interface MapplsMarkerInstance {
  on?: (event: string, cb: (e?: MapplsEvent) => void) => void;
  addListener?: (event: string, cb: (e?: MapplsEvent) => void) => void;
  setPosition?: (pos: MapplsLatLng) => void;
  getPosition?: () => MapplsLatLng | [number, number] | undefined;
  setPopupHtml?: (html: string) => void;
  remove?: () => void;
}

export interface MapplsOverlayInstance {
  remove?: () => void;
  setPath?: (p: MapplsLatLng[]) => void;
  setCenter?: (c: MapplsLatLng) => void;
  setRadius?: (r: number) => void;
}

export interface MapplsGlobal {
  Map: new (container: string | HTMLElement, opts: Record<string, unknown>) => MapplsInstance;
  Marker: new (opts: Record<string, unknown>) => MapplsMarkerInstance;
  polyline?: new (opts: Record<string, unknown>) => MapplsOverlayInstance;
  Polyline?: new (opts: Record<string, unknown>) => MapplsOverlayInstance;
  Circle?: new (opts: Record<string, unknown>) => MapplsOverlayInstance;
  fitBounds?: (opts: Record<string, unknown>) => void;
  remove?: (opts: { map: MapplsInstance; layer: unknown }) => void;
}

/**
 * Safely extract `{ lat, lng }` from Mappls event payloads or marker positions,
 * handling both `{ lat, lng }` objects and `[lat, lng]` / `[lng, lat]` forms.
 */
export function extractMapplsLatLng(raw: unknown): MapplsLatLng | null {
  if (!raw) return null;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    const lat = Number(obj.lat);
    const lng = Number(obj.lng ?? obj.lon);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng };
    }
  }
  if (Array.isArray(raw) && raw.length >= 2) {
    const a = Number(raw[0]);
    const b = Number(raw[1]);
    if (Number.isFinite(a) && Number.isFinite(b) && a >= -90 && a <= 90 && b >= -180 && b <= 180) {
      return { lat: a, lng: b };
    }
  }
  return null;
}

export function bindMapplsEvent(
  target: { on?: (event: string, cb: (e?: MapplsEvent) => void) => void; addListener?: (event: string, cb: (e?: MapplsEvent) => void) => void },
  event: string,
  cb: (e?: MapplsEvent) => void
): void {
  if (typeof target.addListener === "function") {
    target.addListener(event, cb);
  } else if (typeof target.on === "function") {
    target.on(event, cb);
  }
}

export function removeMapplsOverlay(
  mappls: MapplsGlobal | null,
  map: MapplsInstance | null,
  overlay: MapplsOverlayInstance | MapplsMarkerInstance | null
): void {
  if (!overlay) return;
  try {
    if (typeof overlay.remove === "function") {
      overlay.remove();
      return;
    }
    if (mappls && map && typeof mappls.remove === "function") {
      mappls.remove({ map, layer: overlay });
    }
  } catch {
    // Overlay may already be detached on unmount
  }
}

declare global {
  interface Window {
    mappls?: MapplsGlobal;
  }
}

let loadPromise: Promise<MapplsGlobal | null> | null = null;

export function getMapplsApiKey(): string {
  return String(process.env.NEXT_PUBLIC_MAPPLS_API_KEY || "").trim();
}

export function isMapplsConfigured(): boolean {
  return Boolean(getMapplsApiKey());
}

export function loadMapplsSdk(): Promise<MapplsGlobal | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const key = getMapplsApiKey();
  if (!key) return Promise.resolve(null);
  if (window.mappls?.Map) return Promise.resolve(window.mappls);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      "script[data-mfc-mappls-sdk]"
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(window.mappls?.Map ? window.mappls : null), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(null), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = `https://apis.mappls.com/advancedmaps/api/${encodeURIComponent(key)}/map_sdk?v=3.0&layer=vector`;
    script.async = true;
    script.defer = true;
    script.setAttribute("data-mfc-mappls-sdk", "1");

    const timer = window.setTimeout(() => resolve(null), 10_000);
    script.onload = () => {
      window.clearTimeout(timer);
      resolve(window.mappls?.Map ? window.mappls : null);
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      loadPromise = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}

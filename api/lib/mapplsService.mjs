/**
 * Server-side Mappls (MapmyIndia) Geocoding & Autosuggest service.
 *
 * Security & resilience:
 *   - Credentials (`MAPPLS_CLIENT_ID`, `MAPPLS_CLIENT_SECRET`, `MAPPLS_REST_API_KEY`)
 *     never leave the API process.
 *   - OAuth access tokens from `outpost.mappls.com` are cached in-memory and
 *     refreshed 60s before expiry.
 *   - When Mappls credentials are not configured (or a Mappls upstream call fails),
 *     requests transparently fall back to OpenStreetMap Nominatim so search and
 *     reverse geocoding never break.
 */

const TOKEN_URL = "https://outpost.mappls.com/api/security/oauth/token";
const AUTOSUGGEST_URL = "https://atlas.mappls.com/api/places/search/json";
const REV_GEOCODE_BASE_URL = "https://apis.mappls.com/advancedmaps/v1";
const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";
const NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";
const DEFAULT_TIMEOUT_MS = 6000;

export function getMapplsConfig(env = process.env) {
  const clientId = String(env.MAPPLS_CLIENT_ID || "").trim();
  const clientSecret = String(env.MAPPLS_CLIENT_SECRET || "").trim();
  const restApiKey = String(env.MAPPLS_REST_API_KEY || "").trim();
  const hasOAuth = Boolean(clientId && clientSecret);
  const hasRestKey = Boolean(restApiKey);
  return {
    clientId,
    clientSecret,
    restApiKey,
    hasOAuth,
    hasRestKey,
    configured: hasOAuth || hasRestKey,
  };
}

function normalizeLatLng(rawLat, rawLng) {
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

export function cleanFormattedAddress(rawParts = [], pin = "") {
  const cleanPin = String(pin || "").trim();
  const seen = new Set();
  const out = [];
  for (const part of rawParts) {
    const str = String(part || "")
      .replace(/\(\s*india\s*\)/gi, "")
      .replace(/\.?\s*pin\s*[-:]?\s*\d{6}\b/gi, "")
      .trim();
    if (!str) continue;
    for (const seg of str.split(",")) {
      const token = seg.trim().replace(/\.$/, "");
      if (!token) continue;
      const lower = token.toLowerCase();
      if (lower === "india") continue;
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(token);
    }
  }
  if (cleanPin && !seen.has(cleanPin.toLowerCase())) {
    out.push(cleanPin);
  }
  return out.join(", ");
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function createMapplsService({
  env = process.env,
  fetchImpl = fetch,
  now = () => Date.now(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  let cachedToken = null; // { value: string, expiresAtMs: number }

  async function getOAuthToken() {
    const cfg = getMapplsConfig(env);
    if (!cfg.hasOAuth) return null;
    if (cachedToken && cachedToken.expiresAtMs - 60_000 > now()) {
      return cachedToken.value;
    }

    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
    });
    const res = await fetchWithTimeout(
      TOKEN_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      },
      timeoutMs,
      fetchImpl
    );
    if (!res.ok) return null;
    const data = await res.json();
    const token = typeof data?.access_token === "string" ? data.access_token.trim() : "";
    const expiresInSec = Number(data?.expires_in) || 3600;
    if (!token) return null;
    cachedToken = {
      value: token,
      expiresAtMs: now() + Math.max(60, expiresInSec) * 1000,
    };
    return token;
  }

  async function searchMappls(query, biasCoords) {
    const token = await getOAuthToken();
    if (!token) return null;
    const qs = new URLSearchParams({
      query,
      region: "IND",
    });
    if (biasCoords) {
      qs.set("location", `${biasCoords.lat},${biasCoords.lng}`);
    }
    const res = await fetchWithTimeout(
      `${AUTOSUGGEST_URL}?${qs.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      },
      timeoutMs,
      fetchImpl
    );
    if (!res.ok) return null;
    const data = await res.json();
    const suggested = Array.isArray(data?.suggestedLocations)
      ? data.suggestedLocations
      : [];
    const mapped = [];
    for (const loc of suggested) {
      const coords = normalizeLatLng(loc?.latitude, loc?.longitude);
      const eLoc = typeof loc?.eLoc === "string" ? loc.eLoc.trim() : "";
      if (!coords && !eLoc) continue;
      const displayName = cleanFormattedAddress(
        [loc.placeName, loc.placeAddress],
        loc.pincode
      );
      if (!displayName) continue;
      mapped.push({
        id: eLoc || `${coords.lat},${coords.lng}`,
        displayName,
        lat: coords ? coords.lat : null,
        lng: coords ? coords.lng : null,
        ...(eLoc ? { eLoc } : {}),
      });
      if (mapped.length >= 6) break;
    }
    return { provider: "mappls", results: mapped };
  }

  async function searchOsm(query) {
    const qs = new URLSearchParams({
      format: "jsonv2",
      limit: "5",
      countrycodes: "in",
      q: `${query}, Visakhapatnam, Andhra Pradesh`,
    });
    const res = await fetchWithTimeout(
      `${NOMINATIM_SEARCH_URL}?${qs.toString()}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "MFCStorefront/1.0 (+https://mfc.grkone.in)",
        },
      },
      timeoutMs,
      fetchImpl
    );
    if (!res.ok) return { provider: "osm", results: [] };
    const data = await res.json();
    const list = Array.isArray(data) ? data : [];
    const mapped = [];
    for (const item of list) {
      const coords = normalizeLatLng(item?.lat, item?.lon);
      if (!coords) continue;
      const displayName = cleanFormattedAddress([item.display_name]);
      if (!displayName) continue;
      mapped.push({
        id: String(item.place_id || `${coords.lat},${coords.lng}`),
        displayName,
        lat: coords.lat,
        lng: coords.lng,
      });
    }
    return { provider: "osm", results: mapped };
  }

  async function reverseMappls(lat, lng) {
    const cfg = getMapplsConfig(env);
    if (!cfg.restApiKey) return null;

    const qs = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      region: "IND",
    });
    const res = await fetchWithTimeout(
      `${REV_GEOCODE_BASE_URL}/${encodeURIComponent(cfg.restApiKey)}/rev_geocode?${qs.toString()}`,
      { headers: { Accept: "application/json" } },
      timeoutMs,
      fetchImpl
    );
    if (!res.ok) return null;
    const data = await res.json();
    const first = Array.isArray(data?.results) ? data.results[0] : null;
    if (!first) return null;

    const pin = String(first.pincode || "").trim();
    const displayName = cleanFormattedAddress(
      [
        first.formatted_address ||
          [
            first.houseNumber,
            first.street,
            first.subSubLocality,
            first.subLocality,
            first.locality,
            first.city,
            first.state,
          ]
            .filter(Boolean)
            .join(", "),
      ],
      pin
    );
    if (!displayName) return null;
    return {
      provider: "mappls",
      displayName,
      pin,
      locality: String(first.locality || first.subLocality || "").trim(),
      city: String(first.city || first.district || "").trim(),
      state: String(first.state || "").trim(),
    };
  }

  async function reverseOsm(lat, lng) {
    const qs = new URLSearchParams({
      format: "jsonv2",
      lat: String(lat),
      lon: String(lng),
    });
    const res = await fetchWithTimeout(
      `${NOMINATIM_REVERSE_URL}?${qs.toString()}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "MFCStorefront/1.0 (+https://mfc.grkone.in)",
        },
      },
      timeoutMs,
      fetchImpl
    );
    if (!res.ok) {
      return {
        provider: "osm",
        displayName: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        pin: "",
        locality: "",
        city: "",
        state: "",
      };
    }
    const data = await res.json();
    const addr = data?.address || {};
    const pin = String(addr.postcode || "").trim();
    const displayName =
      cleanFormattedAddress([data?.display_name], pin) ||
      `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    return {
      provider: "osm",
      displayName,
      pin,
      locality: String(addr.suburb || addr.neighbourhood || addr.village || "").trim(),
      city: String(addr.city || addr.town || addr.county || "").trim(),
      state: String(addr.state || "").trim(),
    };
  }

  async function searchPlaces({ query, lat = null, lng = null }) {
    const q = String(query || "").trim().slice(0, 120);
    if (q.length < 2) return { provider: "none", results: [] };
    const bias = normalizeLatLng(lat, lng);
    const cfg = getMapplsConfig(env);
    if (cfg.hasOAuth) {
      try {
        const res = await searchMappls(q, bias);
        if (res && res.results.length > 0) return res;
      } catch {
        // Fallback cleanly to OSM
      }
    }
    try {
      return await searchOsm(q);
    } catch {
      return { provider: "osm", results: [] };
    }
  }

  async function reverseGeocode({ lat, lng }) {
    const coords = normalizeLatLng(lat, lng);
    if (!coords) return null;
    const cfg = getMapplsConfig(env);
    if (cfg.configured) {
      try {
        const res = await reverseMappls(coords.lat, coords.lng);
        if (res) return res;
      } catch {
        // Fallback cleanly to OSM
      }
    }
    try {
      return await reverseOsm(coords.lat, coords.lng);
    } catch {
      return {
        provider: "osm",
        displayName: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
        pin: "",
        locality: "",
        city: "",
        state: "",
      };
    }
  }

  return {
    getConfig: () => ({ configured: getMapplsConfig(env).configured }),
    searchPlaces,
    reverseGeocode,
  };
}

export const mapplsService = createMapplsService();

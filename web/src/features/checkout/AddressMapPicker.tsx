"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { LocateFixed, MapPin, Radio, Search } from "lucide-react";
import { getPublicApiBase } from "@/lib/env";
import {
  formatDistanceKm,
  getBranchCoords,
  haversineDistanceKm,
} from "@/lib/location";
import {
  bindMapplsEvent,
  extractMapplsLatLng,
  loadMapplsSdk,
  removeMapplsOverlay,
  type MapplsGlobal,
  type MapplsInstance,
  type MapplsMarkerInstance,
  type MapplsOverlayInstance,
} from "@/lib/mapplsLoader";
import {
  buildTeardropPinHtml,
  createStreetBasemapLayer,
} from "@/lib/mapStyle";
import type { Branch } from "@/lib/types";
import "leaflet/dist/leaflet.css";

interface SearchResult {
  id: string;
  displayName: string;
  lat: number | null;
  lng: number | null;
  eLoc?: string;
}

export function AddressMapPicker({
  branchId,
  branches,
  initialCoords = null,
  onSelectAddress,
}: {
  branchId: string;
  branches: Branch[];
  initialCoords?: [number, number] | null;
  onSelectAddress: (address: string, lat: number, lng: number) => void;
}) {
  const reactId = useId();
  const mapContainerId = `mfc-addr-map-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const selectedBranch = branches.find((b) => b.id === branchId) ?? branches[0];
  const branchCenter = getBranchCoords(selectedBranch);
  const branchCenterLat = branchCenter?.[0] ?? null;
  const branchCenterLng = branchCenter?.[1] ?? null;

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const accuracyCircleRef = useRef<import("leaflet").Circle | null>(null);

  const mapplsRef = useRef<MapplsGlobal | null>(null);
  const mapplsMapRef = useRef<MapplsInstance | null>(null);
  const mapplsMarkerRef = useRef<MapplsMarkerInstance | null>(null);
  const mapplsCircleRef = useRef<MapplsOverlayInstance | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const lastGeocodedRef = useRef<[number, number] | null>(null);
  const hasCenteredTrackingRef = useRef(false);
  const prevBranchIdRef = useRef<string>(branchId);
  const onSelectRef = useRef(onSelectAddress);

  useEffect(() => {
    onSelectRef.current = onSelectAddress;
  }, [onSelectAddress]);

  const [searchText, setSearchText] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [isTracking, setIsTracking] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [coords, setCoords] = useState<[number, number] | null>(
    initialCoords ?? branchCenter
  );

  const moveMarker = (lat: number, lng: number) => {
    if (mapplsMarkerRef.current?.setPosition) {
      mapplsMarkerRef.current.setPosition({ lat, lng });
      return;
    }
    markerRef.current?.setLatLng([lat, lng]);
  };

  const setMapView = (lat: number, lng: number, zoom?: number) => {
    if (mapplsMapRef.current) {
      mapplsMapRef.current.setCenter({ lat, lng });
      if (typeof zoom === "number") {
        mapplsMapRef.current.setZoom(zoom);
      }
      return;
    }
    if (mapRef.current) {
      mapRef.current.setView([lat, lng], zoom ?? mapRef.current.getZoom());
    }
  };

  const panMapTo = (lat: number, lng: number) => {
    if (mapplsMapRef.current) {
      if (typeof mapplsMapRef.current.panTo === "function") {
        mapplsMapRef.current.panTo({ lat, lng });
      } else {
        mapplsMapRef.current.setCenter({ lat, lng });
      }
      return;
    }
    mapRef.current?.panTo([lat, lng], { animate: true });
  };

  const getMapZoom = () => {
    if (mapplsMapRef.current) return Number(mapplsMapRef.current.getZoom()) || 14;
    if (mapRef.current) return mapRef.current.getZoom();
    return 14;
  };

  const stopLiveTracking = () => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
    setLocating(false);
    hasCenteredTrackingRef.current = false;
    if (accuracyCircleRef.current && mapRef.current) {
      accuracyCircleRef.current.remove();
      accuracyCircleRef.current = null;
    }
    if (mapplsCircleRef.current) {
      removeMapplsOverlay(mapplsRef.current, mapplsMapRef.current, mapplsCircleRef.current);
      mapplsCircleRef.current = null;
    }
  };

  const reverseGeocode = async (lat: number, lng: number) => {
    // Prefer server-side Mappls reverse geocoding (keys stay on API), fall back to Nominatim if unreachable
    try {
      const apiRes = await fetch(
        `${getPublicApiBase()}/maps/reverse-geocode?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`,
        { headers: { Accept: "application/json" } }
      );
      if (apiRes.ok) {
        const data = (await apiRes.json()) as { displayName?: string };
        lastGeocodedRef.current = [lat, lng];
        if (data.displayName) {
          onSelectRef.current(data.displayName, lat, lng);
          return;
        }
      }
    } catch {
      // Fall through to Nominatim
    }

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { display_name?: string };
      lastGeocodedRef.current = [lat, lng];
      if (data.display_name) {
        onSelectRef.current(data.display_name, lat, lng);
      } else {
        onSelectRef.current(`${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng);
      }
    } catch {
      lastGeocodedRef.current = [lat, lng];
      onSelectRef.current(`${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng);
    }
  };

  const updateAccuracyCircle = async (
    lat: number,
    lng: number,
    accuracy: number
  ) => {
    const radius = Math.max(accuracy, 10);
    if (mapplsMapRef.current && mapplsRef.current?.Circle) {
      if (mapplsCircleRef.current?.setCenter && mapplsCircleRef.current?.setRadius) {
        mapplsCircleRef.current.setCenter({ lat, lng });
        mapplsCircleRef.current.setRadius(radius);
      } else {
        removeMapplsOverlay(mapplsRef.current, mapplsMapRef.current, mapplsCircleRef.current);
        mapplsCircleRef.current = new mapplsRef.current.Circle({
          map: mapplsMapRef.current,
          center: { lat, lng },
          radius,
          strokeColor: "#C84E10",
          strokeWeight: 1.5,
          fillColor: "#D95B16",
          fillOpacity: 0.14,
        });
      }
      return;
    }

    if (!mapRef.current) return;
    const L = await import("leaflet");
    if (!mapRef.current) return;
    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.setLatLng([lat, lng]);
      accuracyCircleRef.current.setRadius(radius);
    } else {
      accuracyCircleRef.current = L.circle([lat, lng], {
        radius,
        color: "#C84E10",
        weight: 1.5,
        fillColor: "#D95B16",
        fillOpacity: 0.14,
      }).addTo(mapRef.current);
    }
  };

  useEffect(() => {
    let mounted = true;
    const initial: [number, number] = initialCoords ?? branchCenter ?? [17.9265, 83.4285];
    const initialZoom = initialCoords ? 16 : 14;

    const init = async () => {
      const mappls = await loadMapplsSdk();
      if (!mounted || !mapContainerRef.current) return;

      if (mappls) {
        try {
          const map = new mappls.Map(mapContainerId, {
            center: { lat: initial[0], lng: initial[1] },
            zoom: initialZoom,
            zoomControl: true,
            location: false,
            clickableIcons: false,
          });
          mapplsRef.current = mappls;
          mapplsMapRef.current = map;

          const setupOverlays = () => {
            if (!mounted || !mapplsMapRef.current) return;
            const marker = new mappls.Marker({
              map,
              position: { lat: initial[0], lng: initial[1] },
              html: buildTeardropPinHtml({ color: "#EA580C", size: 36 }),
              draggable: true,
              fitbounds: false,
            });
            mapplsMarkerRef.current = marker;

            bindMapplsEvent(marker, "dragend", (e) => {
              stopLiveTracking();
              const pos =
                extractMapplsLatLng(e?.lngLat) ??
                extractMapplsLatLng(marker.getPosition?.());
              if (!pos) return;
              setCoords([pos.lat, pos.lng]);
              void reverseGeocode(pos.lat, pos.lng);
            });

            map.on("click", (e) => {
              const pos = extractMapplsLatLng(e?.lngLat);
              if (!pos) return;
              stopLiveTracking();
              marker.setPosition?.(pos);
              setCoords([pos.lat, pos.lng]);
              void reverseGeocode(pos.lat, pos.lng);
            });

            window.setTimeout(() => {
              if (mounted) map.resize?.();
            }, 120);
          };

          map.on("load", setupOverlays);
          return;
        } catch {
          mapplsRef.current = null;
          mapplsMapRef.current = null;
          mapplsMarkerRef.current = null;
          if (mapContainerRef.current) mapContainerRef.current.innerHTML = "";
        }
      }

      // Transparent OpenStreetMap + Leaflet fallback when Mappls key is unset or unavailable
      const L = await import("leaflet");
      if (!mounted || !mapContainerRef.current || mapRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: initial,
        zoom: initialZoom,
        minZoom: 3,
        maxZoom: 20,
        scrollWheelZoom: true,
        touchZoom: true,
        doubleClickZoom: true,
        boxZoom: true,
        dragging: true,
        zoomControl: false,
      });

      L.control.zoom({ position: "bottomright" }).addTo(map);
      createStreetBasemapLayer(L).addTo(map);
      window.setTimeout(() => {
        if (mounted) map.invalidateSize();
      }, 120);

      const pinIcon = L.divIcon({
        className: "mfc-map-pin",
        html: buildTeardropPinHtml({ color: "#EA580C", size: 36 }),
        iconSize: [36, 36],
        iconAnchor: [18, 34],
      });

      const marker = L.marker(initial, {
        icon: pinIcon,
        draggable: true,
      }).addTo(map);

      marker.on("dragend", () => {
        stopLiveTracking();
        const pos = marker.getLatLng();
        setCoords([pos.lat, pos.lng]);
        void reverseGeocode(pos.lat, pos.lng);
      });

      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        stopLiveTracking();
        marker.setLatLng(e.latlng);
        setCoords([e.latlng.lat, e.latlng.lng]);
        void reverseGeocode(e.latlng.lat, e.latlng.lng);
      });

      mapRef.current = map;
      markerRef.current = marker;
    };

    void init();

    return () => {
      mounted = false;
      stopLiveTracking();
      if (mapplsMarkerRef.current) {
        removeMapplsOverlay(mapplsRef.current, mapplsMapRef.current, mapplsMarkerRef.current);
        mapplsMarkerRef.current = null;
      }
      if (mapplsMapRef.current) {
        try {
          mapplsMapRef.current.remove?.();
        } catch {
          // Safe cleanup on unmount
        }
        mapplsMapRef.current = null;
      }
      mapplsRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only recenter when the selected branch ID actually changes (never on pan/zoom/re-render)
  useEffect(() => {
    if (prevBranchIdRef.current === branchId) return;
    prevBranchIdRef.current = branchId;
    if (isTracking) return;
    if (initialCoords) return;
    if (branchCenterLat !== null && branchCenterLng !== null && (mapRef.current || mapplsMapRef.current)) {
      const next: [number, number] = [branchCenterLat, branchCenterLng];
      setMapView(next[0], next[1]);
      moveMarker(next[0], next[1]);
      setCoords(next);
    }
  }, [branchId, branchCenterLat, branchCenterLng, initialCoords, isTracking]);

  const handleSearch = async () => {
    const q = searchText.trim();
    if (q.length < 2) return;
    setSearching(true);
    try {
      try {
        const bias = coords ?? branchCenter;
        const params = new URLSearchParams({ q });
        if (bias) {
          params.set("lat", String(bias[0]));
          params.set("lng", String(bias[1]));
        }
        const apiRes = await fetch(
          `${getPublicApiBase()}/maps/search?${params.toString()}`,
          { headers: { Accept: "application/json" } }
        );
        if (apiRes.ok) {
          const payload = (await apiRes.json()) as { results?: SearchResult[] };
          if (Array.isArray(payload.results)) {
            setResults(payload.results);
            return;
          }
        }
      } catch {
        // Fall through to Nominatim
      }

      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&q=${encodeURIComponent(
          `${q}, Visakhapatnam, Andhra Pradesh`
        )}`,
        { headers: { Accept: "application/json" } }
      );
      if (res.ok) {
        const data = (await res.json()) as Array<{
          place_id: number;
          display_name: string;
          lat: string;
          lon: string;
        }>;
        setResults(
          data.map((d) => ({
            id: String(d.place_id),
            displayName: d.display_name,
            lat: Number(d.lat),
            lng: Number(d.lon),
          }))
        );
      }
    } finally {
      setSearching(false);
    }
  };

  const pickResult = async (item: SearchResult) => {
    stopLiveTracking();
    setResults([]);
    let lat = item.lat;
    let lng = item.lng;

    // Standard Mappls search/json returns eLoc without coordinates; resolve via Nominatim if needed
    if (lat === null || lng === null) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&q=${encodeURIComponent(item.displayName)}`,
          { headers: { Accept: "application/json" } }
        );
        if (res.ok) {
          const data = (await res.json()) as Array<{ lat: string; lon: string }>;
          if (data[0]) {
            lat = Number(data[0].lat);
            lng = Number(data[0].lon);
          }
        }
      } catch {
        // Leave coordinates unresolved if lookup fails
      }
    }

    if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
      setCoords([lat, lng]);
      setMapView(lat, lng, 16);
      moveMarker(lat, lng);
      onSelectAddress(item.displayName, lat, lng);
    } else if (coords) {
      onSelectAddress(item.displayName, coords[0], coords[1]);
    }
  };

  const handleToggleLiveTracking = () => {
    setLocationError("");
    if (isTracking) {
      stopLiveTracking();
      return;
    }

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("Location tracking is not supported in this browser.");
      return;
    }

    setLocating(true);
    setIsTracking(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        setLocating(false);
        setCoords([latitude, longitude]);
        if (!hasCenteredTrackingRef.current) {
          hasCenteredTrackingRef.current = true;
          setMapView(latitude, longitude, Math.max(getMapZoom(), 16));
        } else {
          panMapTo(latitude, longitude);
        }
        moveMarker(latitude, longitude);
        void updateAccuracyCircle(latitude, longitude, accuracy);

        const last = lastGeocodedRef.current;
        const movedKm = last
          ? haversineDistanceKm(last, [latitude, longitude])
          : Infinity;
        if (movedKm > 0.025) {
          void reverseGeocode(latitude, longitude);
        }
      },
      (err) => {
        stopLiveTracking();
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError(
            "Location permission denied. Allow location access or drag the pin manually."
          );
        } else {
          setLocationError(
            "Could not find your location. Search or drag the pin instead."
          );
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  };

  const distanceFromBranchKm =
    coords && branchCenter ? haversineDistanceKm(coords, branchCenter) : null;

  return (
    <div className="space-y-3 rounded-[12px] border border-border-warm bg-gray-50 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal">
          <MapPin className="h-3.5 w-3.5 text-saffron" />
          Choose on Map
        </span>

        <button
          type="button"
          onClick={handleToggleLiveTracking}
          className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
            isTracking
              ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
              : "border-border-warm bg-white text-saffron hover:border-saffron"
          }`}
        >
          {isTracking ? (
            <>
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              {locating ? "Loading..." : "Stop"}
            </>
          ) : (
            <>
              <LocateFixed className="h-3.5 w-3.5" />
              Use My Location
            </>
          )}
        </button>
      </div>

      {locationError && (
        <p className="rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          {locationError}
        </p>
      )}

      {/* Area Search */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-grey" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSearch();
              }
            }}
            placeholder="Search street, college, or landmark…"
            aria-label="Search delivery area on map"
            className="h-10 w-full rounded-[8px] border border-border-warm bg-white pl-8 pr-3 text-xs text-charcoal focus:outline-2 focus:outline-saffron"
          />
        </div>
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching}
          className="h-10 rounded-[8px] bg-charcoal px-3.5 text-xs font-semibold text-white hover:bg-saffron disabled:opacity-50"
        >
          {searching ? "Searching…" : "Find"}
        </button>
      </div>

      {results.length > 0 && (
        <ul className="divide-y divide-border-warm rounded-[8px] border border-border-warm bg-white text-xs">
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => void pickResult(r)}
                className="w-full px-3 py-2 text-left text-charcoal hover:bg-parchment"
              >
                {r.displayName}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Clean 2D Street Map Canvas */}
      <div className="overflow-hidden rounded-[14px] border border-[#E7DACB] bg-[#F4EFE8] shadow-inner">
        <div
          id={mapContainerId}
          ref={mapContainerRef}
          className="h-60 w-full sm:h-64"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-grey">
        <span>Tap the map or drag the pin to adjust</span>
        {distanceFromBranchKm !== null && distanceFromBranchKm > 0.05 && (
          <span className="font-semibold text-charcoal tabular-nums">
            ~{formatDistanceKm(distanceFromBranchKm)} away
          </span>
        )}
      </div>
    </div>
  );
}

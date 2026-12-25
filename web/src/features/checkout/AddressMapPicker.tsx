"use client";

import React, { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Radio, Search } from "lucide-react";
import {
  formatDistanceKm,
  getBranchCoords,
  haversineDistanceKm,
} from "@/lib/location";
import type { Branch } from "@/lib/types";
import "leaflet/dist/leaflet.css";

interface SearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export function AddressMapPicker({
  branchId,
  branches,
  onSelectAddress,
}: {
  branchId: string;
  branches: Branch[];
  onSelectAddress: (address: string, lat: number, lng: number) => void;
}) {
  const selectedBranch = branches.find((b) => b.id === branchId) ?? branches[0];
  const branchCenter = getBranchCoords(selectedBranch);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const accuracyCircleRef = useRef<import("leaflet").Circle | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastGeocodedRef = useRef<[number, number] | null>(null);
  const onSelectRef = useRef(onSelectAddress);

  useEffect(() => {
    onSelectRef.current = onSelectAddress;
  }, [onSelectAddress]);

  const [searchText, setSearchText] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [isTracking, setIsTracking] = useState(false);
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const [locationError, setLocationError] = useState("");
  const [coords, setCoords] = useState<[number, number] | null>(branchCenter);

  const stopLiveTracking = () => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTracking(false);
    setLocating(false);
    if (accuracyCircleRef.current && mapRef.current) {
      accuracyCircleRef.current.remove();
      accuracyCircleRef.current = null;
    }
    setAccuracyM(null);
  };

  const reverseGeocode = async (lat: number, lng: number) => {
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
    if (!mapRef.current) return;
    const L = await import("leaflet");
    if (!mapRef.current) return;
    if (accuracyCircleRef.current) {
      accuracyCircleRef.current.setLatLng([lat, lng]);
      accuracyCircleRef.current.setRadius(Math.max(accuracy, 10));
    } else {
      accuracyCircleRef.current = L.circle([lat, lng], {
        radius: Math.max(accuracy, 10),
        color: "#C84E10",
        weight: 1.5,
        fillColor: "#D95B16",
        fillOpacity: 0.14,
      }).addTo(mapRef.current);
    }
  };

  useEffect(() => {
    let mounted = true;
    const initial: [number, number] = branchCenter ?? [17.9265, 83.4285];

    import("leaflet").then((L) => {
      if (!mounted || !mapContainerRef.current || mapRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: initial,
        zoom: 14,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const pinIcon = L.divIcon({
        className: "",
        html: `<div style="width:28px;height:28px;border-radius:999px;background:#991b22;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;"><span style="width:8px;height:8px;border-radius:999px;background:#d97706;"></span></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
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
    });

    return () => {
      mounted = false;
      stopLiveTracking();
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isTracking) return;
    if (branchCenter && mapRef.current && markerRef.current) {
      mapRef.current.setView(branchCenter, 14);
      markerRef.current.setLatLng(branchCenter);
      setCoords(branchCenter);
    }
  }, [branchCenter, isTracking]);

  const handleSearch = async () => {
    const q = searchText.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&q=${encodeURIComponent(
          `${q}, Visakhapatnam, Andhra Pradesh`
        )}`,
        { headers: { Accept: "application/json" } }
      );
      if (res.ok) {
        const data = (await res.json()) as SearchResult[];
        setResults(data);
      }
    } finally {
      setSearching(false);
    }
  };

  const pickResult = (item: SearchResult) => {
    stopLiveTracking();
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    setCoords([lat, lng]);
    setResults([]);
    mapRef.current?.setView([lat, lng], 16);
    markerRef.current?.setLatLng([lat, lng]);
    onSelectAddress(item.display_name, lat, lng);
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
        setAccuracyM(Math.round(accuracy));
        setCoords([latitude, longitude]);
        mapRef.current?.setView([latitude, longitude], 16);
        markerRef.current?.setLatLng([latitude, longitude]);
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
            "Unable to get live GPS signal right now. You can search or drag the pin."
          );
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  };

  const distanceFromBranchKm =
    coords && branchCenter ? haversineDistanceKm(coords, branchCenter) : null;

  return (
    <div className="space-y-3 rounded-[12px] border border-border-warm bg-gray-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal">
          <MapPin className="h-3.5 w-3.5 text-saffron" />
          Pin Delivery Location on Map
          {isTracking && !locating && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
              Live GPS{accuracyM !== null ? ` ±${accuracyM}m` : ""}
            </span>
          )}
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
              {locating ? "Connecting GPS…" : "Stop Live Tracking"}
            </>
          ) : (
            <>
              <LocateFixed className="h-3.5 w-3.5" />
              Track Live Location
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
            <li key={r.place_id}>
              <button
                type="button"
                onClick={() => pickResult(r)}
                className="w-full px-3 py-2 text-left text-charcoal hover:bg-parchment"
              >
                {r.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Map Canvas */}
      <div
        ref={mapContainerRef}
        className="h-56 w-full overflow-hidden rounded-[10px] border border-border-warm bg-gray-200"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-grey tabular-nums">
        <span>
          Click or drag pin to adjust
          {coords ? ` · ${coords[0].toFixed(5)}, ${coords[1].toFixed(5)}` : ""}
        </span>
        {distanceFromBranchKm !== null && distanceFromBranchKm > 0.05 && (
          <span className="font-semibold text-charcoal">
            ~{formatDistanceKm(distanceFromBranchKm)} from branch
          </span>
        )}
      </div>
    </div>
  );
}

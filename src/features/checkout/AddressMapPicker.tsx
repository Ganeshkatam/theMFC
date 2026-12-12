"use client";

import React, { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Search } from "lucide-react";
import "leaflet/dist/leaflet.css";

interface SearchResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const BRANCH_COORDS: Record<string, [number, number]> = {
  thagarapuvalasa: [17.9265, 83.4285],
  sangivalasa: [17.9128, 83.4045],
  pydibhimavaram: [18.1469, 83.6352],
};

export function AddressMapPicker({
  branchId,
  onSelectAddress,
}: {
  branchId: string;
  onSelectAddress: (address: string, lat: number, lng: number) => void;
}) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").Marker | null>(null);
  const onSelectRef = useRef(onSelectAddress);

  useEffect(() => {
    onSelectRef.current = onSelectAddress;
  }, [onSelectAddress]);

  const [searchText, setSearchText] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [coords, setCoords] = useState<[number, number]>(
    BRANCH_COORDS[branchId] ?? BRANCH_COORDS.thagarapuvalasa
  );

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) return;
      const data = (await res.json()) as { display_name?: string };
      if (data.display_name) {
        onSelectRef.current(data.display_name, lat, lng);
      } else {
        onSelectRef.current(`${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng);
      }
    } catch {
      onSelectRef.current(`${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng);
    }
  };

  useEffect(() => {
    let mounted = true;
    const initial = BRANCH_COORDS[branchId] ?? BRANCH_COORDS.thagarapuvalasa;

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
        const pos = marker.getLatLng();
        setCoords([pos.lat, pos.lng]);
        void reverseGeocode(pos.lat, pos.lng);
      });

      map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        marker.setLatLng(e.latlng);
        setCoords([e.latlng.lat, e.latlng.lng]);
        void reverseGeocode(e.latlng.lat, e.latlng.lng);
      });

      mapRef.current = map;
      markerRef.current = marker;
    });

    return () => {
      mounted = false;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const target = BRANCH_COORDS[branchId];
    if (target && mapRef.current && markerRef.current) {
      mapRef.current.setView(target, 14);
      markerRef.current.setLatLng(target);
      setCoords(target);
    }
  }, [branchId]);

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
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    setCoords([lat, lng]);
    setResults([]);
    mapRef.current?.setView([lat, lng], 16);
    markerRef.current?.setLatLng([lat, lng]);
    onSelectAddress(item.display_name, lat, lng);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCoords([latitude, longitude]);
        mapRef.current?.setView([latitude, longitude], 16);
        markerRef.current?.setLatLng([latitude, longitude]);
        void reverseGeocode(latitude, longitude);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-3 rounded-[12px] border border-border-warm bg-gray-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal">
          <MapPin className="h-3.5 w-3.5 text-maroon" />
          Pin Delivery Location on Map
        </span>
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="inline-flex items-center gap-1.5 rounded-[8px] border border-border-warm bg-white px-3 py-1.5 text-xs font-semibold text-maroon hover:border-maroon disabled:opacity-50"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          {locating ? "Locating…" : "Use My Location"}
        </button>
      </div>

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
            className="h-10 w-full rounded-[8px] border border-border-warm bg-white pl-8 pr-3 text-xs text-charcoal focus:outline-2 focus:outline-maroon"
          />
        </div>
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching}
          className="h-10 rounded-[8px] bg-charcoal px-3.5 text-xs font-semibold text-white hover:bg-maroon disabled:opacity-50"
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

      <p className="text-[11px] text-grey tabular-nums">
        Click or drag the pin to adjust · Selected coordinates:{" "}
        {coords[0].toFixed(5)}, {coords[1].toFixed(5)}
      </p>
    </div>
  );
}

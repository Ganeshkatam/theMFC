"use client";

import React, { useEffect, useRef } from "react";
import type { Branch } from "@/lib/types";
import "leaflet/dist/leaflet.css";

const DEFAULT_COORDS: Record<string, [number, number]> = {
  thagarapuvalasa: [17.9325, 83.4285],
  sangivalasa: [17.9167, 83.4136],
  pydibhimavaram: [18.1444, 83.6431],
};

function getBranchCoords(branch: Branch): [number, number] | null {
  return DEFAULT_COORDS[branch.id] ?? DEFAULT_COORDS[branch.slug] ?? null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

interface BranchMapProps {
  branches: Branch[];
  selectedBranchId?: string;
  heightClass?: string;
}

export function BranchMap({
  branches,
  selectedBranchId,
  heightClass = "h-[320px]",
}: BranchMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;
    let mapInstance: import("leaflet").Map | null = null;

    const initMap = async () => {
      if (!containerRef.current) return;
      const L = (await import("leaflet")).default;
      if (!isMounted || !containerRef.current) return;

      const points = branches
        .map((branch) => ({ branch, coords: getBranchCoords(branch) }))
        .filter((item): item is { branch: Branch; coords: [number, number] } => item.coords !== null);

      if (points.length === 0) return;

      const selected = selectedBranchId
        ? points.find((p) => p.branch.id === selectedBranchId)
        : undefined;

      const initialCenter: [number, number] = selected
        ? selected.coords
        : points[0].coords;

      mapInstance = L.map(containerRef.current, {
        center: initialCenter,
        zoom: selected ? 14 : 11,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(mapInstance);

      const markerList: import("leaflet").Marker[] = [];

      for (const { branch, coords } of points) {
        const isActive = !selectedBranchId || branch.id === selectedBranchId;
        const icon = L.divIcon({
          className: "mfc-map-pin",
          html: `<div style="width:${isActive ? 28 : 22}px;height:${
            isActive ? 28 : 22
          }px;border-radius:9999px;background:${
            isActive ? "#EA580C" : "#78350F"
          };border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
          iconSize: [isActive ? 28 : 22, isActive ? 28 : 22],
          iconAnchor: [isActive ? 14 : 11, isActive ? 14 : 11],
        });

        const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          branch.googleMapsQuery
        )}`;

        const marker = L.marker(coords, { icon }).addTo(mapInstance);
        marker.bindPopup(
          `<div style="font-family:sans-serif;min-width:180px;">
            <strong style="font-size:13px;color:#18181b;">${escapeHtml(branch.shortName)}</strong>
            <p style="margin:4px 0;font-size:11px;color:#52525b;">${escapeHtml(branch.address)} — PIN ${escapeHtml(branch.pin)}</p>
            <a href="${mapsHref}" target="_blank" rel="noopener noreferrer" style="font-size:11px;font-weight:600;color:#EA580C;text-decoration:underline;">Open in Google Maps →</a>
          </div>`
        );

        if (selected && branch.id === selected.branch.id) {
          marker.openPopup();
        }
        markerList.push(marker);
      }

      if (!selected && markerList.length > 1) {
        const group = L.featureGroup(markerList);
        mapInstance.fitBounds(group.getBounds().pad(0.22));
      }
    };

    void initMap();

    return () => {
      isMounted = false;
      if (mapInstance) {
        mapInstance.remove();
        mapInstance = null;
      }
    };
  }, [branches, selectedBranchId]);

  return (
    <div
      ref={containerRef}
      aria-label="Interactive MFC branch map"
      className={`w-full overflow-hidden rounded-xl border border-border-warm bg-parchment ${heightClass}`}
    />
  );
}

"use client";

import React, { useEffect, useId, useRef } from "react";
import type { Branch } from "@/lib/types";
import { getBranchCoords as getDbBranchCoords } from "@/lib/location";
import {
  loadMapplsSdk,
  removeMapplsOverlay,
  type MapplsGlobal,
  type MapplsInstance,
  type MapplsMarkerInstance,
} from "@/lib/mapplsLoader";
import {
  buildTeardropPinHtml,
  createStreetBasemapLayer,
} from "@/lib/mapStyle";
import "leaflet/dist/leaflet.css";

const FALLBACK_COORDS: Record<string, [number, number]> = {
  thagarapuvalasa: [17.9265, 83.4285],
  sangivalasa: [17.9216, 83.4263],
};

function getBranchCoords(branch: Branch): [number, number] | null {
  return (
    getDbBranchCoords(branch) ??
    FALLBACK_COORDS[branch.id] ??
    FALLBACK_COORDS[branch.slug] ??
    null
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildBranchPopupHtml(branch: Branch): string {
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    branch.googleMapsQuery
  )}`;
  return `<div style="font-family:sans-serif;min-width:180px;">
    <strong style="font-size:13px;color:#18181b;">${escapeHtml(branch.shortName)}</strong>
    <p style="margin:4px 0;font-size:11px;color:#52525b;">${escapeHtml(branch.address)} — PIN ${escapeHtml(branch.pin)}</p>
    <a href="${mapsHref}" target="_blank" rel="noopener noreferrer" style="font-size:11px;font-weight:600;color:#EA580C;text-decoration:underline;">Open in Google Maps →</a>
  </div>`;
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
  const reactId = useId();
  const mapContainerId = `mfc-branch-map-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;
    let mapInstance: import("leaflet").Map | null = null;
    let mapplsRef: MapplsGlobal | null = null;
    let mapplsMap: MapplsInstance | null = null;
    const mapplsMarkers: MapplsMarkerInstance[] = [];

    const initMap = async () => {
      if (!containerRef.current) return;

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
      const initialZoom = selected ? 14 : 12;

      const mappls = await loadMapplsSdk();
      if (!isMounted || !containerRef.current) return;

      if (mappls) {
        try {
          mapplsRef = mappls;
          mapplsMap = new mappls.Map(mapContainerId, {
            center: { lat: initialCenter[0], lng: initialCenter[1] },
            zoom: initialZoom,
            zoomControl: true,
            location: false,
            clickableIcons: false,
          });
          const createdMapplsMap = mapplsMap;

          createdMapplsMap.on("load", () => {
            if (!isMounted) return;
            for (const { branch, coords } of points) {
              const isActive = !selectedBranchId || branch.id === selectedBranchId;
              const size = isActive ? 36 : 28;
              const marker = new mappls.Marker({
                map: createdMapplsMap,
                position: { lat: coords[0], lng: coords[1] },
                html: buildTeardropPinHtml({
                  color: isActive ? "#EA580C" : "#78350F",
                  size,
                  innerHtml:
                    '<span style="color:#FFFFFF;font-size:11px;font-weight:800;font-family:sans-serif;line-height:1;">M</span>',
                }),
                popupHtml: buildBranchPopupHtml(branch),
                fitbounds: false,
              });
              mapplsMarkers.push(marker);
            }

            if (!selected && points.length > 1 && typeof mappls.fitBounds === "function") {
              mappls.fitBounds({
                map: createdMapplsMap,
                bounds: points.map(({ coords }) => [coords[1], coords[0]]),
                options: { padding: 60, duration: 500 },
              });
            }
            window.setTimeout(() => {
              if (isMounted) createdMapplsMap.resize?.();
            }, 120);
          });
          return;
        } catch {
          mapplsRef = null;
          mapplsMap = null;
          if (containerRef.current) containerRef.current.innerHTML = "";
        }
      }

      const L = (await import("leaflet")).default;
      if (!isMounted || !containerRef.current) return;

      mapInstance = L.map(containerRef.current, {
        center: initialCenter,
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

      L.control.zoom({ position: "bottomright" }).addTo(mapInstance);
      createStreetBasemapLayer(L).addTo(mapInstance);
      const createdMap = mapInstance;
      window.setTimeout(() => {
        if (isMounted) createdMap.invalidateSize();
      }, 120);

      const markerList: import("leaflet").Marker[] = [];

      for (const { branch, coords } of points) {
        const isActive = !selectedBranchId || branch.id === selectedBranchId;
        const size = isActive ? 36 : 28;
        const icon = L.divIcon({
          className: "mfc-map-pin",
          html: buildTeardropPinHtml({
            color: isActive ? "#EA580C" : "#78350F",
            size,
            innerHtml:
              '<span style="color:#FFFFFF;font-size:11px;font-weight:800;font-family:sans-serif;line-height:1;">M</span>',
          }),
          iconSize: [size, size],
          iconAnchor: [size / 2, size - 2],
        });

        const marker = L.marker(coords, { icon }).addTo(mapInstance);
        marker.bindPopup(buildBranchPopupHtml(branch));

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
      for (const marker of mapplsMarkers) {
        removeMapplsOverlay(mapplsRef, mapplsMap, marker);
      }
      if (mapplsMap) {
        try {
          mapplsMap.remove?.();
        } catch {
          // Safe cleanup on unmount
        }
        mapplsMap = null;
      }
      mapplsRef = null;
      if (mapInstance) {
        mapInstance.remove();
        mapInstance = null;
      }
    };
  }, [branches, selectedBranchId, mapContainerId]);

  return (
    <div
      id={mapContainerId}
      ref={containerRef}
      aria-label="Interactive MFC branch map"
      className={`w-full overflow-hidden rounded-2xl border border-[#E7DACB] bg-[#F4EFE8] shadow-[0_6px_20px_rgba(36,19,9,0.06)] ${heightClass}`}
    />
  );
}

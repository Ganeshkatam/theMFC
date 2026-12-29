"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { Crosshair, ExternalLink, MapPin } from "lucide-react";
import type { GeoPoint, RiderLiveLocation } from "@/lib/orderProgress";
import { formatLastUpdatedLabel } from "@/lib/orderProgress";
import {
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
import "leaflet/dist/leaflet.css";

interface LiveDeliveryMapProps {
  branchLocation?: (GeoPoint & { name?: string | null }) | null;
  destination?: GeoPoint | null;
  riderLocation?: RiderLiveLocation | null;
  riderName?: string | null;
  isActiveDelivery: boolean;
  nowMs?: number;
}

const RIDER_STALE_MS = 45_000;

function isValidPoint(p?: GeoPoint | null): p is GeoPoint {
  return Boolean(
    p &&
      typeof p.latitude === "number" &&
      typeof p.longitude === "number" &&
      Number.isFinite(p.latitude) &&
      Number.isFinite(p.longitude) &&
      p.latitude >= -90 &&
      p.latitude <= 90 &&
      p.longitude >= -180 &&
      p.longitude <= 180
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

function buildBranchPinHtml() {
  return buildTeardropPinHtml({
    color: "#78350F",
    size: 32,
    innerHtml:
      '<span style="color:#FFFFFF;font-size:11px;font-weight:800;font-family:sans-serif;line-height:1;">M</span>',
  });
}

function buildDestinationPinHtml() {
  return buildTeardropPinHtml({
    color: "#15803D",
    size: 30,
  });
}

function buildRiderPinHtml(heading?: number | null) {
  const arrow =
    typeof heading === "number" && Number.isFinite(heading)
      ? `<div style="transform:rotate(${Math.round(heading)}deg);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:10px solid #FFFFFF;margin-top:-2px;"></div>`
      : `<div style="width:10px;height:10px;border-radius:9999px;background:#FFFFFF;"></div>`;
  return `<div class="mfc-rider-beacon" style="width:34px;height:34px;border-radius:9999px;background:#EA580C;border:3px solid #FFFFFF;box-shadow:0 4px 12px rgba(36,19,9,0.3);display:flex;align-items:center;justify-content:center;">${arrow}</div>`;
}

function buildBranchIcon(L: typeof import("leaflet")) {
  return L.divIcon({
    className: "mfc-live-pin",
    html: buildBranchPinHtml(),
    iconSize: [32, 32],
    iconAnchor: [16, 30],
  });
}

function buildDestinationIcon(L: typeof import("leaflet")) {
  return L.divIcon({
    className: "mfc-live-pin",
    html: buildDestinationPinHtml(),
    iconSize: [30, 30],
    iconAnchor: [15, 28],
  });
}

function buildRiderIcon(L: typeof import("leaflet"), heading?: number | null) {
  return L.divIcon({
    className: "mfc-live-pin",
    html: buildRiderPinHtml(heading),
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

export function LiveDeliveryMap({
  branchLocation,
  destination,
  riderLocation,
  riderName,
  isActiveDelivery,
  nowMs,
}: LiveDeliveryMapProps) {
  const reactId = useId();
  const mapContainerId = `mfc-live-map-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const containerRef = useRef<HTMLDivElement>(null);

  // Leaflet refs (fallback)
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const branchMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const destMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const riderMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const accuracyCircleRef = useRef<import("leaflet").Circle | null>(null);
  const routeLineRef = useRef<import("leaflet").Polyline | null>(null);

  // Mappls refs (primary when NEXT_PUBLIC_MAPPLS_API_KEY is configured)
  const mapplsRef = useRef<MapplsGlobal | null>(null);
  const mapplsMapRef = useRef<MapplsInstance | null>(null);
  const mapplsBranchMarkerRef = useRef<MapplsMarkerInstance | null>(null);
  const mapplsDestMarkerRef = useRef<MapplsMarkerInstance | null>(null);
  const mapplsRiderMarkerRef = useRef<MapplsMarkerInstance | null>(null);
  const mapplsRiderHeadingRef = useRef<number | null>(null);
  const mapplsCircleRef = useRef<MapplsOverlayInstance | null>(null);
  const mapplsLineRef = useRef<MapplsOverlayInstance | null>(null);

  const hasFittedRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const [localNowMs, setLocalNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (nowMs !== undefined) return;
    const tick = () => setLocalNowMs(Date.now());
    const id = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 15_000);
    return () => {
      window.clearTimeout(id);
      window.clearInterval(interval);
    };
  }, [nowMs]);

  const validBranch = isValidPoint(branchLocation) ? branchLocation : null;
  const validDest = isValidPoint(destination) ? destination : null;
  const validRider = isValidPoint(riderLocation) ? riderLocation : null;

  const fitAllPoints = useCallback(() => {
    const coords: [number, number][] = [];
    if (validBranch) coords.push([validBranch.latitude, validBranch.longitude]);
    if (validDest) coords.push([validDest.latitude, validDest.longitude]);
    if (validRider) coords.push([validRider.latitude, validRider.longitude]);

    if (coords.length === 0) return;

    if (mapplsMapRef.current && mapplsRef.current) {
      if (coords.length === 1) {
        mapplsMapRef.current.setCenter({ lat: coords[0][0], lng: coords[0][1] });
        mapplsMapRef.current.setZoom(15);
        return;
      }
      if (typeof mapplsRef.current.fitBounds === "function") {
        mapplsRef.current.fitBounds({
          map: mapplsMapRef.current,
          bounds: coords.map(([lat, lng]) => [lng, lat]),
          options: { padding: 60, duration: 500 },
        });
      } else {
        mapplsMapRef.current.setCenter({ lat: coords[0][0], lng: coords[0][1] });
      }
      return;
    }

    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    if (coords.length === 1) {
      map.setView(coords[0], 15, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds.pad(0.25), { maxZoom: 16, animate: true });
  }, [validBranch, validDest, validRider]);

  // Initialize Mappls SDK v3 (when configured) or fall back to Leaflet + OpenStreetMap
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      if (!containerRef.current || mapRef.current || mapplsMapRef.current) return;

      const fallbackPoint: [number, number] = validRider
        ? [validRider.latitude, validRider.longitude]
        : validDest
          ? [validDest.latitude, validDest.longitude]
          : validBranch
            ? [validBranch.latitude, validBranch.longitude]
            : [17.9265, 83.4285];

      const mappls = await loadMapplsSdk();
      if (!mounted || !containerRef.current) return;

      if (mappls) {
        try {
          const map = new mappls.Map(mapContainerId, {
            center: { lat: fallbackPoint[0], lng: fallbackPoint[1] },
            zoom: 14,
            zoomControl: true,
            location: false,
            clickableIcons: false,
          });
          mapplsRef.current = mappls;
          mapplsMapRef.current = map;
          hasFittedRef.current = false;

          map.on("load", () => {
            if (!mounted) return;
            map.resize?.();
            setMapReady(true);
          });
          return;
        } catch {
          mapplsRef.current = null;
          mapplsMapRef.current = null;
          if (containerRef.current) containerRef.current.innerHTML = "";
        }
      }

      const L = (await import("leaflet")).default;
      if (!mounted || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: fallbackPoint,
        zoom: 14,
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

      leafletRef.current = L;
      mapRef.current = map;
      hasFittedRef.current = false;
      setMapReady(true);
    };

    void init();

    return () => {
      mounted = false;
      removeMapplsOverlay(mapplsRef.current, mapplsMapRef.current, mapplsBranchMarkerRef.current);
      removeMapplsOverlay(mapplsRef.current, mapplsMapRef.current, mapplsDestMarkerRef.current);
      removeMapplsOverlay(mapplsRef.current, mapplsMapRef.current, mapplsRiderMarkerRef.current);
      removeMapplsOverlay(mapplsRef.current, mapplsMapRef.current, mapplsCircleRef.current);
      removeMapplsOverlay(mapplsRef.current, mapplsMapRef.current, mapplsLineRef.current);
      mapplsBranchMarkerRef.current = null;
      mapplsDestMarkerRef.current = null;
      mapplsRiderMarkerRef.current = null;
      mapplsCircleRef.current = null;
      mapplsLineRef.current = null;
      if (mapplsMapRef.current) {
        try {
          mapplsMapRef.current.remove?.();
        } catch {
          // Safe cleanup on unmount
        }
        mapplsMapRef.current = null;
      }
      mapplsRef.current = null;

      branchMarkerRef.current = null;
      destMarkerRef.current = null;
      riderMarkerRef.current = null;
      accuracyCircleRef.current = null;
      routeLineRef.current = null;
      leafletRef.current = null;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      hasFittedRef.current = false;
      setMapReady(false);
    };
    // Initialize map instance once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Incrementally update markers & bounds when live coordinates arrive
  useEffect(() => {
    if (!mapReady) return;

    // --- Mappls SDK v3 branch ---
    const mappls = mapplsRef.current;
    const mMap = mapplsMapRef.current;
    if (mappls && mMap) {
      if (validBranch) {
        const pos = { lat: validBranch.latitude, lng: validBranch.longitude };
        if (!mapplsBranchMarkerRef.current) {
          mapplsBranchMarkerRef.current = new mappls.Marker({
            map: mMap,
            position: pos,
            html: buildBranchPinHtml(),
            popupHtml: `<strong>${escapeHtml(branchLocation?.name || "MFC Branch")}</strong>`,
            fitbounds: false,
          });
        } else {
          mapplsBranchMarkerRef.current.setPosition?.(pos);
        }
      } else if (mapplsBranchMarkerRef.current) {
        removeMapplsOverlay(mappls, mMap, mapplsBranchMarkerRef.current);
        mapplsBranchMarkerRef.current = null;
      }

      if (validDest) {
        const pos = { lat: validDest.latitude, lng: validDest.longitude };
        if (!mapplsDestMarkerRef.current) {
          mapplsDestMarkerRef.current = new mappls.Marker({
            map: mMap,
            position: pos,
            html: buildDestinationPinHtml(),
            popupHtml: "<strong>Delivery Drop-off</strong>",
            fitbounds: false,
          });
        } else {
          mapplsDestMarkerRef.current.setPosition?.(pos);
        }
      } else if (mapplsDestMarkerRef.current) {
        removeMapplsOverlay(mappls, mMap, mapplsDestMarkerRef.current);
        mapplsDestMarkerRef.current = null;
      }

      if (validRider) {
        const pos = { lat: validRider.latitude, lng: validRider.longitude };
        const heading =
          typeof riderLocation?.heading === "number" && Number.isFinite(riderLocation.heading)
            ? Math.round(riderLocation.heading)
            : null;
        const label = riderName?.trim()
          ? `Partner: ${escapeHtml(riderName.trim())}`
          : "Delivery Partner";
        const headingChanged =
          mapplsRiderHeadingRef.current === null
            ? heading !== null
            : heading === null || Math.abs(heading - mapplsRiderHeadingRef.current) >= 10;

        if (!mapplsRiderMarkerRef.current || headingChanged) {
          if (mapplsRiderMarkerRef.current) {
            removeMapplsOverlay(mappls, mMap, mapplsRiderMarkerRef.current);
          }
          mapplsRiderMarkerRef.current = new mappls.Marker({
            map: mMap,
            position: pos,
            html: buildRiderPinHtml(heading),
            popupHtml: `<strong>${label}</strong>`,
            fitbounds: false,
          });
          mapplsRiderHeadingRef.current = heading;
        } else {
          mapplsRiderMarkerRef.current.setPosition?.(pos);
        }

        const acc = riderLocation?.accuracyM;
        if (
          mappls.Circle &&
          typeof acc === "number" &&
          Number.isFinite(acc) &&
          acc > 5 &&
          acc <= 1000
        ) {
          if (mapplsCircleRef.current?.setCenter && mapplsCircleRef.current?.setRadius) {
            mapplsCircleRef.current.setCenter(pos);
            mapplsCircleRef.current.setRadius(acc);
          } else {
            removeMapplsOverlay(mappls, mMap, mapplsCircleRef.current);
            mapplsCircleRef.current = new mappls.Circle({
              map: mMap,
              center: pos,
              radius: acc,
              strokeColor: "#EA580C",
              strokeWeight: 1,
              fillColor: "#EA580C",
              fillOpacity: 0.08,
            });
          }
        } else if (mapplsCircleRef.current) {
          removeMapplsOverlay(mappls, mMap, mapplsCircleRef.current);
          mapplsCircleRef.current = null;
        }
      } else {
        removeMapplsOverlay(mappls, mMap, mapplsRiderMarkerRef.current);
        removeMapplsOverlay(mappls, mMap, mapplsCircleRef.current);
        mapplsRiderMarkerRef.current = null;
        mapplsCircleRef.current = null;
        mapplsRiderHeadingRef.current = null;
      }

      const PolylineCtor = mappls.polyline || mappls.Polyline;
      const linePath: Array<{ lat: number; lng: number }> = [];
      if (validRider && validDest) {
        linePath.push(
          { lat: validRider.latitude, lng: validRider.longitude },
          { lat: validDest.latitude, lng: validDest.longitude }
        );
      } else if (validBranch && validDest) {
        linePath.push(
          { lat: validBranch.latitude, lng: validBranch.longitude },
          { lat: validDest.latitude, lng: validDest.longitude }
        );
      }

      if (PolylineCtor && linePath.length === 2) {
        if (mapplsLineRef.current?.setPath) {
          mapplsLineRef.current.setPath(linePath);
        } else {
          removeMapplsOverlay(mappls, mMap, mapplsLineRef.current);
          mapplsLineRef.current = new PolylineCtor({
            map: mMap,
            path: linePath,
            strokeColor: "#EA580C",
            strokeOpacity: 0.7,
            strokeWeight: 3,
            fitbounds: false,
          });
        }
      } else if (mapplsLineRef.current) {
        removeMapplsOverlay(mappls, mMap, mapplsLineRef.current);
        mapplsLineRef.current = null;
      }

      if (!hasFittedRef.current) {
        hasFittedRef.current = true;
        fitAllPoints();
      }
      return;
    }

    // --- Leaflet + OpenStreetMap fallback branch ---
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    // Branch marker
    if (validBranch) {
      const latLng: [number, number] = [validBranch.latitude, validBranch.longitude];
      if (!branchMarkerRef.current) {
        branchMarkerRef.current = L.marker(latLng, { icon: buildBranchIcon(L) })
          .addTo(map)
          .bindPopup(
            `<strong>${escapeHtml(branchLocation?.name || "MFC Branch")}</strong>`
          );
      } else {
        branchMarkerRef.current.setLatLng(latLng);
      }
    } else if (branchMarkerRef.current) {
      branchMarkerRef.current.remove();
      branchMarkerRef.current = null;
    }

    // Destination marker
    if (validDest) {
      const latLng: [number, number] = [validDest.latitude, validDest.longitude];
      if (!destMarkerRef.current) {
        destMarkerRef.current = L.marker(latLng, { icon: buildDestinationIcon(L) })
          .addTo(map)
          .bindPopup("<strong>Delivery Drop-off</strong>");
      } else {
        destMarkerRef.current.setLatLng(latLng);
      }
    } else if (destMarkerRef.current) {
      destMarkerRef.current.remove();
      destMarkerRef.current = null;
    }

    // Live rider marker & accuracy halo
    if (validRider) {
      const latLng: [number, number] = [validRider.latitude, validRider.longitude];
      const icon = buildRiderIcon(L, riderLocation?.heading);
      const label = riderName?.trim()
        ? `Partner: ${escapeHtml(riderName.trim())}`
        : "Delivery Partner";

      if (!riderMarkerRef.current) {
        riderMarkerRef.current = L.marker(latLng, { icon, zIndexOffset: 500 })
          .addTo(map)
          .bindPopup(`<strong>${label}</strong>`);
      } else {
        riderMarkerRef.current.setLatLng(latLng);
        riderMarkerRef.current.setIcon(icon);
      }

      const acc = riderLocation?.accuracyM;
      if (typeof acc === "number" && Number.isFinite(acc) && acc > 5 && acc <= 1000) {
        if (!accuracyCircleRef.current) {
          accuracyCircleRef.current = L.circle(latLng, {
            radius: acc,
            color: "#EA580C",
            weight: 1,
            fillColor: "#EA580C",
            fillOpacity: 0.08,
          }).addTo(map);
        } else {
          accuracyCircleRef.current.setLatLng(latLng);
          accuracyCircleRef.current.setRadius(acc);
        }
      } else if (accuracyCircleRef.current) {
        accuracyCircleRef.current.remove();
        accuracyCircleRef.current = null;
      }
    } else {
      if (riderMarkerRef.current) {
        riderMarkerRef.current.remove();
        riderMarkerRef.current = null;
      }
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.remove();
        accuracyCircleRef.current = null;
      }
    }

    // Subtle straight dashed line connecting live points (never fake road route)
    const lineCoords: [number, number][] = [];
    if (validRider && validDest) {
      lineCoords.push(
        [validRider.latitude, validRider.longitude],
        [validDest.latitude, validDest.longitude]
      );
    } else if (validBranch && validDest) {
      lineCoords.push(
        [validBranch.latitude, validBranch.longitude],
        [validDest.latitude, validDest.longitude]
      );
    }

    if (lineCoords.length === 2) {
      if (!routeLineRef.current) {
        routeLineRef.current = L.polyline(lineCoords, {
          color: "#EA580C",
          weight: 2.5,
          opacity: 0.7,
          dashArray: "6 8",
        }).addTo(map);
      } else {
        routeLineRef.current.setLatLngs(lineCoords);
      }
    } else if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }

    if (!hasFittedRef.current) {
      hasFittedRef.current = true;
      fitAllPoints();
    }
  }, [
    mapReady,
    branchLocation?.name,
    validBranch,
    validDest,
    validRider,
    riderLocation?.heading,
    riderLocation?.accuracyM,
    riderName,
    fitAllPoints,
  ]);

  if (!validBranch && !validDest && !validRider) {
    return null;
  }

  const riderUpdatedMs = riderLocation?.updatedAt
    ? Date.parse(riderLocation.updatedAt)
    : NaN;
  const hasRiderTimestamp = Number.isFinite(riderUpdatedMs);
  const currentNow = nowMs ?? localNowMs ?? riderUpdatedMs;
  const riderIsFresh =
    validRider &&
    hasRiderTimestamp &&
    (nowMs !== undefined || localNowMs !== null) &&
    currentNow - riderUpdatedMs < RIDER_STALE_MS;
  const riderAgeLabel = hasRiderTimestamp
    ? formatLastUpdatedLabel(riderUpdatedMs, currentNow)
    : "";

  const statusText = validRider
    ? riderIsFresh
      ? `Rider live · ${riderAgeLabel || "Just now"}`
      : riderAgeLabel
        ? `Rider last seen ${riderAgeLabel}`
        : "Rider location available"
    : isActiveDelivery
      ? "Waiting for rider GPS update..."
      : "Branch and drop-off location";

  const mapsUrl = validDest
    ? `https://www.google.com/maps/search/?api=1&query=${validDest.latitude},${validDest.longitude}`
    : null;

  return (
    <section
      aria-label="Live delivery map"
      className="mt-5 overflow-hidden rounded-[12px] border border-border-warm bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-warm px-4 py-2.5 text-xs">
        <div className="flex items-center gap-2 font-semibold text-charcoal">
          <MapPin className="h-3.5 w-3.5 text-saffron" aria-hidden="true" />
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              validRider && riderIsFresh
                ? "animate-pulse bg-[#16A34A] motion-reduce:animate-none"
                : validRider
                  ? "bg-[#D97706]"
                  : "bg-[#A8998B]"
            }`}
            aria-hidden="true"
          />
          <span>{statusText}</span>
        </div>

        <div className="flex items-center gap-2">
          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[30px] items-center gap-1 rounded-[7px] border border-border-warm bg-white px-2.5 text-[11px] font-semibold text-charcoal hover:bg-parchment focus-visible:outline-2 focus-visible:outline-saffron"
            >
              Google Maps
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={fitAllPoints}
            aria-label="Recenter delivery map"
            className="inline-flex min-h-[30px] items-center gap-1 rounded-[7px] border border-border-warm bg-white px-2.5 text-[11px] font-semibold text-charcoal hover:bg-parchment focus-visible:outline-2 focus-visible:outline-saffron"
          >
            <Crosshair className="h-3 w-3" aria-hidden="true" />
            Recenter
          </button>
        </div>
      </div>

      <div
        id={mapContainerId}
        ref={containerRef}
        className="relative z-0 h-[270px] w-full bg-[#F4EFE8] sm:h-[330px]"
      />

      <div className="flex flex-wrap items-center gap-4 border-t border-border-warm bg-parchment/40 px-4 py-2 text-[11px] text-grey">
        {validBranch && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#78350F]" aria-hidden="true" />
            Branch
          </span>
        )}
        {validDest && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#166534]" aria-hidden="true" />
            Drop-off
          </span>
        )}
        {validRider && (
          <span className="inline-flex items-center gap-1.5 font-semibold text-charcoal">
            <span className="h-2.5 w-2.5 rounded-full bg-saffron" aria-hidden="true" />
            {riderName?.trim() ? riderName.trim() : "Rider"}
          </span>
        )}
      </div>
    </section>
  );
}

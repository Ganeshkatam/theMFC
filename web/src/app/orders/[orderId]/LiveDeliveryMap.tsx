"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Crosshair, ExternalLink, MapPin } from "lucide-react";
import type { GeoPoint, RiderLiveLocation } from "@/lib/orderProgress";
import { formatLastUpdatedLabel } from "@/lib/orderProgress";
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

function buildBranchIcon(L: typeof import("leaflet")) {
  return L.divIcon({
    className: "mfc-live-pin",
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#78350F;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:11px;font-weight:800;font-family:sans-serif;">M</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function buildDestinationIcon(L: typeof import("leaflet")) {
  return L.divIcon({
    className: "mfc-live-pin",
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:#166534;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#FFFFFF;"></div></div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function buildRiderIcon(L: typeof import("leaflet"), heading?: number | null) {
  const arrow =
    typeof heading === "number" && Number.isFinite(heading)
      ? `<div style="transform:rotate(${Math.round(heading)}deg);width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:10px solid #FFFFFF;margin-top:-2px;"></div>`
      : `<div style="width:10px;height:10px;border-radius:9999px;background:#FFFFFF;"></div>`;
  return L.divIcon({
    className: "mfc-live-pin",
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:#EA580C;border:3px solid #FFFFFF;box-shadow:0 0 0 6px rgba(234,88,12,0.22),0 3px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">${arrow}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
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
  const containerRef = useRef<HTMLDivElement>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const branchMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const destMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const riderMarkerRef = useRef<import("leaflet").Marker | null>(null);
  const accuracyCircleRef = useRef<import("leaflet").Circle | null>(null);
  const routeLineRef = useRef<import("leaflet").Polyline | null>(null);
  const hasFittedRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);

  const validBranch = isValidPoint(branchLocation) ? branchLocation : null;
  const validDest = isValidPoint(destination) ? destination : null;
  const validRider = isValidPoint(riderLocation) ? riderLocation : null;

  const fitAllPoints = useCallback(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    const coords: [number, number][] = [];
    if (validBranch) coords.push([validBranch.latitude, validBranch.longitude]);
    if (validDest) coords.push([validDest.latitude, validDest.longitude]);
    if (validRider) coords.push([validRider.latitude, validRider.longitude]);

    if (coords.length === 0) return;
    if (coords.length === 1) {
      map.setView(coords[0], 15, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds.pad(0.25), { maxZoom: 16, animate: true });
  }, [validBranch, validDest, validRider]);

  // Initialize Leaflet map once
  useEffect(() => {
    let mounted = true;

    const init = async () => {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (!mounted || !containerRef.current) return;

      const fallbackPoint: [number, number] = validRider
        ? [validRider.latitude, validRider.longitude]
        : validDest
          ? [validDest.latitude, validDest.longitude]
          : validBranch
            ? [validBranch.latitude, validBranch.longitude]
            : [17.9265, 83.4285];

      const map = L.map(containerRef.current, {
        center: fallbackPoint,
        zoom: 14,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      leafletRef.current = L;
      mapRef.current = map;
      hasFittedRef.current = false;
      setMapReady(true);
    };

    void init();

    return () => {
      mounted = false;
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
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!mapReady || !map || !L) return;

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
  const currentNow = nowMs ?? Date.now();
  const riderIsFresh =
    validRider && hasRiderTimestamp && currentNow - riderUpdatedMs < RIDER_STALE_MS;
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
        ref={containerRef}
        className="relative z-0 h-[260px] w-full bg-parchment sm:h-[320px]"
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

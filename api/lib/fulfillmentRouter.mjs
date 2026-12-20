import { getBranchLiveStatus } from "./branchHours.mjs";

const MAX_DELIVERY_RADIUS_KM = 12;
const MAX_PICKUP_RADIUS_KM = 25;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(a, b) {
  const R = 6371;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * sinLng * sinLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function getBranchCapabilities(branch) {
  const floorsText = Array.isArray(branch.floors)
    ? branch.floors.join(" ").toLowerCase()
    : "";
  const isRetailOnly =
    floorsText.includes("retail") && !floorsText.includes("food court") && !floorsText.includes("restaurant");
  return {
    delivery: true,
    pickup: true,
    dineIn: !isRetailOnly,
    catering: true,
  };
}

function hasValidCoords(obj) {
  return (
    obj &&
    typeof obj.lat === "number" &&
    Number.isFinite(obj.lat) &&
    typeof obj.lng === "number" &&
    Number.isFinite(obj.lng)
  );
}

function getBranchCoords(branch) {
  if (
    typeof branch.latitude === "number" &&
    Number.isFinite(branch.latitude) &&
    typeof branch.longitude === "number" &&
    Number.isFinite(branch.longitude)
  ) {
    return [branch.latitude, branch.longitude];
  }
  return null;
}

export function normalizeLocationSource(source) {
  const allowed = new Set([
    "saved-address",
    "user-address",
    "geolocation",
    "pin-locality",
    "ip-approx",
  ]);
  return allowed.has(source) ? source : "user-address";
}

export function isVerifiedDestinationSource(source) {
  // Approximate IP location is ONLY for suggestions — never a verified delivery destination
  return normalizeLocationSource(source) !== "ip-approx";
}

export function resolveFulfillment({
  branches = [],
  menu = [],
  location = {},
  fulfillmentMode = "delivery",
  items = [],
  now = new Date(),
  getLiveStatus = getBranchLiveStatus,
} = {}) {
  const mode = fulfillmentMode === "pickup" ? "pickup" : "delivery";
  const pin = typeof location.pin === "string" ? location.pin.trim() : "";
  const hasPin = /^\d{6}$/.test(pin);
  const customerCoords = hasValidCoords(location)
    ? [location.lat, location.lng]
    : null;
  const source = normalizeLocationSource(location.source);
  const verified = isVerifiedDestinationSource(source);

  if (!Array.isArray(branches) || branches.length === 0) {
    return {
      serviceable: false,
      verified,
      source,
      assignedBranch: null,
      serviceability: { delivery: false, pickup: false, dineIn: false, catering: false },
      reason: "No operational locations are currently available.",
    };
  }

  // Validate product availability authoritatively if items were supplied
  const menuById = new Map(menu.map((m) => [m.id, m]));
  if (Array.isArray(items) && items.length > 0) {
    for (const line of items) {
      const product = menuById.get(line.productId);
      if (!product) {
        return {
          serviceable: false,
          verified,
          source,
          assignedBranch: null,
          serviceability: { delivery: false, pickup: false, dineIn: false, catering: false },
          reason: "One or more selected items are no longer available.",
        };
      }
      if (!product.available) {
        return {
          serviceable: false,
          verified,
          source,
          assignedBranch: null,
          serviceability: { delivery: false, pickup: false, dineIn: false, catering: false },
          reason: `"${product.name}" is currently unavailable.`,
        };
      }
    }
  }

  const evaluated = branches.map((branch) => {
    const caps = getBranchCapabilities(branch);
    const live = getLiveStatus(branch, now);
    const branchCoords = getBranchCoords(branch);
    const distanceKm =
      customerCoords && branchCoords
        ? haversineDistanceKm(customerCoords, branchCoords)
        : null;
    const exactPinMatch = hasPin && branch.pin === pin;
    const pinPrefixMatch =
      hasPin && branch.pin && branch.pin.slice(0, 3) === pin.slice(0, 3);

    const deliveryGeoOk =
      distanceKm !== null
        ? distanceKm <= MAX_DELIVERY_RADIUS_KM
        : hasPin
          ? exactPinMatch
          : false;
    const pickupGeoOk =
      distanceKm !== null
        ? distanceKm <= MAX_PICKUP_RADIUS_KM
        : hasPin
          ? exactPinMatch || pinPrefixMatch
          : true;

    const eligibleDelivery = Boolean(caps.delivery && deliveryGeoOk);
    const eligiblePickup = Boolean(caps.pickup && pickupGeoOk);

    // Weighted operational score (NOT distance alone!)
    let score = 0;
    if (live.isOpen) score += 100;
    if (branch.isHoursVerified) score += 20;
    if (exactPinMatch) score += 40;
    if (caps.dineIn) score += 10;
    if (distanceKm !== null) {
      score += Math.max(0, 30 - distanceKm * 2);
    }

    return {
      branch,
      live,
      caps,
      distanceKm,
      exactPinMatch,
      eligibleDelivery,
      eligiblePickup,
      score,
    };
  });

  const canDeliver = evaluated.some((e) => e.eligibleDelivery);
  const canPickup = evaluated.some((e) => e.eligiblePickup);
  const canDineIn = evaluated.some((e) => e.caps.dineIn);
  const canCatering = evaluated.some((e) => e.caps.catering);

  const serviceability = {
    delivery: verified ? canDeliver : false,
    pickup: canPickup,
    dineIn: canDineIn,
    catering: canCatering,
  };

  // Pick best eligible branch for the requested fulfilment mode
  const candidates = evaluated.filter((e) =>
    mode === "delivery" ? e.eligibleDelivery : e.eligiblePickup
  );

  // Sort by operational score descending, then shortest distance ascending
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const dA = a.distanceKm ?? Infinity;
    const dB = b.distanceKm ?? Infinity;
    return dA - dB;
  });

  const winner = candidates[0] ?? null;

  if (!winner) {
    return {
      serviceable: false,
      verified,
      source,
      assignedBranch: null,
      serviceability,
      reason:
        mode === "delivery"
          ? hasPin || customerCoords
            ? "Delivery is not currently available at this location. You may switch to pickup."
            : "Please provide a delivery address or PIN code to check availability."
          : "No pickup locations are currently available for this area.",
    };
  }

  return {
    serviceable: mode === "delivery" ? verified && winner.eligibleDelivery : winner.eligiblePickup,
    verified,
    source,
    assignedBranch: winner.branch,
    serviceability,
    reason: !verified && mode === "delivery"
      ? "Please confirm your delivery address or PIN code before placing a delivery order."
      : null,
  };
}

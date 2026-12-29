/**
 * Pure validation & normalization helpers for MFC customer profile,
 * addresses, preferences, and notification topic preferences.
 * Zero DB calls; safe for direct unit testing.
 */

export const ALLOWED_GENDERS = Object.freeze([
  "male",
  "female",
  "other",
  "prefer_not_to_say",
]);

export const ALLOWED_ADDRESS_TAGS = Object.freeze(["Home", "Work", "Other"]);

export const ALLOWED_PREFERRED_FULFILLMENTS = Object.freeze([
  "delivery",
  "pickup",
  "dine_in",
]);

export const PARTICIPATING_V1_BRANCH_IDS = Object.freeze([
  "thagarapuvalasa",
  "sangivalasa",
]);

const INDIAN_PHONE_DIGITS_RE = /^(?:\+?91)?[6-9]\d{9}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PIN_RE = /^\d{6}$/;

/**
 * Normalizes an optional Indian mobile number to "+91XXXXXXXXXX" format.
 * Returns { ok: true, value: string | null } or { ok: false, error: string }.
 */
export function normalizeOptionalPhone(raw) {
  if (raw === undefined) return { ok: true, value: undefined };
  if (raw === null || String(raw).trim() === "") return { ok: true, value: null };
  const stripped = String(raw).replace(/[\s\-()]/g, "");
  if (!INDIAN_PHONE_DIGITS_RE.test(stripped)) {
    return {
      ok: false,
      error: "Enter a valid 10-digit Indian mobile number.",
    };
  }
  const last10 = stripped.slice(-10);
  return { ok: true, value: `+91${last10}` };
}

export function validateOptionalDob(raw, nowMs = Date.now()) {
  if (raw === undefined) return { ok: true, value: undefined };
  if (raw === null || String(raw).trim() === "") return { ok: true, value: null };
  const str = String(raw).trim();
  if (!ISO_DATE_RE.test(str)) {
    return { ok: false, error: "Date of birth must use YYYY-MM-DD format." };
  }
  const parsed = new Date(`${str}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== str) {
    return { ok: false, error: "Date of birth is not a valid calendar date." };
  }
  const now = new Date(nowMs);
  if (parsed.getTime() > now.getTime()) {
    return { ok: false, error: "Date of birth cannot be in the future." };
  }
  const ageYears = now.getUTCFullYear() - parsed.getUTCFullYear();
  if (ageYears > 120) {
    return { ok: false, error: "Please enter a valid date of birth." };
  }
  return { ok: true, value: str };
}

export function normalizeOptionalGender(raw) {
  if (raw === undefined) return { ok: true, value: undefined };
  if (raw === null || String(raw).trim() === "") return { ok: true, value: null };
  const g = String(raw).trim().toLowerCase();
  if (!ALLOWED_GENDERS.includes(g)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_GENDER",
      error: "Invalid gender value.",
    };
  }
  return { ok: true, value: g };
}

export function validateCustomerProfilePatch(body = {}, { nowMs = Date.now() } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, status: 400, code: "INVALID_PAYLOAD", error: "Invalid profile payload." };
  }

  const patch = {};

  if (body.name !== undefined) {
    const trimmed = String(body.name ?? "").trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_NAME",
        error: "Full name must be between 2 and 80 characters.",
      };
    }
    patch.name = trimmed;
  }

  if (body.phone !== undefined) {
    const phoneCheck = normalizeOptionalPhone(body.phone);
    if (!phoneCheck.ok) {
      return { ok: false, status: 400, code: "INVALID_PHONE", error: phoneCheck.error };
    }
    patch.phone = phoneCheck.value;
  }

  if (body.dateOfBirth !== undefined) {
    const dobCheck = validateOptionalDob(body.dateOfBirth, nowMs);
    if (!dobCheck.ok) {
      return { ok: false, status: 400, code: "INVALID_DOB", error: dobCheck.error };
    }
    patch.dateOfBirth = dobCheck.value;
  }

  if (body.gender !== undefined) {
    const genderCheck = normalizeOptionalGender(body.gender);
    if (!genderCheck.ok) {
      return {
        ok: false,
        status: genderCheck.status,
        code: genderCheck.code,
        error: genderCheck.error,
      };
    }
    patch.gender = genderCheck.value;
  }

  if (body.city !== undefined) {
    if (body.city === null || String(body.city).trim() === "") {
      patch.city = null;
    } else {
      const city = String(body.city).trim();
      if (city.length < 2 || city.length > 80) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_CITY",
          error: "City must be between 2 and 80 characters.",
        };
      }
      patch.city = city;
    }
  }

  if (Object.keys(patch).length === 0) {
    return {
      ok: false,
      status: 400,
      code: "NO_VALID_FIELDS",
      error: "No supported profile fields provided.",
    };
  }

  return { ok: true, patch };
}

function cleanOptionalText(raw, maxLen, fieldLabel) {
  if (raw === undefined) return { ok: true, value: undefined };
  if (raw === null || String(raw).trim() === "") return { ok: true, value: null };
  const s = String(raw).trim();
  if (s.length > maxLen) {
    return {
      ok: false,
      error: `${fieldLabel} must be ${maxLen} characters or fewer.`,
    };
  }
  return { ok: true, value: s };
}

export function validateCustomerAddressInput(body = {}, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, status: 400, code: "INVALID_ADDRESS", error: "Invalid address payload." };
  }

  const out = {};

  if (!partial || body.tag !== undefined) {
    const tag = body.tag === undefined ? "Home" : String(body.tag).trim();
    if (!ALLOWED_ADDRESS_TAGS.includes(tag)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_ADDRESS_TAG",
        error: "Address label must be Home, Work, or Other.",
      };
    }
    out.tag = tag;
  }

  if (!partial || body.doorNo !== undefined) {
    const doorNo = String(body.doorNo ?? "").trim();
    if (!doorNo || doorNo.length > 120) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_DOOR_NO",
        error: "Address line 1 / door number is required (max 120 characters).",
      };
    }
    out.doorNo = doorNo;
  }

  if (!partial || body.street !== undefined) {
    const street = String(body.street ?? "").trim();
    if (street.length < 3 || street.length > 200) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_STREET",
        error: "Street / landmark must be between 3 and 200 characters.",
      };
    }
    out.street = street;
  }

  if (!partial || body.pin !== undefined) {
    const pin = String(body.pin ?? "").trim();
    if (!PIN_RE.test(pin)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PIN",
        error: "A valid 6-digit postal / PIN code is required.",
      };
    }
    out.pin = pin;
  }

  const localityCheck = cleanOptionalText(body.locality, 120, "Locality / landmark");
  if (!localityCheck.ok) return { ok: false, status: 400, code: "INVALID_LOCALITY", error: localityCheck.error };
  if (localityCheck.value !== undefined) out.locality = localityCheck.value;

  const recipientCheck = cleanOptionalText(body.recipientName, 80, "Recipient name");
  if (!recipientCheck.ok) return { ok: false, status: 400, code: "INVALID_RECIPIENT", error: recipientCheck.error };
  if (recipientCheck.value !== undefined) out.recipientName = recipientCheck.value;

  if (body.contactNumber !== undefined) {
    const phoneCheck = normalizeOptionalPhone(body.contactNumber);
    if (!phoneCheck.ok) return { ok: false, status: 400, code: "INVALID_CONTACT_NUMBER", error: phoneCheck.error };
    out.contactNumber = phoneCheck.value;
  }

  const line2Check = cleanOptionalText(body.addressLine2, 160, "Address line 2");
  if (!line2Check.ok) return { ok: false, status: 400, code: "INVALID_ADDRESS_LINE_2", error: line2Check.error };
  if (line2Check.value !== undefined) out.addressLine2 = line2Check.value;

  const cityCheck = cleanOptionalText(body.city, 80, "City");
  if (!cityCheck.ok) return { ok: false, status: 400, code: "INVALID_CITY", error: cityCheck.error };
  if (cityCheck.value !== undefined) out.city = cityCheck.value;

  const stateCheck = cleanOptionalText(body.state, 80, "State");
  if (!stateCheck.ok) return { ok: false, status: 400, code: "INVALID_STATE", error: stateCheck.error };
  if (stateCheck.value !== undefined) out.state = stateCheck.value;

  const instructionsCheck = cleanOptionalText(body.deliveryInstructions, 300, "Delivery instructions");
  if (!instructionsCheck.ok) return { ok: false, status: 400, code: "INVALID_INSTRUCTIONS", error: instructionsCheck.error };
  if (instructionsCheck.value !== undefined) out.deliveryInstructions = instructionsCheck.value;

  if (body.latitude !== undefined) {
    if (body.latitude === null) {
      out.latitude = null;
    } else if (typeof body.latitude === "number" && Number.isFinite(body.latitude) && body.latitude >= -90 && body.latitude <= 90) {
      out.latitude = body.latitude;
    } else {
      return { ok: false, status: 400, code: "INVALID_COORDINATES", error: "Invalid latitude." };
    }
  }

  if (body.longitude !== undefined) {
    if (body.longitude === null) {
      out.longitude = null;
    } else if (typeof body.longitude === "number" && Number.isFinite(body.longitude) && body.longitude >= -180 && body.longitude <= 180) {
      out.longitude = body.longitude;
    } else {
      return { ok: false, status: 400, code: "INVALID_COORDINATES", error: "Invalid longitude." };
    }
  }

  if (body.isDefault !== undefined) {
    if (typeof body.isDefault !== "boolean") {
      return { ok: false, status: 400, code: "INVALID_DEFAULT_FLAG", error: "isDefault must be a boolean." };
    }
    out.isDefault = body.isDefault;
  } else if (!partial) {
    out.isDefault = false;
  }

  if (partial && Object.keys(out).length === 0) {
    return { ok: false, status: 400, code: "NO_VALID_FIELDS", error: "No address fields provided to update." };
  }

  return { ok: true, value: out };
}

export function validateCustomerPreferencesPatch(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, status: 400, code: "INVALID_PREFERENCES", error: "Invalid preferences payload." };
  }

  const patch = {};

  if (body.preferredFulfillment !== undefined) {
    const mode = String(body.preferredFulfillment || "").trim().toLowerCase();
    if (!ALLOWED_PREFERRED_FULFILLMENTS.includes(mode)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_FULFILLMENT",
        error: "Preferred ordering mode must be delivery, pickup, or dine_in.",
      };
    }
    patch.preferredFulfillment = mode;
  }

  if (body.preferredBranchId !== undefined) {
    if (body.preferredBranchId === null || String(body.preferredBranchId).trim() === "") {
      patch.preferredBranchId = null;
    } else {
      const branchId = String(body.preferredBranchId).trim().toLowerCase();
      if (!PARTICIPATING_V1_BRANCH_IDS.includes(branchId)) {
        return {
          ok: false,
          status: 400,
          code: "INVALID_BRANCH",
          error: "Preferred branch must be Thagarapuvalasa or Sangivalasa.",
        };
      }
      patch.preferredBranchId = branchId;
    }
  }

  if (Object.keys(patch).length === 0) {
    return {
      ok: false,
      status: 400,
      code: "NO_VALID_FIELDS",
      error: "No supported preference fields provided.",
    };
  }

  return { ok: true, patch };
}

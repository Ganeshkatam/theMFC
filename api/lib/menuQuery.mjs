/**
 * Shared parsing, validation, and normalization for the canonical GET /menu endpoint.
 * Zero DB calls; safe for direct unit testing.
 */

export const MENU_SORT_VALUES = Object.freeze([
  "popular",
  "newest",
  "price_asc",
  "price_desc",
  "name_asc",
  "name_desc",
]);

export const MENU_DIET_VALUES = Object.freeze(["all", "veg", "non_veg"]);
export const MENU_AVAILABILITY_VALUES = Object.freeze(["available", "all"]);

export const DEFAULT_MENU_LIMIT = 20;
export const MAX_MENU_LIMIT = 100;
export const MAX_CATEGORY_LIST = 20;
export const MAX_PRODUCT_ID_LIST = 25;
export const MAX_SLUG_LENGTH = 80;
const SLUG_RE = /^[a-z0-9-]+$/;

function firstParam(val) {
  if (Array.isArray(val)) return val[0] ?? "";
  return val == null ? "" : String(val);
}

function parseSlugListParam(raw, { maxItems, errorCode, label }) {
  const trimmed = firstParam(raw).trim().toLowerCase();
  if (!trimmed) return { ok: true, values: [] };
  const parts = trimmed
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const deduped = [...new Set(parts)].sort();
  if (deduped.length > maxItems) {
    return {
      ok: false,
      status: 400,
      code: errorCode,
      error: `${label} accepts at most ${maxItems} values.`,
    };
  }
  if (deduped.some((s) => s.length > MAX_SLUG_LENGTH || !SLUG_RE.test(s))) {
    return {
      ok: false,
      status: 400,
      code: errorCode,
      error: `Invalid ${label} parameter.`,
    };
  }
  return { ok: true, values: deduped };
}

/**
 * Parses URLSearchParams into a normalized, validated menu query contract.
 * Supports legacy aliases (`dietary=non-veg`, `availableOnly=true`) alongside the
 * canonical query contract (`category`, `categories`, `ids`, `q`, `sort`, `diet`,
 * `availability`, `minPrice`, `maxPrice`, `offer`, `page`, `limit`).
 *
 * Deterministic filter precedence: `ids` > `categories` > `category`.
 */
export function parseMenuApiQuery(searchParams) {
  const rawCategory = firstParam(searchParams.get("category")).trim().toLowerCase();
  let category = rawCategory || "all";

  if (category !== "all" && (category.length > MAX_SLUG_LENGTH || !SLUG_RE.test(category))) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CATEGORY",
      error: "Invalid category parameter.",
    };
  }

  const parsedCategories = parseSlugListParam(searchParams.get("categories"), {
    maxItems: MAX_CATEGORY_LIST,
    errorCode: "INVALID_CATEGORY",
    label: "categories",
  });
  if (!parsedCategories.ok) return parsedCategories;

  const parsedIds = parseSlugListParam(searchParams.get("ids"), {
    maxItems: MAX_PRODUCT_ID_LIST,
    errorCode: "INVALID_PRODUCT_IDS",
    label: "ids",
  });
  if (!parsedIds.ok) return parsedIds;

  // Deterministic precedence: ids > categories > category
  let categories = parsedCategories.values;
  const ids = parsedIds.values;
  if (ids.length > 0) {
    category = "all";
    categories = [];
  } else if (categories.length > 0) {
    category = "all";
  }

  const q = firstParam(searchParams.get("q")).trim().slice(0, 120);

  const rawSort = firstParam(searchParams.get("sort")).trim().toLowerCase();
  let sort = "popular";
  if (rawSort) {
    const normalizedSort = rawSort.replace(/-/g, "_");
    if (!MENU_SORT_VALUES.includes(normalizedSort)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_SORT",
        error: `Invalid sort value. Supported: ${MENU_SORT_VALUES.join(", ")}.`,
      };
    }
    sort = normalizedSort;
  }

  const rawDiet = firstParam(searchParams.get("diet") || searchParams.get("dietary"))
    .trim()
    .toLowerCase();
  let diet = "all";
  if (rawDiet) {
    const normalizedDiet = rawDiet === "non-veg" ? "non_veg" : rawDiet;
    if (!MENU_DIET_VALUES.includes(normalizedDiet)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_DIET",
        error: "Diet filter must be all, veg, or non_veg.",
      };
    }
    diet = normalizedDiet;
  }

  const rawAvailability = firstParam(searchParams.get("availability")).trim().toLowerCase();
  const legacyAvailableOnly = firstParam(searchParams.get("availableOnly")).trim().toLowerCase();
  let availability = "available";
  if (rawAvailability) {
    if (!MENU_AVAILABILITY_VALUES.includes(rawAvailability)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_AVAILABILITY",
        error: "Availability filter must be available or all.",
      };
    }
    availability = rawAvailability;
  } else if (legacyAvailableOnly === "true") {
    availability = "available";
  } else if (legacyAvailableOnly === "false") {
    availability = "all";
  }

  let minPrice = null;
  const rawMin = firstParam(searchParams.get("minPrice")).trim();
  if (rawMin !== "") {
    const n = Number(rawMin);
    if (!Number.isFinite(n) || n < 0 || n > 100000) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PRICE_RANGE",
        error: "minPrice must be a valid non-negative number.",
      };
    }
    minPrice = Math.floor(n);
  }

  let maxPrice = null;
  const rawMax = firstParam(searchParams.get("maxPrice")).trim();
  if (rawMax !== "") {
    const n = Number(rawMax);
    if (!Number.isFinite(n) || n < 0 || n > 100000) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PRICE_RANGE",
        error: "maxPrice must be a valid non-negative number.",
      };
    }
    maxPrice = Math.floor(n);
  }

  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PRICE_RANGE",
      error: "minPrice cannot be greater than maxPrice.",
    };
  }

  const rawOffer = firstParam(searchParams.get("offer")).trim().toLowerCase();
  const offer = rawOffer === "true" || rawOffer === "1";

  const rawPage = firstParam(searchParams.get("page")).trim();
  let page = 1;
  if (rawPage !== "") {
    const n = Number(rawPage);
    if (!Number.isInteger(n) || n < 1 || n > 1000) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PAGINATION",
        error: "page must be a positive integer.",
      };
    }
    page = n;
  }

  const rawLimit = firstParam(searchParams.get("limit")).trim();
  let limit = DEFAULT_MENU_LIMIT;
  if (rawLimit !== "") {
    const n = Number(rawLimit);
    if (!Number.isInteger(n) || n < 1 || n > MAX_MENU_LIMIT) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_PAGINATION",
        error: `limit must be an integer between 1 and ${MAX_MENU_LIMIT}.`,
      };
    }
    limit = n;
  }

  const floor = firstParam(searchParams.get("floor")).trim().toLowerCase() || null;

  return {
    ok: true,
    value: {
      category,
      categories,
      ids,
      q,
      sort,
      diet,
      availability,
      minPrice,
      maxPrice,
      offer,
      page,
      limit,
      floor,
      hasExplicitPagination: rawPage !== "" || rawLimit !== "",
    },
  };
}

/**
 * Returns the DB-level dietary string matching public.menu_items.dietary.
 */
export function dietParamToDbValue(diet) {
  if (diet === "veg") return "veg";
  if (diet === "non_veg" || diet === "non-veg") return "non-veg";
  return null;
}

/**
 * Returns a stable, parameterized SQL ORDER BY clause for public.menu_items.
 */
export function resolveMenuOrderSql(sort) {
  switch (sort) {
    case "newest":
      return "m.updated_at DESC NULLS LAST, m.id ASC";
    case "price_asc":
      return "m.rate ASC NULLS LAST, m.name ASC, m.id ASC";
    case "price_desc":
      return "m.rate DESC NULLS LAST, m.name ASC, m.id ASC";
    case "name_asc":
      return "LOWER(m.name) ASC, m.id ASC";
    case "name_desc":
      return "LOWER(m.name) DESC, m.id ASC";
    case "popular":
    default:
      return "m.featured DESC, m.available DESC, LOWER(m.name) ASC, m.id ASC";
  }
}

/**
 * Applies sorting to an in-memory item list (used for branch-override queries
 * where effective rates/availability are resolved after SQL read).
 */
export function sortMenuItems(items, sort) {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (sort) {
      case "newest": {
        const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
        const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
        if (tb !== ta) return tb - ta;
        return String(a.id).localeCompare(String(b.id));
      }
      case "price_asc": {
        const pa = typeof a.rate === "number" ? a.rate : Number.MAX_SAFE_INTEGER;
        const pb = typeof b.rate === "number" ? b.rate : Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
        return String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id));
      }
      case "price_desc": {
        const pa = typeof a.rate === "number" ? a.rate : -1;
        const pb = typeof b.rate === "number" ? b.rate : -1;
        if (pb !== pa) return pb - pa;
        return String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id));
      }
      case "name_asc":
        return String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id));
      case "name_desc":
        return String(b.name).localeCompare(String(a.name)) || String(a.id).localeCompare(String(b.id));
      case "popular":
      default: {
        const feat = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
        if (feat !== 0) return feat;
        const avail = Number(Boolean(b.available)) - Number(Boolean(a.available));
        if (avail !== 0) return avail;
        return String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id));
      }
    }
  });
  return copy;
}

/**
 * Central menu URL query-state contract for the canonical `/menu` route.
 * Zero runtime relative imports so both Next.js Turbopack and
 * `node --experimental-strip-types` execute directly.
 */

export type MenuSortMode =
  | "popular"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "name_asc"
  | "name_desc";

export type MenuDietFilter = "all" | "veg" | "non_veg";
export type MenuAvailabilityFilter = "available" | "all";

export interface MenuQueryState {
  category: string;
  categories: string[];
  ids: string[];
  q: string;
  sort: MenuSortMode;
  diet: MenuDietFilter;
  availability: MenuAvailabilityFilter;
  minPrice?: number;
  maxPrice?: number;
  offer: boolean;
  page: number;
  limit: number;
}

export const MENU_SORT_OPTIONS: readonly { value: MenuSortMode; label: string }[] = [
  { value: "popular", label: "Popular" },
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "name_asc", label: "Name: A–Z" },
  { value: "name_desc", label: "Name: Z–A" },
];

export const MENU_DIET_OPTIONS: readonly { value: MenuDietFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "veg", label: "Veg" },
  { value: "non_veg", label: "Non-Veg" },
];

export const MENU_AVAILABILITY_OPTIONS: readonly {
  value: MenuAvailabilityFilter;
  label: string;
}[] = [
  { value: "available", label: "Available Only" },
  { value: "all", label: "Include Sold Out" },
];

export const DEFAULT_MENU_QUERY: MenuQueryState = {
  category: "all",
  categories: [],
  ids: [],
  q: "",
  sort: "popular",
  diet: "all",
  availability: "available",
  offer: false,
  page: 1,
  limit: 20,
};

const VALID_SORTS = new Set<string>(MENU_SORT_OPTIONS.map((o) => o.value));
const VALID_DIETS = new Set<string>(["all", "veg", "non_veg"]);
const VALID_AVAIL = new Set<string>(["available", "all"]);
export const MAX_CATEGORY_LIST = 20;
export const MAX_PRODUCT_ID_LIST = 25;
export const MAX_SLUG_LENGTH = 80;
const CATEGORY_SLUG_RE = /^[a-z0-9-]+$/;

function parseSlugList(raw: string, maxItems: number): string[] {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return [];
  return [
    ...new Set(
      trimmed
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length <= MAX_SLUG_LENGTH && CATEGORY_SLUG_RE.test(s))
    ),
  ]
    .sort()
    .slice(0, maxItems);
}

function getFirstValue(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
  key: string
): string {
  if (input instanceof URLSearchParams) {
    return input.get(key) ?? "";
  }
  const v = input[key];
  if (Array.isArray(v)) return v[0] ?? "";
  return v ?? "";
}

function parseOptionalPrice(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > 100000) return undefined;
  return Math.floor(n);
}

/**
 * Parses URLSearchParams or Next.js searchParams record into a safe, normalized
 * MenuQueryState. Never throws on malformed user input.
 * Deterministic filter precedence (matching API): `ids` > `categories` > `category`.
 */
export function parseMenuQuery(
  input: URLSearchParams | Record<string, string | string[] | undefined>
): MenuQueryState {
  const rawCategory = getFirstValue(input, "category").trim().toLowerCase();
  let category =
    rawCategory && rawCategory.length <= MAX_SLUG_LENGTH && CATEGORY_SLUG_RE.test(rawCategory)
      ? rawCategory
      : "all";
  let categories = parseSlugList(getFirstValue(input, "categories"), MAX_CATEGORY_LIST);
  const ids = parseSlugList(getFirstValue(input, "ids"), MAX_PRODUCT_ID_LIST);
  if (ids.length > 0) {
    category = "all";
    categories = [];
  } else if (categories.length > 0) {
    category = "all";
  }

  const q = getFirstValue(input, "q").trim().slice(0, 120);

  const rawSort = getFirstValue(input, "sort").trim().toLowerCase().replace(/-/g, "_");
  const sort: MenuSortMode = VALID_SORTS.has(rawSort)
    ? (rawSort as MenuSortMode)
    : DEFAULT_MENU_QUERY.sort;

  const rawDiet = (getFirstValue(input, "diet") || getFirstValue(input, "dietary"))
    .trim()
    .toLowerCase();
  const normalizedDiet = rawDiet === "non-veg" ? "non_veg" : rawDiet;
  const diet: MenuDietFilter = VALID_DIETS.has(normalizedDiet)
    ? (normalizedDiet as MenuDietFilter)
    : DEFAULT_MENU_QUERY.diet;

  const rawAvail = getFirstValue(input, "availability").trim().toLowerCase();
  const availability: MenuAvailabilityFilter = VALID_AVAIL.has(rawAvail)
    ? (rawAvail as MenuAvailabilityFilter)
    : DEFAULT_MENU_QUERY.availability;

  const minPrice = parseOptionalPrice(getFirstValue(input, "minPrice"));
  let maxPrice = parseOptionalPrice(getFirstValue(input, "maxPrice"));
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    maxPrice = undefined;
  }

  const rawOffer = getFirstValue(input, "offer").trim().toLowerCase();
  const offer = rawOffer === "true" || rawOffer === "1";

  const parsedPage = Number(getFirstValue(input, "page").trim());
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= 1000 ? parsedPage : 1;

  const parsedLimit = Number(getFirstValue(input, "limit").trim());
  const limit =
    Number.isInteger(parsedLimit) && parsedLimit >= 1 && parsedLimit <= 100
      ? parsedLimit
      : DEFAULT_MENU_QUERY.limit;

  return {
    category,
    categories,
    ids,
    q,
    sort,
    diet,
    availability,
    ...(minPrice !== undefined ? { minPrice } : {}),
    ...(maxPrice !== undefined ? { maxPrice } : {}),
    offer,
    page,
    limit,
  };
}

/**
 * Serializes a MenuQueryState to URLSearchParams, omitting default values so
 * canonical URLs stay clean (e.g. `/menu`, `/menu?category=biryani`).
 */
export function serializeMenuQuery(
  state: Partial<MenuQueryState>,
  { includeDefaults = false }: { includeDefaults?: boolean } = {}
): URLSearchParams {
  const merged: MenuQueryState = { ...DEFAULT_MENU_QUERY, ...state };
  const params = new URLSearchParams();

  if (includeDefaults || merged.category !== DEFAULT_MENU_QUERY.category) {
    params.set("category", merged.category);
  }
  const normalizedIds = [...new Set(merged.ids)].sort().slice(0, MAX_PRODUCT_ID_LIST);
  const normalizedCats = [...new Set(merged.categories)].sort().slice(0, MAX_CATEGORY_LIST);
  if (normalizedIds.length > 0) {
    params.delete("category");
    params.set("ids", normalizedIds.join(","));
  } else if (normalizedCats.length > 0) {
    params.delete("category");
    params.set("categories", normalizedCats.join(","));
  }
  if (merged.q.trim()) {
    params.set("q", merged.q.trim());
  }
  if (includeDefaults || merged.sort !== DEFAULT_MENU_QUERY.sort) {
    params.set("sort", merged.sort);
  }
  if (includeDefaults || merged.diet !== DEFAULT_MENU_QUERY.diet) {
    params.set("diet", merged.diet);
  }
  if (includeDefaults || merged.availability !== DEFAULT_MENU_QUERY.availability) {
    params.set("availability", merged.availability);
  }
  if (merged.minPrice !== undefined && Number.isFinite(merged.minPrice) && merged.minPrice >= 0) {
    params.set("minPrice", String(Math.floor(merged.minPrice)));
  }
  if (merged.maxPrice !== undefined && Number.isFinite(merged.maxPrice) && merged.maxPrice >= 0) {
    params.set("maxPrice", String(Math.floor(merged.maxPrice)));
  }
  if (includeDefaults || merged.offer) {
    params.set("offer", merged.offer ? "true" : "false");
  }
  if (includeDefaults || merged.page !== DEFAULT_MENU_QUERY.page) {
    params.set("page", String(Math.max(1, Math.floor(merged.page))));
  }
  if (includeDefaults || merged.limit !== DEFAULT_MENU_QUERY.limit) {
    params.set("limit", String(Math.max(1, Math.min(100, Math.floor(merged.limit)))));
  }

  return params;
}

/**
 * Builds the canonical `/menu` href string for any partial state.
 */
export function buildMenuHref(state: Partial<MenuQueryState> = {}): string {
  const qs = serializeMenuQuery(state).toString();
  return qs ? `/menu?${qs}` : "/menu";
}

/**
 * Computes the next MenuQueryState applying a patch.
 * Changing category, search, sort, diet, availability, price, or offer always
 * resets pagination back to page 1.
 */
export function updateMenuQuery(
  current: MenuQueryState,
  patch: Partial<MenuQueryState>
): MenuQueryState {
  const resetsPage =
    (patch.category !== undefined && patch.category !== current.category) ||
    (patch.categories !== undefined && patch.categories.join(",") !== current.categories.join(",")) ||
    (patch.ids !== undefined && patch.ids.join(",") !== current.ids.join(",")) ||
    (patch.q !== undefined && patch.q !== current.q) ||
    (patch.sort !== undefined && patch.sort !== current.sort) ||
    (patch.diet !== undefined && patch.diet !== current.diet) ||
    (patch.availability !== undefined && patch.availability !== current.availability) ||
    ("minPrice" in patch && patch.minPrice !== current.minPrice) ||
    ("maxPrice" in patch && patch.maxPrice !== current.maxPrice) ||
    (patch.offer !== undefined && patch.offer !== current.offer) ||
    (patch.limit !== undefined && patch.limit !== current.limit);

  const next: MenuQueryState = {
    ...current,
    ...patch,
    page: patch.page !== undefined ? patch.page : resetsPage ? 1 : current.page,
  };
  if ("minPrice" in patch && patch.minPrice === undefined) delete next.minPrice;
  if ("maxPrice" in patch && patch.maxPrice === undefined) delete next.maxPrice;
  return next;
}

/**
 * Converts a legacy `/menu/<category>` redirect + optional searchParams into
 * the canonical `/menu?category=<category>&...` URL.
 */
export function buildLegacyCategoryRedirectHref(
  categorySlug: string,
  extraSearchParams?: Record<string, string | string[] | undefined> | URLSearchParams
): string {
  const cleanSlug = String(categorySlug || "").trim().toLowerCase();
  const baseState = extraSearchParams ? parseMenuQuery(extraSearchParams) : { ...DEFAULT_MENU_QUERY };
  // Preserve explicit ids/categories precedence without letting a conflicting
  // legacy slug appear to take effect before serialization drops it.
  const hasHigherPrecedenceFilter =
    baseState.ids.length > 0 || baseState.categories.length > 0;
  const merged: MenuQueryState = {
    ...baseState,
    category: hasHigherPrecedenceFilter
      ? "all"
      : cleanSlug && CATEGORY_SLUG_RE.test(cleanSlug)
        ? cleanSlug
        : "all",
    page: 1,
  };
  return buildMenuHref(merged);
}

export function hasActiveMenuFilters(state: MenuQueryState): boolean {
  return (
    state.categories.length > 0 ||
    state.ids.length > 0 ||
    state.q.trim() !== "" ||
    state.diet !== "all" ||
    state.availability !== DEFAULT_MENU_QUERY.availability ||
    state.minPrice !== undefined ||
    state.maxPrice !== undefined ||
    state.offer
  );
}

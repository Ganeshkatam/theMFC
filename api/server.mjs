import http from "node:http";
import crypto from "node:crypto";
import {
  createCategory,
  deleteCategory,
  listAdminCategories,
  reorderCategories,
  updateCategory,
} from "./db/categoryRepository.mjs";
import { getPool } from "./db/client.mjs";
import {
  MAX_MEDIA_PROXY_BYTES,
  canonicalizeMediaUrlForStorage,
  deleteSupabaseStorageObjectIfUnreferenced,
  extractSupabaseMediaObject,
  isValidMediaBucket,
  isValidMediaObjectPath,
  resolveExplicitSupabaseOrigin,
  resolveMediaBucket,
  resolvePublicApiOrigin,
  rewriteMediaUrlsDeep,
  streamBoundedMediaResponse,
} from "./lib/mediaStorage.mjs";
import { DOMAIN_TTL_SECONDS, publicCache } from "./lib/cache.mjs";
import { authSessionCache } from "./lib/authSessionCache.mjs";
import { closeRedis, initRedis } from "./lib/redisClient.mjs";
import {
  customerLoginLimiter,
  customerRegisterLimiter,
  customerResetLimiter,
  customerVerifyResendLimiter,
  mapsGeocodeLimiter,
  mapsSearchLimiter,
  reviewSubmitLimiter,
  riderLocationLimiter,
  riderLoginLimiter,
  staffLoginLimiter,
} from "./lib/rateLimit.mjs";
import { mapplsService } from "./lib/mapplsService.mjs";
import {
  getCustomerNotificationPreferences,
  getOrderTrackingProjection,
  listBranchOutboxEvents,
  listCustomerNotifications,
  markCustomerNotificationRead,
  updateCustomerNotificationPreferences,
} from "./db/outboxRepository.mjs";
import { startOutboxWorker } from "./lib/outboxWorker.mjs";
import { verifyResendWebhookWithSecrets } from "./lib/resendProvider.mjs";
import { listConfiguredWebhookSecrets } from "./lib/emailIdentities.mjs";
import { AUTH_EMAIL_TYPES, sendCustomerAuthEmail } from "./lib/customerAuthEmail.mjs";
import {
  clearRiderPresence,
  recordRiderHeartbeat,
  resolveRiderPresence,
  RIDER_PRESENCE_POLICY,
} from "./lib/riderPresence.mjs";
import {
  adminResetRiderPassword,
  changeRiderPassword,
  createRider,
  createRiderSession,
  findActiveRiderSession,
  findRiderByEmail,
  listBranchRiders,
  revokeRiderSessionByToken,
  setRiderAvailability,
  updateRiderAccountStatus,
  updateRiderAvatar,
  updateRiderProfile,
  upsertRiderDeviceToken,
  deactivateRiderDeviceToken,
} from "./db/riderAuthRepository.mjs";
import {
  createRiderIssueReport,
  getRiderPaymentSummary,
  listBranchCashHandovers,
  listBranchRiderIssues,
  listRiderIssueReports,
  listRiderNotifications,
  markAllRiderNotificationsRead,
  markRiderNotificationRead,
  resendDeliveryOtpReminder,
  resolveBranchRiderIssue,
  reviewBranchCashHandover,
  submitRiderCashHandover,
} from "./db/riderOpsRepository.mjs";
import {
  assignRiderToDelivery,
  completePickupHandover,
  getOrderDeliverySummary,
  issueFulfillmentVerificationCode,
  listBranchDeliveries,
  listDeliveryEvents,
  listPickupReadyQueue,
  listRiderDeliveries,
  transitionRiderDelivery,
  updateDeliveryRiderLocation,
} from "./db/pickupDeliveryRepository.mjs";
import {
  isValidDeliveryStatus,
  isValidRiderStatus,
  normalizeLatLngPair,
  parseCoordsFromAddress,
  validateRiderLocationInput,
} from "./lib/deliveryWorkflow.mjs";
import {
  cancelCustomerReservation,
  checkReservationAvailability,
  createCustomerReservation,
  createStaffReservation,
  getCustomerReservation,
  getReservationAuditLogs,
  listBranchReservations,
  listCustomerReservations,
  performBranchReservationAction,
} from "./db/reservationRepository.mjs";
import {
  validateCreateReservationInput,
  validateReservationWindow,
} from "./lib/reservationPolicy.mjs";
import {
  addCustomerCartItem,
  clearCustomerCart,
  getCustomerCart,
  removeCustomerCartItem,
  updateCustomerCartItem,
} from "./db/cartRepository.mjs";
import {
  validateAddCartItemInput,
  validateExpectedVersion,
  validateUpdateCartItemInput,
} from "./lib/cartPolicy.mjs";
import {
  consumeCustomerToken,
  createCustomerAddress,
  createCustomerSession,
  createPasswordResetToken,
  deactivateCustomerAccount,
  reissueEmailVerificationToken,
  deleteCustomerAddress,
  findActiveCustomerSession,
  findCustomerByEmail,
  findCustomerByIdWithPassword,
  getCustomerPreferences,
  isStrongPassword,
  isValidEmail,
  listCustomerAddresses,
  listCustomerSessions,
  registerCustomer,
  resetCustomerPassword,
  revokeCustomerSessionById,
  revokeCustomerSessionByToken,
  revokeOtherCustomerSessions,
  rotateCustomerCsrfToken,
  updateCustomerAddress,
  updateCustomerPassword,
  updateCustomerPreferences,
  updateCustomerProfile,
  upsertCustomerDeviceToken,
  deactivateCustomerDeviceToken,
  verifyCsrfToken,
} from "./db/customerRepository.mjs";
import {
  normalizeOptionalGender,
  validateCustomerAddressInput,
  validateCustomerPreferencesPatch,
  validateCustomerProfilePatch,
} from "./lib/customerProfilePolicy.mjs";
import {
  acceptStaffInvitation,
  createStaffInvitation,
  forceRevokeUserSessions,
  listAllAuthzAuditLogs,
  listAllBranchMemberships,
  listAuthzAuditLogs,
  listBranchMemberships,
  listStaffInvitations,
  listStaffWithDetails,
  listUserMemberships,
  revokeStaffInvitation,
  updateBranchMembership,
  updateStaffAccount,
} from "./db/staffAuthzRepository.mjs";
import {
  closeDineInSession,
  createDiningTable,
  getDineInSession,
  getKitchenTicket,
  listDineInSessions,
  listDiningTables,
  listKitchenTicketEvents,
  listKitchenTickets,
  loadDineInSessionForEligibility,
  openDineInSession,
  resolveActiveDineInTable,
  transitionKitchenTicket,
  updateDiningTable,
} from "./db/kitchenDineInRepository.mjs";
import { canPlaceDineInOrder, isValidKitchenStatus } from "./lib/kitchenWorkflow.mjs";
import {
  collectOrderPayment,
  listCustomerOrders,
  listOrderLifecycleAuditLogs,
  listPaymentEvents,
  transitionOrderStatus,
} from "./db/orderLifecycleRepository.mjs";
import {
  acceptOrderBranchGroup,
  collectDeliveryStop,
  getOrderOrchestration,
  listBranchOrderGroups,
  rejectOrderBranchGroup,
} from "./db/multiBranchOrderRepository.mjs";
import {
  getPublishedPolicy,
  listCustomerPolicyAcceptances,
  listPoliciesWithHistory,
  listPublishedPolicies,
  publishPolicyVersion,
  recordPolicyAcceptances,
} from "./db/legalPolicyRepository.mjs";
import {
  CHECKOUT_POLICY_SLUGS_BASE,
  REGISTRATION_POLICY_SLUGS,
  isValidLegalPolicySlug,
  validatePolicyPublishInput,
} from "./lib/legalPolicies.mjs";
import {
  filterV1ParticipatingBranches,
  isV1ParticipatingBranch,
} from "./lib/v1BranchScope.mjs";
import {
  createOrderReview,
  getReviewByOrderId,
  listAdminReviews,
  listCustomerOwnReviews,
  listEligibleOrdersForReview,
  listPublicReviews,
  moderateReview,
  updateCustomerReview,
} from "./db/reviewRepository.mjs";
import {
  formatPublicReviewerName,
  isOrderEligibleForReview,
  paginateList,
  validateModerationInput,
  validateReviewInput,
} from "./lib/reviewValidation.mjs";
import {
  createOffer,
  deleteOffer,
  listActiveOffers,
  listEligibleCartOffers,
  listOfferRedemptions,
  listOffersAdmin,
  previewCartOffer,
  setOfferStatus,
  updateOffer,
} from "./db/offersRepository.mjs";
import {
  normalizeCouponCode,
  resolveBestProductOffer,
  sanitizeOfferForPublic,
} from "./lib/offersEngine.mjs";
import {
  createGalleryImage,
  deleteGalleryImage,
  getGalleryImageById,
  listAdminGalleryImages,
  listPublicGalleryImages,
  reorderGalleryImages,
  updateGalleryImage,
} from "./db/galleryRepository.mjs";
import {
  validateCreateGalleryPayload,
  validateReorderGalleryPayload,
  validateUpdateGalleryPayload,
} from "./lib/galleryPolicy.mjs";
import {
  isV1RestaurantCategory,
  filterV1RestaurantCategories,
  filterV1RestaurantMenu,
} from "./lib/v1RestaurantScope.mjs";
import {
  dietParamToDbValue,
  parseMenuApiQuery,
  sortMenuItems,
} from "./lib/menuQuery.mjs";
import {
  allocateUnifiedCartLines,
  buildUnifiedCustomerMenu,
  computeMaxFulfillableStock,
  rankParticipatingBranches,
  sanitizeOrderForCustomer,
  sanitizeQuoteForCustomer,
  sanitizeTrackingForCustomer,
} from "./lib/unifiedCatalog.mjs";
import {
  INITIAL_ORDER_STATUS,
  ORDER_STATUS_MESSAGES,
  isCanonicalOrderStatus,
  resolveOrderPayment,
} from "./lib/orderLifecycle.mjs";
import {
  applyBulkPricingUpdates,
  listBranchCatalogue,
  listCataloguePriceAuditLogs,
  listUnifiedCataloguePriceAuditLogs,
  loadBranchOverrides,
  loadBranchOverridesCached,
  updateGlobalVariantRate,
  upsertBranchItemOverride,
  upsertBranchVariantOverride,
  withBranchCatalogueAliases,
} from "./db/cataloguePricingRepository.mjs";
import { resolveEffectiveItem, resolveEffectiveLinePrice } from "./lib/pricingEngine.mjs";
import {
  computeAdminCatalogSummary,
  computeBranchCatalogueSummary,
  filterAdminCatalogItems,
  filterBranchCatalogueItems,
  parseCatalogWindow,
  sliceCatalogWindow,
} from "./lib/catalogPaging.mjs";
import {
  MAX_RAW_UPLOAD_BYTES,
  MAX_UPLOAD_REQUEST_BODY_BYTES,
  optimizeImageToWebp,
} from "./lib/imageOptimizer.mjs";
import {
  bulkUpdateBranchInventory,
  listBranchInventoryMovements,
} from "./db/branchInventoryRepository.mjs";
import { isValidPriceRate, validateBulkPricingRequest } from "./lib/pricingPolicy.mjs";
import {
  evaluateBranchAuthorization,
  isValidMembershipStatus,
  isValidOperationalRole,
} from "./lib/permissions.mjs";
import { getBranchLiveStatus } from "./lib/branchHours.mjs";
import {
  isVerifiedDestinationSource,
  normalizeLocationSource,
  resolveFulfillment,
} from "./lib/fulfillmentRouter.mjs";
import {
  closePools,
  hasDatabase,
  isHostedDeployment,
} from "./db/client.mjs";
import {
  appendAuditLog,
  bootstrapFirstOwner,
  computeOrderFingerprint,
  createMenuItem,
  createOrder,
  createSession,
  createStaffUser,
  deleteOtherUserSessions,
  deleteSessionByHash,
  findActiveSessionUser,
  findUserByEmail,
  generateUniqueOrderId,
  getDefaultCategoryImage,
  getFreshStore,
  getMenuItemsByIds,
  getOrderAccessHash,
  getOrderById,
  getOrderByIdempotencyKey,
  getStore,
  getStoreVersion,
  getStoreVersionInfo,
  hasAnyUser,
  initRepository,
  listAuditLogs,
  listOrders,
  listStaff,
  listUserActivity,
  listUserSessions,
  queryMenuCatalog,
  setStaffActive,
  updateBranch,
  updateBrandSettings,
  updateMenuItem,
  updateUserPassword,
  updateUserProfile,
} from "./db/repository.mjs";
import {
  computeBranchPerformance,
  computeCategoryPerformance,
  computeFulfillment,
  computeOverview,
  computeSubtotalTrend,
  computeTopProducts,
  loadAnalyticsDataset,
  resolveDateRange,
} from "./db/analytics.mjs";

const ANALYTICS_HANDLERS = {
  "/admin/analytics/overview": computeOverview,
  "/admin/analytics/subtotal-trend": computeSubtotalTrend,
  "/admin/analytics/fulfillment": computeFulfillment,
  "/admin/analytics/top-products": computeTopProducts,
  "/admin/analytics/categories": computeCategoryPerformance,
  "/admin/analytics/branches": computeBranchPerformance,
};

function resolvePort(env = process.env) {
  const raw = String(env.PORT ?? "auto").trim().toLowerCase();
  if (!raw || raw === "auto") {
    return env.RENDER || env.RENDER_EXTERNAL_URL ? 10000 : 4000;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PORT value '${env.PORT}'. Use 'auto' or 1-65535.`);
  }
  return parsed;
}

const PORT = resolvePort();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const COOKIE_NAME = "mfc_session";
const CUSTOMER_COOKIE_NAME = "mfc_customer_session";
const RIDER_COOKIE_NAME = "mfc_rider_session";
const IS_HOSTED = isHostedDeployment();
const RAW_RELEASE_ID =
  process.env.RENDER_GIT_COMMIT ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  crypto.randomBytes(8).toString("hex");
const RELEASE_ID = crypto
  .createHash("sha256")
  .update(RAW_RELEASE_ID)
  .digest("hex")
  .slice(0, 12);

function isSecureRequest(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return Boolean(IS_HOSTED || proto === "https" || req.socket?.encrypted);
}

async function readCustomerAuth(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[CUSTOMER_COOKIE_NAME] || "";
  if (!rawToken) return null;
  return findActiveCustomerSession(rawToken);
}

async function readRiderAuth(req) {
  const cookies = parseCookies(req);
  const cookieToken = cookies[RIDER_COOKIE_NAME] || "";
  if (cookieToken) {
    return findActiveRiderSession(cookieToken);
  }
  const authHeader = String(req.headers.authorization || "");
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return findActiveRiderSession(bearer);
  }
  return null;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

function verifyPassword(password, stored) {
  const parts = String(stored || "").split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      // Ignore malformed percent-encoding instead of crashing with 500
    }
  }
  return out;
}

function buildNamedCookieHeader(req, name, token, maxAgeSeconds) {
  const secure = isSecureRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAgeSeconds}`,
    secure ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

const RIDER_RELEASES_REPO = "Ganeshkatam/theMFC";
const RIDER_RELEASE_CACHE_TTL_MS = 5 * 60 * 1000;
let riderReleaseCache = { expiresAt: 0, value: null };

async function fetchLatestRiderRelease() {
  const now = Date.now();
  if (riderReleaseCache.value && riderReleaseCache.expiresAt > now) {
    return riderReleaseCache.value;
  }

  const fallback = {
    platform: "android",
    latestVersionCode: 1,
    latestVersionName: "1.0.0",
    minSupportedVersionCode: 1,
    downloadUrl: null,
    releaseNotes: "Performance improvements, stability fixes, and updated delivery screens.",
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://api.github.com/repos/${RIDER_RELEASES_REPO}/releases?per_page=10`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "theMFC-API/1.0",
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return riderReleaseCache.value || fallback;

    const list = await resp.json();
    if (!Array.isArray(list)) return riderReleaseCache.value || fallback;

    const match = list.find(
      (r) =>
        r &&
        !r.draft &&
        !r.prerelease &&
        typeof r.tag_name === "string" &&
        /^rider-v\d+\.\d+\.\d+/i.test(r.tag_name)
    );
    if (!match) {
      riderReleaseCache = { expiresAt: now + RIDER_RELEASE_CACHE_TTL_MS, value: fallback };
      return fallback;
    }

    const versionName = match.tag_name.replace(/^rider-v/i, "").trim();
    const apkAsset = Array.isArray(match.assets)
      ? match.assets.find(
          (a) =>
            a &&
            typeof a.browser_download_url === "string" &&
            a.browser_download_url.startsWith("https://") &&
            /\.apk$/i.test(String(a.name || ""))
        )
      : null;

    const bodyLines = String(match.body || "")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .filter((l) => l.trim().length > 0)
      .slice(0, 6)
      .join("\n")
      .slice(0, 500);

    const value = {
      platform: "android",
      latestVersionCode: 1,
      latestVersionName: versionName,
      minSupportedVersionCode: 1,
      downloadUrl: apkAsset?.browser_download_url ?? null,
      releaseNotes:
        bodyLines ||
        "Performance improvements, stability fixes, and updated delivery screens.",
    };
    riderReleaseCache = { expiresAt: now + RIDER_RELEASE_CACHE_TTL_MS, value };
    return value;
  } catch {
    return riderReleaseCache.value || fallback;
  }
}

function buildCookieHeader(req, token, maxAgeSeconds) {
  return buildNamedCookieHeader(req, COOKIE_NAME, token, maxAgeSeconds);
}

// B1.1: Strict CORS allowlist — never reflect arbitrary Origin with Allow-Credentials
function getAllowedOrigin(req) {
  const reqOrigin = String(req.headers.origin || "").trim();
  const configured = (process.env.CORS_ORIGIN || "").trim();
  if (!configured || configured === "*") {
    // Only allow explicit localhost origins when CORS_ORIGIN is unconfigured in local dev
    if (!IS_HOSTED && /^http:\/\/localhost(:\d+)?$/.test(reqOrigin)) {
      return reqOrigin;
    }
    return "";
  }
  const allowlist = configured
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (reqOrigin && allowlist.includes(reqOrigin)) {
    return reqOrigin;
  }
  // Allow native Capacitor WebView origins for the MFC Rider mobile app
  if (reqOrigin === "https://localhost" || reqOrigin === "capacitor://localhost") {
    return reqOrigin;
  }
  return "";
}

function corsHeaders(req) {
  const origin = getAllowedOrigin(req);
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Client-Version, X-CSRF-Token, X-Order-Token, Idempotency-Key",
    Vary: "Origin",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}

function getRequestId(req) {
  const incoming = String(req?.headers?.["x-request-id"] || "").trim();
  if (incoming && /^[a-zA-Z0-9._-]{4,64}$/.test(incoming)) return incoming;
  return `req_${crypto.randomBytes(8).toString("hex")}`;
}

function sendJson(req, res, status, payload, extraHeaders = {}) {
  const secure = isSecureRequest(req);
  const cacheControl =
    extraHeaders["Cache-Control"] ||
    "no-store, no-cache, must-revalidate, private";
  const requestId = req?._requestId || getRequestId(req);

  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    "X-Request-Id": requestId,
    ...(secure
      ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }
      : {}),
    ...corsHeaders(req),
    ...extraHeaders,
  });
  const rewrittenPayload = rewriteMediaUrlsDeep(payload, {
    apiOrigin: resolvePublicApiOrigin(req),
  });
  res.end(JSON.stringify(rewrittenPayload));
}

async function readBody(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      const err = new Error("Payload too large");
      err.httpStatus = 413;
      err.code = "PAYLOAD_TOO_LARGE";
      throw err;
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf-8");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    const err = new Error("Invalid JSON request body.");
    err.httpStatus = 400;
    err.code = "INVALID_JSON";
    throw err;
  }
}

function extractSessionToken(req) {
  const authHeader = String(req.headers.authorization || "");
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookies(req);
  return cookies[COOKIE_NAME] || null;
}

async function authenticateRequest(req) {
  const rawToken = extractSessionToken(req);
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);
  const user = await findActiveSessionUser(tokenHash);
  if (!user) return null;
  return { user, tokenHash };
}

function hasValidMutationOrigin(req) {
  const origin = String(req.headers.origin || "").trim();
  if (!origin) return true; // Non-browser / same-origin server-to-server requests
  return Boolean(getAllowedOrigin(req));
}

function formatMenuItemRate(item) {
  if (item.rate === null || item.rate === undefined) {
    return "In-store rate";
  }
  return `₹${item.rate} ${item.unit}`;
}

let isDbReady = false;
let dbInitError = null;
let outboxWorker = null;
const startupReadyPromise = (async () => {
  if (!hasDatabase()) {
    dbInitError = "DATABASE_URL is required.";
    console.error(dbInitError);
    process.exit(1);
  }
  console.log(
    process.env.RUN_MIGRATIONS_ON_STARTUP === "true"
      ? "[startup] running database migrations (RUN_MIGRATIONS_ON_STARTUP=true)..."
      : "[startup] verifying database connectivity (no DDL)..."
  );
  await initRepository();
  isDbReady = true;
  console.log("[startup] database ready.");
  // Never block HTTP port binding on Redis connectivity
  void initRedis();
  if (process.env.OUTBOX_WORKER_ENABLED !== "false") {
    outboxWorker = startOutboxWorker();
  }
})().catch((err) => {
  dbInitError = err instanceof Error ? err.message : "Database initialization failed";
  console.error("[startup] database init failed:", dbInitError);
  process.exit(1);
});

const server = http.createServer(async (req, res) => {
  req._requestId = getRequestId(req);
  if (req.method === "OPTIONS") {
    res.writeHead(204, { ...corsHeaders(req), "X-Request-Id": req._requestId });
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  const pathname = url.pathname;

  const requireCustomerCsrf = (session) => {
    const provided = String(req.headers["x-csrf-token"] || "").trim();
    return verifyCsrfToken(provided, session.csrfTokenHash);
  };

  const getClientIp = () =>
    String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    req.socket?.remoteAddress ||
    "unknown";

  try {
    // DEF-009: Reject cross-origin state-changing requests carrying browser session cookies
    if (
      ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
      req.headers.cookie &&
      req.headers.origin &&
      !hasValidMutationOrigin(req)
    ) {
      return sendJson(req, res, 403, {
        code: "CSRF_ORIGIN_REJECTED",
        error: "Cross-origin state-changing request rejected.",
      });
    }

    if ((req.method === "GET" || req.method === "HEAD") && pathname === "/health") {
      if (req.method === "HEAD") {
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          ...corsHeaders(req),
        });
        res.end();
        return;
      }
      const cacheStats = publicCache.getStats();
      return sendJson(req, res, isDbReady ? 200 : 503, {
        ok: isDbReady,
        dbReady: isDbReady,
        ...(dbInitError ? { dbError: dbInitError } : {}),
        cache: {
          enabled: cacheStats.enabled,
          mode: cacheStats.mode,
          redisReady: cacheStats.redisReady,
          hitRatio: cacheStats.hitRatio,
          invalidationFailures: cacheStats.invalidationFailures,
          pendingInvalidations: cacheStats.pendingInvalidations,
          avgRedisLatencyMs: cacheStats.avgRedisLatencyMs,
          domains: cacheStats.byDomain,
          auth: authSessionCache.getStats(),
        },
      });
    }

    if (!isDbReady && pathname !== "/version") {
      await startupReadyPromise;
    }

    // --- Resend Webhook Receiver (Svix HMAC-SHA256 verified) ---
    if (req.method === "POST" && pathname === "/webhooks/resend") {
      const chunks = [];
      let total = 0;
      for await (const chunk of req) {
        total += chunk.length;
        if (total > 256 * 1024) {
          return sendJson(req, res, 413, { error: "Webhook payload too large." });
        }
        chunks.push(chunk);
      }
      const rawBody = Buffer.concat(chunks).toString("utf-8");
      const valid = verifyResendWebhookWithSecrets({
        rawBody,
        svixId: String(req.headers["svix-id"] || ""),
        svixTimestamp: String(req.headers["svix-timestamp"] || ""),
        svixSignature: String(req.headers["svix-signature"] || ""),
        secrets: listConfiguredWebhookSecrets(),
      });
      if (!valid) {
        return sendJson(req, res, 401, {
          code: "INVALID_WEBHOOK_SIGNATURE",
          error: "Invalid webhook signature.",
        });
      }
      let event;
      try {
        event = JSON.parse(rawBody || "{}");
      } catch {
        return sendJson(req, res, 400, { error: "Invalid webhook JSON." });
      }
      const type = String(event?.type || "");
      const messageId = String(event?.data?.email_id || "");
      if (messageId && (type === "email.bounced" || type === "email.delivery_delayed" || type === "email.complained")) {
        const { getPool } = await import("./db/client.mjs");
        const pool = getPool();
        await pool.query(
          `UPDATE notification_deliveries
           SET status = CASE WHEN $2 = 'email.bounced' OR $2 = 'email.complained' THEN 'FAILED' ELSE status END,
               error_message = $2,
               updated_at = NOW()
           WHERE provider_message_id = $1 AND channel = 'email'`,
          [messageId, type]
        );
      }
      return sendJson(req, res, 200, { received: true });
    }

    if (req.method === "GET" && pathname === "/version") {
      return sendJson(req, res, 200, { releaseId: RELEASE_ID });
    }

    if (req.method === "GET" && pathname === "/rider/app-version") {
      const info = await fetchLatestRiderRelease();
      return sendJson(req, res, 200, info);
    }

    // --- Public Media Proxy (hides Supabase origin & works with private buckets) ---
    if ((req.method === "GET" || req.method === "HEAD") && pathname.startsWith("/media/")) {
      const remainder = pathname.slice("/media/".length);
      const slashIdx = remainder.indexOf("/");
      if (slashIdx <= 0 || remainder.indexOf("/", slashIdx + 1) !== -1) {
        return sendJson(req, res, 400, { error: "Invalid media path." });
      }
      const bucket = remainder.slice(0, slashIdx);
      const objectPath = remainder.slice(slashIdx + 1);
      if (!isValidMediaBucket(bucket) || !isValidMediaObjectPath(objectPath)) {
        return sendJson(req, res, 400, { error: "Invalid media bucket or filename." });
      }

      const supabaseUrl = resolveExplicitSupabaseOrigin();
      if (!supabaseUrl) {
        return sendJson(req, res, 503, { error: "Media storage is not configured." });
      }
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      const upstreamUrl = serviceKey
        ? `${supabaseUrl}/storage/v1/object/${bucket}/${encodeURIComponent(objectPath)}`
        : `${supabaseUrl}/storage/v1/object/public/${bucket}/${encodeURIComponent(objectPath)}`;
      const upstreamHeaders = {};
      if (serviceKey) {
        upstreamHeaders.Authorization = `Bearer ${serviceKey}`;
        upstreamHeaders.apikey = serviceKey;
      }
      const ifNoneMatch = req.headers["if-none-match"];
      if (ifNoneMatch) {
        upstreamHeaders["If-None-Match"] = String(ifNoneMatch);
      }

      const upstreamController = new AbortController();
      const timeoutHandle = setTimeout(() => {
        const timeoutErr = new Error("Media upstream request timed out.");
        timeoutErr.code = "MEDIA_TIMEOUT";
        upstreamController.abort(timeoutErr);
      }, 30_000);
      const onClientClose = () => {
        if (!res.writableEnded) upstreamController.abort();
      };
      res.once("close", onClientClose);

      let upstreamRes;
      try {
        try {
          upstreamRes = await fetch(upstreamUrl, {
            method: req.method === "HEAD" ? "HEAD" : "GET",
            headers: upstreamHeaders,
            signal: upstreamController.signal,
          });
        } catch (err) {
          if (res.destroyed || res.writableEnded) return;
          if (upstreamController.signal.reason?.code === "MEDIA_TIMEOUT" || err?.name === "TimeoutError") {
            return sendJson(req, res, 504, { error: "Media service timed out." });
          }
          return sendJson(req, res, 502, { error: "Media service temporarily unavailable." });
        }

        if (upstreamRes.status === 304) {
          await upstreamRes.body?.cancel().catch(() => {});
          res.writeHead(304, {
            "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
            "X-Content-Type-Options": "nosniff",
            "Cross-Origin-Resource-Policy": "cross-origin",
            ...(upstreamRes.headers.get("etag") ? { ETag: upstreamRes.headers.get("etag") } : {}),
          });
          res.end();
          return;
        }

        if (upstreamRes.status === 404 || upstreamRes.status === 400) {
          await upstreamRes.body?.cancel().catch(() => {});
          return sendJson(req, res, 404, { error: "Media object not found." });
        }
        if (!upstreamRes.ok) {
          await upstreamRes.body?.cancel().catch(() => {});
          return sendJson(req, res, 502, { error: "Failed to load media object." });
        }

        const ext = objectPath.split(".").pop()?.toLowerCase();
        const fallbackMime =
          ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/webp";
        const rawContentType = String(upstreamRes.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
        const safeContentType =
          rawContentType === "image/webp" || rawContentType === "image/png" || rawContentType === "image/jpeg"
            ? rawContentType
            : fallbackMime;

        const etag = upstreamRes.headers.get("etag");
        const contentLength = upstreamRes.headers.get("content-length");
        const responseHeaders = {
          "Content-Type": safeContentType,
          "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
          "X-Content-Type-Options": "nosniff",
          "Cross-Origin-Resource-Policy": "cross-origin",
          ...(etag ? { ETag: etag } : {}),
          ...(isSecureRequest(req)
            ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }
            : {}),
        };

        if (contentLength && /^\d+$/.test(contentLength)) {
          if (Number(contentLength) > MAX_MEDIA_PROXY_BYTES) {
            await upstreamRes.body?.cancel().catch(() => {});
            return sendJson(req, res, 413, { error: "Media object exceeds size limit." });
          }
          responseHeaders["Content-Length"] = contentLength;
        }

        if (req.method === "HEAD") {
          await upstreamRes.body?.cancel().catch(() => {});
          res.writeHead(200, responseHeaders);
          res.end();
          return;
        }

        if (!upstreamRes.body) {
          return sendJson(req, res, 502, { error: "Failed to load media object." });
        }

        const streamResult = await streamBoundedMediaResponse({
          upstreamBody: upstreamRes.body,
          res,
          headers: responseHeaders,
          maxBytes: MAX_MEDIA_PROXY_BYTES,
          idleTimeoutMs: 10_000,
          onAbort: () => upstreamController.abort(),
        });

        if (!streamResult.ok && !res.headersSent && !res.destroyed && !res.writableEnded) {
          if (streamResult.reason === "limit-exceeded") {
            return sendJson(req, res, 413, { error: "Media object exceeds size limit." });
          }
          if (streamResult.reason === "timeout") {
            return sendJson(req, res, 504, { error: "Media service timed out." });
          }
          return sendJson(req, res, 502, { error: "Failed to stream media object." });
        }
        return;
      } finally {
        clearTimeout(timeoutHandle);
        res.removeListener("close", onClientClose);
      }
    }

    // --- Authentication & One-Time Owner Setup (locks permanently once 1st owner exists) ---
    if (req.method === "GET" && pathname === "/auth/setup-status") {
      const exists = await hasAnyUser();
      return sendJson(req, res, 200, { needsSetup: !exists });
    }

    if (req.method === "POST" && pathname === "/auth/setup-owner") {
      const setupIp =
        String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
        req.socket.remoteAddress ||
        "unknown";
      const rl = await staffLoginLimiter.consume(`setup:${setupIp}`);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many setup attempts. Please wait and try again." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      if (name.length < 2 || name.length > 120 || !isValidEmail(email) || !isStrongPassword(password)) {
        return sendJson(req, res, 400, {
          error: "Valid name, email, and password (8–128 characters) are required.",
        });
      }

      const created = await bootstrapFirstOwner({
        id: `usr_${crypto.randomBytes(6).toString("hex")}`,
        name,
        email,
        passwordHash: hashPassword(password),
      });

      if (!created) {
        return sendJson(req, res, 409, {
          error: "Owner account is already configured. Please sign in.",
        });
      }

      const safeUser = {
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role,
        branchId: created.branchId,
      };

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = sha256(rawToken);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      await createSession({ userId: safeUser.id, tokenHash, expiresAt });

      await appendAuditLog({
        actor: safeUser,
        action: "OWNER_SETUP_COMPLETED",
        targetId: safeUser.id,
        details: email,
      });

      return sendJson(
        req,
        res,
        201,
        { user: safeUser, token: rawToken },
        { "Set-Cookie": buildCookieHeader(req, rawToken, SESSION_TTL_MS / 1000) }
      );
    }

    if (req.method === "POST" && pathname === "/auth/login") {
      const clientIp =
        String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
        req.socket.remoteAddress ||
        "unknown";

      const rl = await staffLoginLimiter.consume(clientIp);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          {
            error: "Too many sign-in attempts. Please wait 15 minutes and try again.",
          },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const user = await findUserByEmail(email);

      if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
        await appendAuditLog({
          actor: { email },
          action: "LOGIN_FAILED",
          details: `IP ${clientIp}`,
        });
        return sendJson(req, res, 401, {
          error: "Invalid email or password.",
        });
      }

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = sha256(rawToken);
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      await createSession({ userId: user.id, tokenHash, expiresAt });
      await staffLoginLimiter.reset(clientIp);

      const memberships = (await listUserMemberships(user.id))
        .filter((m) => m.status === "active")
        .map((m) => ({
          id: m.id,
          branchId: m.branchId,
          role: m.role,
          status: m.status,
          extraPermissions: Array.isArray(m.extraPermissions) ? m.extraPermissions : [],
        }));
      const safeUser = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        branchId: user.role === "owner" ? null : memberships[0]?.branchId ?? null,
        memberships,
      };
      await appendAuditLog({
        actor: safeUser,
        action: "LOGIN_SUCCESS",
      });

      return sendJson(
        req,
        res,
        200,
        { user: safeUser, token: rawToken },
        { "Set-Cookie": buildCookieHeader(req, rawToken, SESSION_TTL_MS / 1000) }
      );
    }

    if (req.method === "POST" && pathname === "/auth/logout") {
      const auth = await authenticateRequest(req);
      const rawToken = extractSessionToken(req);
      if (rawToken) {
        await deleteSessionByHash(sha256(rawToken));
      }
      if (auth?.user) {
        await appendAuditLog({
          actor: auth.user,
          action: "LOGOUT",
          targetId: auth.user.id,
        });
      }
      return sendJson(
        req,
        res,
        200,
        { ok: true },
        { "Set-Cookie": buildCookieHeader(req, "", 0) }
      );
    }

    if (req.method === "GET" && pathname === "/auth/me") {
      const auth = await authenticateRequest(req);
      if (!auth) {
        return sendJson(req, res, 401, {
          error: "Your session has expired. Please sign in again.",
        });
      }
      const memberships = (await listUserMemberships(auth.user.id))
        .filter((m) => m.status === "active")
        .map((m) => ({
          id: m.id,
          branchId: m.branchId,
          role: m.role,
          status: m.status,
          extraPermissions: Array.isArray(m.extraPermissions) ? m.extraPermissions : [],
        }));
      const safeUser = {
        ...auth.user,
        branchId: auth.user.role === "owner" ? null : memberships[0]?.branchId ?? null,
        memberships,
      };
      return sendJson(req, res, 200, { user: safeUser });
    }

    if (req.method === "PATCH" && pathname === "/auth/me") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      if (name.length < 2) {
        return sendJson(req, res, 400, { error: "Name must be at least 2 characters." });
      }
      const genderCheck = normalizeOptionalGender(body.gender);
      if (!genderCheck.ok) {
        return sendJson(req, res, genderCheck.status, { code: genderCheck.code, error: genderCheck.error });
      }
      const updated = await updateUserProfile(auth.user.id, name, genderCheck.value);
      if (!updated) return sendJson(req, res, 404, { error: "User not found." });
      const safeUser = {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        branchId: updated.branchId,
        gender: updated.gender ?? null,
      };
      await appendAuditLog({
        actor: safeUser,
        action: "ACCOUNT_PROFILE_UPDATED",
        targetId: safeUser.id,
        details: safeUser.name,
      });
      return sendJson(req, res, 200, { user: safeUser });
    }

    if (req.method === "POST" && pathname === "/auth/change-password") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      const revokeOthers = body.revokeOtherSessions !== false;

      if (newPassword.length < 8) {
        return sendJson(req, res, 400, {
          error: "New password must be at least 8 characters.",
        });
      }
      const userRecord = await findUserByEmail(auth.user.email);
      if (!userRecord || !verifyPassword(currentPassword, userRecord.passwordHash)) {
        return sendJson(req, res, 401, { error: "Current password is incorrect." });
      }
      const ok = await updateUserPassword(auth.user.id, hashPassword(newPassword));
      if (!ok) return sendJson(req, res, 500, { error: "Could not update password." });

      if (revokeOthers) {
        await deleteOtherUserSessions(auth.user.id, auth.tokenHash);
      }
      await appendAuditLog({
        actor: auth.user,
        action: "ACCOUNT_PASSWORD_CHANGED",
        targetId: auth.user.id,
      });
      return sendJson(req, res, 200, {
        ok: true,
        sessionsRevoked: revokeOthers,
      });
    }

    if (req.method === "GET" && pathname === "/auth/sessions") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      const sessions = await listUserSessions(auth.user.id, auth.tokenHash);
      return sendJson(req, res, 200, { sessions });
    }

    if (req.method === "POST" && pathname === "/auth/revoke-other-sessions") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      await deleteOtherUserSessions(auth.user.id, auth.tokenHash);
      await appendAuditLog({
        actor: auth.user,
        action: "SESSIONS_REVOKED",
        targetId: auth.user.id,
      });
      const sessions = await listUserSessions(auth.user.id, auth.tokenHash);
      return sendJson(req, res, 200, { sessions });
    }

    if (req.method === "GET" && pathname === "/auth/activity") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      const logs = await listUserActivity(auth.user.id, auth.user.email);
      return sendJson(req, res, 200, { logs });
    }

    // --- Public Storefront & Catalog ---
    if (req.method === "GET" && pathname === "/store/version") {
      const since = url.searchParams.get("since") || null;
      const versionInfo = since
        ? await getStoreVersionInfo({ since })
        : await publicCache.getOrSet(
            "storeVersion",
            "default",
            () => getStoreVersionInfo({ since: null }),
            { ttlSeconds: DOMAIN_TTL_SECONDS.storeVersion }
          );
      return sendJson(
        req,
        res,
        200,
        versionInfo,
        { "Cache-Control": "no-store, no-cache, must-revalidate" }
      );
    }

    if (req.method === "GET" && pathname === "/menu/items") {
      const rawIds = url.searchParams.get("ids") || "";
      const ids = [...new Set(rawIds.split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 50);
      if (ids.length === 0) {
        return sendJson(req, res, 200, { items: [], updatedAt: await getStoreVersion() });
      }
      const [requestedItems, store] = await Promise.all([
        getMenuItemsByIds(ids),
        getStore(),
      ]);
      const participating = filterV1ParticipatingBranches(store.branches || []);
      const overridesByBranch = new Map();
      await Promise.all(
        participating.map(async (b) => {
          overridesByBranch.set(b.id, await loadBranchOverridesCached(b.id));
        })
      );
      const unifiedItems = buildUnifiedCustomerMenu({
        menu: requestedItems,
        participatingBranches: participating,
        overridesByBranch,
        resolveEffectiveItem,
        formatMenuItemRate,
      });
      const rawActiveOffers = Array.isArray(store._rawActiveOffers)
        ? store._rawActiveOffers
        : [];
      const items = filterV1RestaurantMenu(unifiedItems).map((item) => {
        const activeOffer = resolveBestProductOffer({
          item,
          offers: rawActiveOffers,
        });
        const { activeOffer: _oldOffer, ...rest } = item;
        return {
          ...rest,
          rateLabel: formatMenuItemRate(rest),
          ...(activeOffer ? { activeOffer } : {}),
        };
      });
      const returnedIds = new Set(items.map((item) => item.id));
      const removedIds = ids.filter((id) => !returnedIds.has(id));
      return sendJson(
        req,
        res,
        200,
        { items, removedIds, updatedAt: await getStoreVersion() },
        { "Cache-Control": "no-store, no-cache, must-revalidate" }
      );
    }

    const resolveBranchScopedMenu = async (store, rawBranchParam) => {
      const requested = String(rawBranchParam || "").trim();
      const participating = filterV1ParticipatingBranches(store.branches || []);
      if (!requested) {
        // Unified customer catalogue across all active V1 participating branches
        const overridesByBranch = new Map();
        await Promise.all(
          participating.map(async (b) => {
            overridesByBranch.set(b.id, await loadBranchOverridesCached(b.id));
          })
        );
        const unifiedMenu = buildUnifiedCustomerMenu({
          menu: store.menu || [],
          participatingBranches: participating,
          overridesByBranch,
          resolveEffectiveItem,
          formatMenuItemRate,
        });
        return { branch: null, menu: unifiedMenu };
      }
      const branch = (store.branches || []).find(
        (b) => b.id === requested || b.slug === requested
      );
      if (!branch) {
        return { notFound: true };
      }
      if (!isV1ParticipatingBranch(branch.id)) {
        return { excluded: true };
      }
      const { itemOverridesById, variantOverridesById } = await loadBranchOverrides(branch.id);
      const effectiveMenu = (store.menu || [])
        .map((item) =>
          resolveEffectiveItem({
            item,
            itemOverride: itemOverridesById.get(item.id) ?? null,
            variantOverridesById,
          })
        )
        .filter((item) => item.visible !== false);
      return { branch, menu: effectiveMenu };
    };

    if (req.method === "GET" && pathname === "/store") {
      const branchParam =
        url.searchParams.get("branchId") || url.searchParams.get("branch") || "";
      if (!branchParam) {
        const publicPayload = await publicCache.getOrSet(
          "storePublic",
          "default",
          async () => {
            const store = await getStore();
            const scoped = await resolveBranchScopedMenu(store, "");
            const rawActiveOffers = Array.isArray(store._rawActiveOffers)
              ? store._rawActiveOffers
              : [];
            const menu = filterV1RestaurantMenu(scoped.menu).map((item) => {
              const activeOffer = resolveBestProductOffer({
                item,
                offers: rawActiveOffers,
              });
              const { activeOffer: _oldOffer, ...rest } = item;
              return {
                ...rest,
                rateLabel: formatMenuItemRate(rest),
                ...(activeOffer ? { activeOffer } : {}),
              };
            });
            const categories = filterV1RestaurantCategories(store.categories);
            const { _rawActiveOffers: _internalOffers, ...publicStore } = store;
            return {
              ...publicStore,
              categories,
              branches: filterV1ParticipatingBranches(store.branches || []),
              menu,
            };
          },
          { ttlSeconds: DOMAIN_TTL_SECONDS.storePublic, hotKey: true }
        );
        const liveBranches = (publicPayload.branches || []).map((b) => ({
          ...b,
          liveStatus: getBranchLiveStatus(b),
        }));
        return sendJson(
          req,
          res,
          200,
          { ...publicPayload, branches: liveBranches },
          { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" }
        );
      }

      const store = await getFreshStore();
      const scoped = await resolveBranchScopedMenu(store, branchParam);
      if (scoped.excluded) {
        return sendJson(req, res, 409, {
          code: "BRANCH_EXCLUDED_V1",
          error: "This branch is not participating in MFC V1.",
        });
      }
      if (scoped.notFound) {
        return sendJson(req, res, 404, {
          code: "BRANCH_NOT_FOUND",
          error: "Branch not found.",
        });
      }
      const branches = filterV1ParticipatingBranches(store.branches || []).map((b) => ({
        ...b,
        liveStatus: getBranchLiveStatus(b),
      }));
      const rawActiveOffers = Array.isArray(store._rawActiveOffers)
        ? store._rawActiveOffers
        : [];
      const menu = scoped.menu.map((item) => {
        const activeOffer = resolveBestProductOffer({
          item,
          offers: rawActiveOffers,
        });
        const { activeOffer: _oldOffer, ...rest } = item;
        return {
          ...rest,
          rateLabel: formatMenuItemRate(rest),
          ...(activeOffer ? { activeOffer } : {}),
        };
      });
      const { _rawActiveOffers: _internalOffers, ...publicStore } = store;
      return sendJson(
        req,
        res,
        200,
        {
          ...publicStore,
          categories: store.categories,
          branchId: scoped.branch.id,
          branches,
          menu,
        },
        { "Cache-Control": "no-store, no-cache, must-revalidate" }
      );
    }

    if (req.method === "GET" && pathname === "/menu") {
      const branchParam =
        url.searchParams.get("branchId") || url.searchParams.get("branch") || "";
      const parsedQuery = parseMenuApiQuery(url.searchParams);
      if (!parsedQuery.ok) {
        return sendJson(req, res, parsedQuery.status, {
          code: parsedQuery.code,
          error: parsedQuery.error,
        });
      }
      const qState = parsedQuery.value;

      if (!branchParam) {
        if (qState.category !== "all" && !isV1RestaurantCategory(qState.category)) {
          const store = await getStore();
          return sendJson(req, res, 400, {
            code: "INVALID_CATEGORY",
            error: "Requested category is unavailable or not found.",
            categories: filterV1RestaurantCategories(store.categories),
          });
        }
        const cacheKey = JSON.stringify({
          c: qState.category,
          cs: qState.categories,
          ids: qState.ids,
          q: qState.q.toLowerCase(),
          s: qState.sort,
          d: qState.diet,
          a: qState.availability,
          min: qState.minPrice,
          max: qState.maxPrice,
          o: qState.offer,
          f: qState.floor,
          p: qState.page,
          l: qState.limit,
        });
        const result = await publicCache.getOrSet(
          "menuList",
          cacheKey,
          async () => {
            const store = await getStore();
            const allowedCategories = filterV1RestaurantCategories(store.categories);
            const allowedCatSet = new Set(allowedCategories.map((c) => c.id));
            if (
              qState.category !== "all" &&
              (!isV1RestaurantCategory(qState.category) || !allowedCatSet.has(qState.category))
            ) {
              return {
                ok: false,
                status: 400,
                code: "INVALID_CATEGORY",
                error: "Requested category is unavailable or not found.",
                categories: allowedCategories,
              };
            }
            const scoped = await resolveBranchScopedMenu(store, "");
            const rawActiveOffers = Array.isArray(store._rawActiveOffers)
              ? store._rawActiveOffers
              : [];
            let items = filterV1RestaurantMenu(scoped.menu).map((item) => {
              const activeOffer = resolveBestProductOffer({
                item,
                offers: rawActiveOffers,
              });
              const { activeOffer: _oldOffer, ...rest } = item;
              return activeOffer ? { ...rest, activeOffer } : rest;
            });
            if (qState.ids.length > 0) {
              const idFilter = new Set(qState.ids);
              items = items.filter((i) => idFilter.has(String(i.id || "").toLowerCase()));
            } else if (qState.categories.length > 0) {
              const catFilter = new Set(
                qState.categories.filter(
                  (cid) => isV1RestaurantCategory(cid) && allowedCatSet.has(cid)
                )
              );
              items = items.filter((i) => catFilter.has(i.category));
            } else if (qState.category !== "all") {
              items = items.filter((i) => i.category === qState.category);
            }
            const dbDiet = dietParamToDbValue(qState.diet);
            if (dbDiet) items = items.filter((i) => i.dietary === dbDiet);
            if (qState.floor) items = items.filter((i) => i.floor === qState.floor);
            if (qState.availability === "available") items = items.filter((i) => i.available);
            if (qState.q) {
              const lowerQ = qState.q.toLowerCase();
              items = items.filter(
                (i) =>
                  String(i.name || "").toLowerCase().includes(lowerQ) ||
                  String(i.description || "").toLowerCase().includes(lowerQ) ||
                  String(i.note || "").toLowerCase().includes(lowerQ)
              );
            }
            if (qState.minPrice !== null) {
              items = items.filter((i) => {
                const effective =
                  i.activeOffer && i.activeOffer.discountInr > 0
                    ? i.activeOffer.sellingPrice
                    : i.rate;
                return typeof effective === "number" && effective >= qState.minPrice;
              });
            }
            if (qState.maxPrice !== null) {
              items = items.filter((i) => {
                const effective =
                  i.activeOffer && i.activeOffer.discountInr > 0
                    ? i.activeOffer.sellingPrice
                    : i.rate;
                return typeof effective === "number" && effective <= qState.maxPrice;
              });
            }
            if (qState.offer) {
              items = items.filter((i) => Boolean(i.activeOffer && i.activeOffer.discountInr > 0));
            }
            const sorted = sortMenuItems(items, qState.sort);
            const total = sorted.length;
            const totalPages = total === 0 ? 0 : Math.ceil(total / qState.limit);
            const start = (qState.page - 1) * qState.limit;
            const paged = sorted.slice(start, start + qState.limit);
            return {
              ok: true,
              categories: allowedCategories,
              items: paged,
              pagination: {
                page: qState.page,
                limit: qState.limit,
                total,
                totalPages,
              },
              updatedAt: store.updatedAt,
            };
          },
          {
            ttlSeconds: DOMAIN_TTL_SECONDS.menuList,
            hotKey:
              qState.category === "all" &&
              qState.categories.length === 0 &&
              qState.ids.length === 0 &&
              !qState.q,
          }
        );
        if (!result.ok) {
          return sendJson(req, res, result.status || 400, {
            code: result.code || "INVALID_CATEGORY",
            error: result.error || "Invalid category.",
            categories: result.categories || [],
          });
        }

        return sendJson(
          req,
          res,
          200,
          {
            categories: result.categories,
            items: result.items.map((item) => ({
              ...item,
              rateLabel: formatMenuItemRate(item),
            })),
            pagination: result.pagination,
            appliedFilters: {
              category: qState.category,
              categories: qState.categories,
              ids: qState.ids,
              q: qState.q,
              sort: qState.sort,
              diet: qState.diet,
              availability: qState.availability,
              minPrice: qState.minPrice,
              maxPrice: qState.maxPrice,
              offer: qState.offer,
            },
            updatedAt: result.updatedAt,
          },
          { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" }
        );
      }

      const store = await getFreshStore();
      const scoped = await resolveBranchScopedMenu(store, branchParam);
      if (scoped.excluded) {
        return sendJson(req, res, 409, {
          code: "BRANCH_EXCLUDED_V1",
          error: "This branch is not participating in MFC V1.",
        });
      }
      if (scoped.notFound) {
        return sendJson(req, res, 404, {
          code: "BRANCH_NOT_FOUND",
          error: "Branch not found.",
        });
      }
      const allowedCategories = filterV1RestaurantCategories(store.categories);
      const allowedCatSet = new Set(allowedCategories.map((c) => c.id));
      if (qState.category !== "all" && (!isV1RestaurantCategory(qState.category) || !allowedCatSet.has(qState.category))) {
        return sendJson(req, res, 400, {
          code: "INVALID_CATEGORY",
          error: "Requested category is unavailable or not found.",
          categories: allowedCategories,
        });
      }
      let items = filterV1RestaurantMenu(scoped.menu);
      if (qState.ids.length > 0) {
        const idFilter = new Set(qState.ids);
        items = items.filter((i) => idFilter.has(String(i.id || "").toLowerCase()));
      } else if (qState.categories.length > 0) {
        const catFilter = new Set(
          qState.categories.filter(
            (cid) => isV1RestaurantCategory(cid) && allowedCatSet.has(cid)
          )
        );
        items = items.filter((i) => catFilter.has(i.category));
      } else if (qState.category !== "all") {
        items = items.filter((i) => i.category === qState.category);
      }
      const dbDiet = dietParamToDbValue(qState.diet);
      if (dbDiet) items = items.filter((i) => i.dietary === dbDiet);
      if (qState.floor) items = items.filter((i) => i.floor === qState.floor);
      if (qState.availability === "available") items = items.filter((i) => i.available);
      if (qState.q) {
        const lowerQ = qState.q.toLowerCase();
        items = items.filter(
          (i) =>
            String(i.name || "").toLowerCase().includes(lowerQ) ||
            String(i.description || "").toLowerCase().includes(lowerQ) ||
            String(i.note || "").toLowerCase().includes(lowerQ)
        );
      }
      if (qState.minPrice !== null) {
        items = items.filter((i) => typeof i.rate === "number" && i.rate >= qState.minPrice);
      }
      if (qState.maxPrice !== null) {
        items = items.filter((i) => typeof i.rate === "number" && i.rate <= qState.maxPrice);
      }
      if (qState.offer) {
        items = items.filter((i) => Boolean(i.activeOffer && i.activeOffer.discountInr > 0));
      }
      const sorted = sortMenuItems(items, qState.sort);
      const total = sorted.length;
      const totalPages = total === 0 ? 0 : Math.ceil(total / qState.limit);
      const start = (qState.page - 1) * qState.limit;
      const paged = qState.hasExplicitPagination
        ? sorted.slice(start, start + qState.limit)
        : sorted;

      return sendJson(
        req,
        res,
        200,
        {
          branchId: scoped.branch.id,
          categories: allowedCategories,
          items: paged.map((item) => ({
            ...item,
            rateLabel: formatMenuItemRate(item),
          })),
          pagination: {
            page: qState.page,
            limit: qState.limit,
            total,
            totalPages,
          },
          appliedFilters: {
            category: qState.category,
            categories: qState.categories,
            ids: qState.ids,
            q: qState.q,
            sort: qState.sort,
            diet: qState.diet,
            availability: qState.availability,
            minPrice: qState.minPrice,
            maxPrice: qState.maxPrice,
            offer: qState.offer,
          },
          updatedAt: store.updatedAt,
        },
        { "Cache-Control": "no-store, no-cache, must-revalidate" }
      );
    }

    if (req.method === "GET" && pathname === "/reviews") {
      const rawLimit = Number(url.searchParams.get("limit"));
      const limit = Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.max(1, Math.min(50, Math.floor(rawLimit)))
        : 12;
      const rawPage = Number(url.searchParams.get("page"));
      const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
      const data = await publicCache.getOrSet(
        "reviews",
        "public",
        () => listPublicReviews({ limit: 100 }),
        { ttlSeconds: DOMAIN_TTL_SECONDS.reviews }
      );
      const allReviews = Array.isArray(data?.reviews) ? data.reviews : [];
      const paged = paginateList(allReviews, { page, limit });
      const total = Number(data?.summary?.totalReviews ?? allReviews.length);
      return sendJson(
        req,
        res,
        200,
        {
          summary: data?.summary ?? {
            averageRating: null,
            totalReviews: 0,
            distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
            percentages: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
          },
          reviews: paged.items,
          pagination: {
            ...paged.pagination,
            total: Math.max(total, paged.pagination.total),
          },
        },
        {
          "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
        }
      );
    }

    // --- Public Food Gallery (verified MFC-owned photographs only) ---
    if (req.method === "GET" && pathname === "/gallery") {
      const rawLimit = Number(url.searchParams.get("limit"));
      const limit = Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.max(1, Math.min(60, Math.floor(rawLimit)))
        : 60;
      const images = await publicCache.getOrSet(
        "gallery",
        "all",
        () => listPublicGalleryImages({ limit: 60 }),
        { ttlSeconds: DOMAIN_TTL_SECONDS.gallery, hotKey: true }
      );
      return sendJson(
        req,
        res,
        200,
        { images: Array.isArray(images) ? images.slice(0, limit) : [] },
        { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" }
      );
    }

    // --- Public Offers & Promotions ---
    if (req.method === "GET" && pathname === "/offers") {
      const active = await publicCache.getOrSet(
        "offers",
        "active",
        async () => (await listActiveOffers()).map(sanitizeOfferForPublic).filter(Boolean),
        { ttlSeconds: DOMAIN_TTL_SECONDS.offers, hotKey: true }
      );
      const bannerOnly = url.searchParams.get("banner") === "true";
      const list = Array.isArray(active) ? active : [];
      const filtered = bannerOnly ? list.filter((o) => o.showBanner) : list;
      return sendJson(
        req,
        res,
        200,
        { offers: filtered },
        { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" }
      );
    }

    if (req.method === "POST" && pathname === "/offers/eligible") {
      const body = await readBody(req);
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return sendJson(req, res, 200, { offers: [] });
      }
      const store = await getFreshStore();
      const menuById = new Map((store.menu || []).map((m) => [m.id, m]));
      const participating = filterV1ParticipatingBranches(store.branches || []);
      const rankedBranches = rankParticipatingBranches({
        participatingBranches: participating,
        preferredBranchId:
          typeof body.branchId === "string" && body.branchId.trim()
            ? body.branchId.trim()
            : null,
        location: body.location || null,
      });
      const overridesCache = new Map();
      await Promise.all(
        rankedBranches.map(async (b) => {
          overridesCache.set(b.id, await loadBranchOverrides(b.id));
        })
      );
      const alloc = allocateUnifiedCartLines({
        rawItems,
        storeMenu: store.menu,
        rankedBranches,
        overridesByBranch: overridesCache,
        resolveEffectiveLinePrice,
        formatMenuItemRate,
      });
      if (!alloc.ok || alloc.unavailableItems.length > 0) {
        return sendJson(req, res, 200, { offers: [] });
      }
      const offerLines = alloc.lines.map((l) => ({
        ...l,
        categoryId: menuById.get(l.productId)?.category ?? null,
      }));
      const branchIds = [...new Set(alloc.lines.map((l) => l.branchId))];
      const customerSession = await readCustomerAuth(req);
      const eligible = await listEligibleCartOffers({
        lines: offerLines,
        branchIds,
        customerId: customerSession?.customer?.id ?? null,
        customerPhone: typeof body.customerPhone === "string" ? body.customerPhone : null,
      });
      return sendJson(
        req,
        res,
        200,
        {
          offers: eligible.map((entry) => ({
            ...sanitizeOfferForPublic(entry.offer),
            discountAmountInr: entry.discountInr,
            payableTotalInr: entry.payableTotalInr,
          })),
        },
        { "Cache-Control": "no-store" }
      );
    }

    if (req.method === "POST" && pathname === "/offers/validate") {
      const body = await readBody(req);
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return sendJson(req, res, 400, {
          code: "CART_EMPTY",
          error: "Add items to your cart before applying a coupon.",
        });
      }
      const couponCode = normalizeCouponCode(body.couponCode);
      const store = await getFreshStore();
      const menuById = new Map((store.menu || []).map((m) => [m.id, m]));
      const participating = filterV1ParticipatingBranches(store.branches || []);
      const rankedBranches = rankParticipatingBranches({
        participatingBranches: participating,
        preferredBranchId:
          typeof body.branchId === "string" && body.branchId.trim()
            ? body.branchId.trim()
            : null,
        location: body.location || null,
      });
      const overridesCache = new Map();
      await Promise.all(
        rankedBranches.map(async (b) => {
          overridesCache.set(b.id, await loadBranchOverrides(b.id));
        })
      );
      const alloc = allocateUnifiedCartLines({
        rawItems,
        storeMenu: store.menu,
        rankedBranches,
        overridesByBranch: overridesCache,
        resolveEffectiveLinePrice,
        formatMenuItemRate,
      });
      if (!alloc.ok) {
        return sendJson(req, res, alloc.status, {
          ...(alloc.code ? { code: alloc.code } : {}),
          error: alloc.error,
        });
      }
      if (alloc.unavailableItems.length > 0) {
        return sendJson(req, res, 409, {
          code: "ITEM_UNAVAILABLE",
          error: `Unavailable item(s): ${alloc.unavailableItems.join(", ")}.`,
        });
      }
      const offerLines = alloc.lines.map((l) => ({
        ...l,
        categoryId: menuById.get(l.productId)?.category ?? null,
      }));
      const branchIds = [...new Set(alloc.lines.map((l) => l.branchId))];
      const customerSession = await readCustomerAuth(req);
      const preview = await previewCartOffer({
        couponCode,
        lines: offerLines,
        branchIds,
        customerId: customerSession?.customer?.id ?? null,
        customerPhone: typeof body.customerPhone === "string" ? body.customerPhone : null,
      });
      if (!preview.ok) {
        return sendJson(req, res, preview.status, {
          valid: false,
          code: preview.code,
          error: preview.error,
        });
      }
      if (!preview.applied) {
        return sendJson(req, res, 200, {
          valid: true,
          applied: false,
          originalSubtotalInr: alloc.knownSubtotal,
          discountAmountInr: 0,
          payableTotalInr: alloc.knownSubtotal,
          offer: null,
        });
      }
      return sendJson(req, res, 200, {
        valid: true,
        applied: true,
        originalSubtotalInr: preview.applied.originalSubtotalInr,
        discountAmountInr: preview.applied.discountInr,
        payableTotalInr: preview.applied.payableTotalInr,
        offer: sanitizeOfferForPublic(preview.applied.offer),
      });
    }

    if (req.method === "GET" && pathname === "/branches") {
      const dir = await publicCache.getOrSet(
        "branchDirectory",
        "all",
        async () => {
          const store = await getStore();
          return {
            branches: filterV1ParticipatingBranches(store.branches || []),
            updatedAt: store.updatedAt,
          };
        },
        { ttlSeconds: DOMAIN_TTL_SECONDS.branchDirectory, hotKey: true }
      );
      const branches = (Array.isArray(dir?.branches) ? dir.branches : []).map((b) => ({
        ...b,
        liveStatus: getBranchLiveStatus(b),
      }));
      return sendJson(
        req,
        res,
        200,
        { branches, updatedAt: dir?.updatedAt },
        { "Cache-Control": "public, max-age=0, s-maxage=15, stale-while-revalidate=30" }
      );
    }

    // --- Public Maps Geocoding & Autosuggest (Mappls server-side with OSM fallback) ---
    if (req.method === "GET" && pathname === "/maps/search") {
      const rl = await mapsSearchLimiter.consume(getClientIp());
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many search requests. Please wait a moment." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const query = String(url.searchParams.get("q") || "").trim();
      if (query.length < 2) {
        return sendJson(req, res, 200, { provider: "none", results: [] });
      }
      const rawLat = url.searchParams.get("lat");
      const rawLng = url.searchParams.get("lng");
      const lat = rawLat !== null && rawLat !== "" ? Number(rawLat) : null;
      const lng = rawLng !== null && rawLng !== "" ? Number(rawLng) : null;
      const payload = await mapplsService.searchPlaces({ query, lat, lng });
      return sendJson(
        req,
        res,
        200,
        payload,
        { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" }
      );
    }

    if (req.method === "GET" && pathname === "/maps/reverse-geocode") {
      const rl = await mapsGeocodeLimiter.consume(getClientIp());
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many location lookups. Please wait a moment." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const rawLat = url.searchParams.get("lat");
      const rawLng = url.searchParams.get("lng");
      const lat = rawLat !== null && rawLat !== "" ? Number(rawLat) : NaN;
      const lng = rawLng !== null && rawLng !== "" ? Number(rawLng) : NaN;
      const payload = await mapplsService.reverseGeocode({ lat, lng });
      if (!payload) {
        return sendJson(req, res, 400, { error: "Valid lat and lng query parameters are required." });
      }
      return sendJson(
        req,
        res,
        200,
        payload,
        { "Cache-Control": "public, max-age=120, stale-while-revalidate=300" }
      );
    }

    // --- Public Location Resolution & Serviceability ---
    if (req.method === "POST" && pathname === "/location/resolve") {
      const body = await readBody(req);
      const store = await getStore();
      const source = normalizeLocationSource(body.source);
      const pin = typeof body.pin === "string" ? body.pin.trim() : "";
      const locality = typeof body.locality === "string" ? body.locality.trim() : "";
      const address = typeof body.address === "string" ? body.address.trim() : "";
      const lat =
        typeof body.lat === "number" && Number.isFinite(body.lat)
          ? body.lat
          : undefined;
      const lng =
        typeof body.lng === "number" && Number.isFinite(body.lng)
          ? body.lng
          : undefined;
      const fulfillmentMode = body.fulfillmentMode === "pickup" ? "pickup" : "delivery";

      if (pin && !/^\d{6}$/.test(pin)) {
        return sendJson(req, res, 400, {
          error: "Enter a valid 6-digit PIN code.",
        });
      }

      const resolved = resolveFulfillment({
        branches: store.branches,
        menu: store.menu,
        location: { pin, lat, lng, source },
        fulfillmentMode,
        items: Array.isArray(body.items) ? body.items : [],
        rules: store.fulfillmentRules,
      });

      const label =
        locality ||
        (address ? address.split(",")[0].trim() : "") ||
        (pin ? `PIN ${pin}` : "") ||
        (lat !== undefined && lng !== undefined ? "Current Location" : "");

      return sendJson(req, res, 200, {
        label,
        address,
        pin,
        lat: lat ?? null,
        lng: lng ?? null,
        source,
        verified: isVerifiedDestinationSource(source),
        serviceable: resolved.serviceable,
        serviceability: resolved.serviceability,
        cod: resolved.cod,
        message: resolved.reason || (resolved.serviceable ? "Location is serviceable." : null),
      });
    }

    // --- Public Dine-In Table & Active Session Lookup (Non-PII, read-only) ---
    const publicTableSessionMatch = pathname.match(
      /^\/branches\/([^/]+)\/tables\/([^/]+)\/session$/
    );
    if (req.method === "GET" && publicTableSessionMatch) {
      const branchCode = decodeURIComponent(publicTableSessionMatch[1]).trim();
      const tableCode = decodeURIComponent(publicTableSessionMatch[2]).trim();
      if (
        !branchCode ||
        branchCode.length > 80 ||
        !tableCode ||
        tableCode.length > 32
      ) {
        return sendJson(req, res, 400, {
          error: "Valid branchCode and tableCode are required.",
        });
      }
      const resolved = await resolveActiveDineInTable({
        branchIdentifier: branchCode,
        tableCode,
      });
      if (!resolved) {
        return sendJson(req, res, 404, {
          code: "TABLE_NOT_FOUND",
          error: "Dining table not found for this branch.",
        });
      }
      if (!isV1ParticipatingBranch(resolved.branchId)) {
        return sendJson(req, res, 409, {
          code: "BRANCH_EXCLUDED_V1",
          error: "This branch is not participating in MFC V1 dine-in ordering.",
        });
      }
      return sendJson(req, res, 200, resolved, {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      });
    }

    // --- Public Server-Authoritative Orders ---
    if (req.method === "POST" && pathname === "/orders/quote") {
      const body = await readBody(req);
      // Always bypass cache so prices and branch availability are authoritative from PostgreSQL
      const store = await getFreshStore();
      const requestedFulfillment =
        body.fulfillment === "delivery"
          ? "delivery"
          : body.fulfillment === "dine_in"
            ? "dine_in"
            : "pickup";
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return sendJson(req, res, 400, { error: "Your cart is empty." });
      }

      let branch = null;
      if (typeof body.branchId === "string" && body.branchId.trim()) {
        const reqBranchId = body.branchId.trim();
        branch = store.branches.find((b) => b.id === reqBranchId) ?? null;
        if (!branch) {
          return sendJson(req, res, 400, { error: "Please select a valid branch." });
        }
        if (!isV1ParticipatingBranch(branch.id)) {
          return sendJson(req, res, 409, {
            code: "BRANCH_EXCLUDED_V1",
            error: "This branch is excluded from MFC V1 ordering.",
          });
        }
        if (branch.active === false) {
          return sendJson(req, res, 409, {
            code: "BRANCH_INACTIVE",
            error: "This branch is currently not accepting orders.",
          });
        }
      } else if (requestedFulfillment === "dine_in") {
        return sendJson(req, res, 400, {
          code: "BRANCH_REQUIRED_FOR_DINE_IN",
          error: "Please scan a valid table QR code for dine-in orders.",
        });
      } else {
        const routed = resolveFulfillment({
          branches: store.branches,
          menu: store.menu,
          location: body.location || {
            pin: body.pin,
            lat: body.lat,
            lng: body.lng,
            source: body.locationSource || "user-address",
          },
          fulfillmentMode: requestedFulfillment,
          items: rawItems,
          rules: store.fulfillmentRules,
        });
        if (!routed.serviceable || !routed.assignedBranch) {
          return sendJson(req, res, 409, {
            error: routed.reason || "Order cannot be fulfilled at this location.",
            serviceability: routed.serviceability,
          });
        }
        branch = routed.assignedBranch;
      }

      // R001: Validate dine-in table/session eligibility during quote as well
      if (requestedFulfillment === "dine_in" && body.dineInSessionId) {
        const sid = String(body.dineInSessionId).trim();
        const tid =
          typeof body.tableId === "string" && body.tableId.trim()
            ? body.tableId.trim()
            : typeof body.dineInTableId === "string" && body.dineInTableId.trim()
              ? body.dineInTableId.trim()
              : null;
        const { table, session } = await loadDineInSessionForEligibility(sid);
        const eligibility = canPlaceDineInOrder({
          table,
          session,
          expectedBranchId: branch.id,
          expectedTableId: tid,
        });
        if (!eligibility.ok) {
          return sendJson(req, res, eligibility.status, {
            code: eligibility.code,
            error: eligibility.error,
          });
        }
      }

      const quoteOverridesCache = new Map();
      const getQuoteOverrides = async (bId) => {
        if (!quoteOverridesCache.has(bId)) {
          quoteOverridesCache.set(bId, await loadBranchOverrides(bId));
        }
        return quoteOverridesCache.get(bId);
      };
      const quoteLocation = body.location || {
        pin: body.pin,
        lat: body.lat,
        lng: body.lng,
        source: body.locationSource || "user-address",
      };
      const hasExplicitItemBranch = rawItems.some(
        (it) => typeof it?.branchId === "string" && it.branchId.trim()
      );
      let lines = [];
      let unavailableItems = [];
      let unavailableReasons = [];
      let knownSubtotal = 0;
      let hasUnlistedRates = false;

      if (!hasExplicitItemBranch && requestedFulfillment !== "dine_in") {
        const participating = filterV1ParticipatingBranches(store.branches || []);
        const rankedBranches = rankParticipatingBranches({
          participatingBranches: participating,
          preferredBranchId: branch.id,
          location: quoteLocation,
        });
        await Promise.all(rankedBranches.map((b) => getQuoteOverrides(b.id)));
        const alloc = allocateUnifiedCartLines({
          rawItems,
          storeMenu: store.menu,
          rankedBranches,
          overridesByBranch: quoteOverridesCache,
          resolveEffectiveLinePrice,
          formatMenuItemRate,
        });
        if (!alloc.ok) {
          return sendJson(req, res, alloc.status, {
            ...(alloc.code ? { code: alloc.code } : {}),
            error: alloc.error,
          });
        }
        lines = alloc.lines;
        unavailableItems = alloc.unavailableItems;
        unavailableReasons = alloc.unavailableReasons || [];
        knownSubtotal = alloc.knownSubtotal;
        hasUnlistedRates = alloc.hasUnlistedRates;
      } else {
        for (const reqItem of rawItems) {
          const qty = Number(reqItem?.quantity);
          if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
            return sendJson(req, res, 400, {
              error: "Every item quantity must be a whole number between 1 and 50.",
            });
          }
          const itemBranchId =
            typeof reqItem?.branchId === "string" && reqItem.branchId.trim()
              ? reqItem.branchId.trim()
              : branch.id;
          const itemBranch = store.branches.find((b) => b.id === itemBranchId);
          if (!itemBranch) {
            return sendJson(req, res, 400, { error: `Invalid branch '${itemBranchId}' for item.` });
          }
          if (!isV1ParticipatingBranch(itemBranch.id)) {
            return sendJson(req, res, 409, {
              code: "BRANCH_EXCLUDED_V1",
              error: "This branch is excluded from MFC V1 ordering.",
            });
          }
          if (itemBranch.active === false) {
            return sendJson(req, res, 409, {
              code: "BRANCH_INACTIVE",
              error: "Orders are temporarily unavailable for one or more selected items.",
            });
          }
          const menuItem = store.menu.find((m) => m.id === reqItem?.productId);
          if (!menuItem) {
            return sendJson(req, res, 400, {
              error: "One or more selected items are invalid.",
            });
          }
          const branchOverrides = await getQuoteOverrides(itemBranch.id);
          const priced = resolveEffectiveLinePrice({
            item: menuItem,
            itemOverride: branchOverrides.itemOverridesById.get(menuItem.id) ?? null,
            variantOverridesById: branchOverrides.variantOverridesById,
            packMultiplier: reqItem?.packMultiplier,
            quantity: qty,
          });
          if (!priced.ok) {
            if (priced.status === 409) {
              unavailableItems.push(menuItem.name);
              unavailableReasons.push({
                productId: menuItem.id,
                name: menuItem.name,
                code: priced.code || "ITEM_UNAVAILABLE",
                message: priced.error || `${menuItem.name} is currently unavailable.`,
              });
              continue;
            }
            return sendJson(req, res, priced.status, { error: priced.error });
          }
          const lineSubtotal =
            priced.unitRate !== null ? priced.unitRate * qty : null;
          if (lineSubtotal !== null) {
            knownSubtotal += lineSubtotal;
          } else {
            hasUnlistedRates = true;
          }
          lines.push({
            branchId: itemBranch.id,
            productId: menuItem.id,
            name: menuItem.name,
            quantity: qty,
            unitRate: priced.unitRate,
            unit: priced.unit,
            rateLabel:
              priced.unitRate !== null
                ? `₹${priced.unitRate} ${priced.unit}`
                : formatMenuItemRate(menuItem),
            priceSource: priced.priceSource,
            lineSubtotal,
          });
        }
      }

      const quoteCod =
        requestedFulfillment === "delivery"
          ? resolveFulfillment({
              branches: [branch],
              menu: store.menu,
              location: quoteLocation,
              fulfillmentMode: "delivery",
              items: rawItems,
              rules: store.fulfillmentRules,
            }).cod
          : null;

      // Authoritative offer/coupon preview against DB-priced quote lines
      const quoteCoupon = normalizeCouponCode(body.couponCode);
      const quoteMenuById = new Map((store.menu || []).map((m) => [m.id, m]));
      const quoteOfferLines = lines.map((l) => ({
        ...l,
        categoryId: quoteMenuById.get(l.productId)?.category ?? null,
      }));
      const quoteBranchIds = [...new Set(lines.map((l) => l.branchId))];
      const quoteCustomer = await readCustomerAuth(req);
      let discountAmountInr = 0;
      let appliedOffer = null;
      let offerError = null;
      if (lines.length > 0 && unavailableItems.length === 0) {
        const offerPreview = await previewCartOffer({
          couponCode: quoteCoupon,
          lines: quoteOfferLines,
          branchIds: quoteBranchIds,
          customerId: quoteCustomer?.customer?.id ?? null,
          customerPhone: typeof body.customerPhone === "string" ? body.customerPhone : null,
        });
        if (!offerPreview.ok) {
          offerError = { code: offerPreview.code, error: offerPreview.error };
        } else if (offerPreview.applied) {
          discountAmountInr = offerPreview.applied.discountInr;
          appliedOffer = sanitizeOfferForPublic(offerPreview.applied.offer);
        }
      }

      return sendJson(
        req,
        res,
        200,
        sanitizeQuoteForCustomer({
          valid: lines.length > 0 && unavailableItems.length === 0,
          branchId: branch.id,
          branchName: branch.shortName,
          fulfillment: requestedFulfillment,
          ...(quoteCod ? { cod: quoteCod } : {}),
          lines,
          unavailableItems,
          ...(unavailableReasons.length > 0 ? { unavailableReasons } : {}),
          knownSubtotal,
          originalSubtotalInr: knownSubtotal,
          discountAmountInr,
          payableTotalInr: Math.max(0, knownSubtotal - discountAmountInr),
          ...(appliedOffer ? { appliedOffer } : {}),
          ...(offerError ? { offerError } : {}),
          hasUnlistedRates,
        })
      );
    }

    if (req.method === "POST" && pathname === "/orders") {
      // ACC-001: Every new order (delivery, pickup, QR dine-in) requires an authenticated customer account.
      const customerSession = await readCustomerAuth(req);
      if (!customerSession?.customer?.id) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account to place an order.",
        });
      }
      const authenticatedCustomerId = customerSession.customer.id;

      const body = await readBody(req);
      const customerName = String(body.customerName || "").trim();
      const customerPhone = String(body.customerPhone || "").replace(/\s+/g, "");
      const fulfillment =
        body.fulfillment === "delivery"
          ? "delivery"
          : body.fulfillment === "dine_in"
            ? "dine_in"
            : "pickup";
      const dineInSessionId =
        fulfillment === "dine_in" && typeof body.dineInSessionId === "string"
          ? body.dineInSessionId.trim()
          : null;
      const dineInTableId =
        fulfillment === "dine_in"
          ? typeof body.tableId === "string" && body.tableId.trim()
            ? body.tableId.trim()
            : typeof body.dineInTableId === "string" && body.dineInTableId.trim()
              ? body.dineInTableId.trim()
              : null
          : null;
      const deliveryAddress = String(body.deliveryAddress || "").trim();
      const instructions = String(body.instructions || "").trim();

      if (fulfillment === "dine_in" && !dineInSessionId) {
        return sendJson(req, res, 400, {
          code: "DINE_IN_SESSION_REQUIRED",
          error: "A valid dine-in session ID is required for dine-in orders.",
        });
      }
      if (body.policyAccepted === false) {
        return sendJson(req, res, 422, {
          code: "POLICY_ACCEPTANCE_REQUIRED",
          error: "Please agree to the Terms & Conditions and policies before placing your order.",
        });
      }
      if (fulfillment === "dine_in" && !(typeof body.branchId === "string" && body.branchId.trim())) {
        return sendJson(req, res, 400, {
          code: "BRANCH_REQUIRED_FOR_DINE_IN",
          error: "A valid branch ID is required for dine-in orders.",
        });
      }

      if (customerName.length < 2) {
        return sendJson(req, res, 400, { error: "Please enter your full name." });
      }
      if (!/^(\+91)?[6-9]\d{9}$/.test(customerPhone)) {
        return sendJson(req, res, 400, {
          error: "Enter a valid 10-digit Indian mobile number.",
        });
      }
      if (fulfillment === "delivery" && deliveryAddress.length < 6) {
        return sendJson(req, res, 400, {
          error: "Please enter your delivery address.",
        });
      }

      // Always bypass cache so prices and branch availability are authoritative from PostgreSQL
      const store = await getFreshStore();
      const orderLocation = body.location || {
        pin: body.pin,
        lat: body.lat,
        lng: body.lng,
        source: body.locationSource || "user-address",
      };
      let branch = null;
      if (typeof body.branchId === "string" && body.branchId.trim()) {
        const reqBranchId = body.branchId.trim();
        branch = store.branches.find((b) => b.id === reqBranchId) ?? null;
        if (!branch) {
          return sendJson(req, res, 400, { error: "Please select a valid branch." });
        }
        if (!isV1ParticipatingBranch(branch.id)) {
          return sendJson(req, res, 409, {
            code: "BRANCH_EXCLUDED_V1",
            error: "This branch is excluded from MFC V1 ordering.",
          });
        }
        if (branch.active === false) {
          return sendJson(req, res, 409, {
            code: "BRANCH_INACTIVE",
            error: "This branch is currently not accepting orders.",
          });
        }
      } else {
        const routed = resolveFulfillment({
          branches: store.branches,
          menu: store.menu,
          location: orderLocation,
          fulfillmentMode: fulfillment,
          items: Array.isArray(body.items) ? body.items : [],
          rules: store.fulfillmentRules,
        });
        if (!routed.serviceable || !routed.assignedBranch) {
          return sendJson(req, res, 409, {
            error: routed.reason || "Order cannot be fulfilled at this location.",
            serviceability: routed.serviceability,
          });
        }
        branch = routed.assignedBranch;
      }

      // Enforce strict V1 branch allowlist on every line item before fulfillment/payment checks
      if (Array.isArray(body.items)) {
        for (const reqItem of body.items) {
          if (
            typeof reqItem?.branchId === "string" &&
            reqItem.branchId.trim() &&
            !isV1ParticipatingBranch(reqItem.branchId)
          ) {
            return sendJson(req, res, 409, {
              code: "BRANCH_EXCLUDED_V1",
              error: "This branch is excluded from MFC V1 ordering.",
            });
          }
        }
      }

      // Batch 20 (DB-GAP-001): Separate payment_method / payment_status (never trust client paymentStatus)
      const rawPaymentMethod =
        body.paymentMethod !== undefined && body.paymentMethod !== null
          ? String(body.paymentMethod).trim().toLowerCase()
          : "";
      const payment = resolveOrderPayment({
        fulfillment,
        requestedPaymentMethod: rawPaymentMethod || undefined,
      });
      if (!payment.ok) {
        return sendJson(req, res, payment.status, {
          code: payment.code,
          error: payment.error,
        });
      }
      const paymentMethod = payment.paymentMethod;
      const paymentStatus = payment.paymentStatus;

      // STRICT COD ENFORCEMENT: runs unconditionally when COD is explicitly requested
      if (fulfillment === "delivery" && rawPaymentMethod === "cod") {
        const codCheck = resolveFulfillment({
          branches: [branch],
          menu: store.menu,
          location: orderLocation,
          fulfillmentMode: "delivery",
          items: Array.isArray(body.items) ? body.items : [],
          rules: store.fulfillmentRules,
        });
        if (!codCheck.cod?.available) {
          return sendJson(req, res, 409, {
            error:
              codCheck.cod?.reason ||
              "Cash on Delivery is not available for this location.",
            cod: codCheck.cod,
          });
        }
      }

      const rawIdempotencyKey =
        req.headers["idempotency-key"] ?? body.idempotencyKey;
      const idempotencyKey =
        typeof rawIdempotencyKey === "string" && rawIdempotencyKey.trim()
          ? rawIdempotencyKey.trim().slice(0, 128)
          : null;

      const rawItems = Array.isArray(body.items) ? body.items : [];
      const orderCouponCode = normalizeCouponCode(body.couponCode);
      const idempotencyFingerprint = computeOrderFingerprint({
        branchId: branch.id,
        fulfillment,
        customerId: authenticatedCustomerId,
        dineInSessionId,
        dineInTableId,
        couponCode: orderCouponCode,
        customerName,
        customerPhone,
        deliveryAddress: fulfillment === "delivery" ? deliveryAddress : "",
        instructions,
        items: rawItems,
      });

      if (idempotencyKey) {
        const replay = await getOrderByIdempotencyKey(idempotencyKey);
        if (replay?.order) {
          const replayOwner = replay.order.customerId ?? null;
          if (replayOwner !== authenticatedCustomerId) {
            return sendJson(req, res, 409, {
              code: "IDEMPOTENCY_KEY_CONFLICT",
              error: "Idempotency key cannot be reused across accounts.",
            });
          }
          if (
            replay.idempotencyFingerprint &&
            replay.idempotencyFingerprint !== idempotencyFingerprint
          ) {
            return sendJson(req, res, 409, {
              code: "IDEMPOTENCY_KEY_CONFLICT",
              error: "Idempotency key already used with different order details.",
            });
          }
          return sendJson(req, res, 200, {
            order: sanitizeOrderForCustomer(replay.order),
            idempotentReplay: true,
          });
        }
      }

      const overridesCache = new Map();
      const getCachedOverrides = async (bId) => {
        if (!overridesCache.has(bId)) {
          overridesCache.set(bId, await loadBranchOverrides(bId));
        }
        return overridesCache.get(bId);
      };
      const branchMetaById = new Map();
      branchMetaById.set(branch.id, {
        shortName: branch.shortName,
        primaryPhone: branch.primaryPhone,
      });

      let lines = [];
      let knownSubtotal = 0;
      let hasUnlistedRates = false;
      const lineBranchIds = new Set();
      const hasExplicitItemBranch = rawItems.some(
        (it) => typeof it?.branchId === "string" && it.branchId.trim()
      );

      if (!hasExplicitItemBranch && fulfillment !== "dine_in") {
        // Unified checkout: resolve eligible participating V1 branches internally & deterministically
        const participating = filterV1ParticipatingBranches(store.branches || []);
        const rankedBranches = rankParticipatingBranches({
          participatingBranches: participating,
          preferredBranchId: branch.id,
          location: orderLocation,
        });
        for (const b of rankedBranches) {
          branchMetaById.set(b.id, {
            shortName: b.shortName,
            primaryPhone: b.primaryPhone,
          });
        }
        await Promise.all(rankedBranches.map((b) => getCachedOverrides(b.id)));
        const alloc = allocateUnifiedCartLines({
          rawItems,
          storeMenu: store.menu,
          rankedBranches,
          overridesByBranch: overridesCache,
          resolveEffectiveLinePrice,
          formatMenuItemRate,
        });
        if (!alloc.ok) {
          return sendJson(req, res, alloc.status, {
            ...(alloc.code ? { code: alloc.code } : {}),
            error: alloc.error,
          });
        }
        if (alloc.unavailableItems.length > 0) {
          return sendJson(req, res, 409, {
            code: "ITEM_UNAVAILABLE",
            error: `Unavailable item(s): ${alloc.unavailableItems.join(", ")}.`,
            unavailableItems: alloc.unavailableItems,
          });
        }
        lines = alloc.lines;
        knownSubtotal = alloc.knownSubtotal;
        hasUnlistedRates = alloc.hasUnlistedRates;
        for (const l of lines) lineBranchIds.add(l.branchId);
      } else {
        for (const reqItem of rawItems) {
          const qty = Number(reqItem?.quantity);
          if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
            return sendJson(req, res, 400, {
              error: "Every item quantity must be a whole number between 1 and 50.",
            });
          }
          const itemBranchId =
            typeof reqItem?.branchId === "string" && reqItem.branchId.trim()
              ? reqItem.branchId.trim()
              : branch.id;
          if (!isV1ParticipatingBranch(itemBranchId)) {
            return sendJson(req, res, 409, {
              code: "BRANCH_EXCLUDED_V1",
              error: "This branch is excluded from MFC V1 ordering.",
            });
          }
          const itemBranch = store.branches.find((b) => b.id === itemBranchId);
          if (!itemBranch) {
            return sendJson(req, res, 400, {
              error: `Invalid branch '${itemBranchId}' for item.`,
            });
          }
          if (itemBranch.active === false) {
            return sendJson(req, res, 409, {
              code: "BRANCH_INACTIVE",
              error: "Orders are temporarily unavailable for one or more selected items.",
            });
          }
          lineBranchIds.add(itemBranch.id);
          branchMetaById.set(itemBranch.id, {
            shortName: itemBranch.shortName,
            primaryPhone: itemBranch.primaryPhone,
          });

          const menuItem = store.menu.find((m) => m.id === reqItem?.productId);
          if (!menuItem) {
            return sendJson(req, res, 409, {
              error: "One or more selected items are invalid.",
            });
          }
          const itemBranchOverrides = await getCachedOverrides(itemBranch.id);
          const priced = resolveEffectiveLinePrice({
            item: menuItem,
            itemOverride: itemBranchOverrides.itemOverridesById.get(menuItem.id) ?? null,
            variantOverridesById: itemBranchOverrides.variantOverridesById,
            packMultiplier: reqItem?.packMultiplier,
            quantity: qty,
          });
          if (!priced.ok) {
            return sendJson(req, res, priced.status, {
              ...(priced.code ? { code: priced.code } : {}),
              error: priced.error,
            });
          }
          const lineSubtotal =
            priced.unitRate !== null ? priced.unitRate * qty : null;
          if (lineSubtotal !== null) {
            knownSubtotal += lineSubtotal;
          } else {
            hasUnlistedRates = true;
          }
          lines.push({
            branchId: itemBranch.id,
            productId: menuItem.id,
            name: menuItem.name,
            quantity: qty,
            unitRate: priced.unitRate,
            unit: priced.unit,
            rateLabel:
              priced.unitRate !== null
                ? `₹${priced.unitRate} ${priced.unit}`
                : formatMenuItemRate(menuItem),
            lineSubtotal,
            variantId: priced.variantId ?? null,
            packMultiplier: priced.multiplier ?? 1,
            priceSource: priced.priceSource ?? null,
          });
        }
      }

      if (fulfillment === "dine_in" && lineBranchIds.size > 1) {
        return sendJson(req, res, 400, {
          code: "DINE_IN_SINGLE_BRANCH_REQUIRED",
          error: "Dine-in orders must belong to a single branch table.",
        });
      }

      if (lines.length === 0) {
        return sendJson(req, res, 400, { error: "Your cart is empty." });
      }

      const deliveryCoords =
        fulfillment === "delivery"
          ? normalizeLatLngPair(orderLocation?.lat, orderLocation?.lng) ??
            parseCoordsFromAddress(deliveryAddress)
          : null;
      const now = new Date().toISOString();
      const orderId = generateUniqueOrderId(branch);
      const order = {
        id: orderId,
        branchId: branch.id,
        branchName: branch.shortName,
        branchPhone: branch.primaryPhone,
        fulfillment,
        paymentMethod,
        paymentStatus,
        customerName,
        customerPhone,
        ...(authenticatedCustomerId ? { customerId: authenticatedCustomerId } : {}),
        ...(dineInSessionId ? { dineInSessionId } : {}),
        deliveryAddress: fulfillment === "delivery" ? deliveryAddress : undefined,
        ...(deliveryCoords
          ? {
              deliveryLatitude: deliveryCoords.latitude,
              deliveryLongitude: deliveryCoords.longitude,
            }
          : {}),
        instructions: instructions || undefined,
        lines,
        knownSubtotal,
        hasUnlistedRates,
        status: INITIAL_ORDER_STATUS,
        customerMessage: ORDER_STATUS_MESSAGES.SUBMITTED,
        events: [
          {
            status: INITIAL_ORDER_STATUS,
            message: ORDER_STATUS_MESSAGES.SUBMITTED,
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      const accessToken = crypto.randomBytes(24).toString("hex");
      const accessTokenHash = sha256(accessToken);

      const orderMenuById = new Map((store.menu || []).map((m) => [m.id, m]));
      const offerLines = lines.map((l) => ({
        ...l,
        categoryId: orderMenuById.get(l.productId)?.category ?? null,
      }));
      const offerBranchIds = [...new Set(lines.map((l) => l.branchId))];

      try {
        const savedOrder = await createOrder(order, {
          idempotencyKey,
          idempotencyFingerprint,
          accessTokenHash,
          customerId: authenticatedCustomerId,
          dineInSessionId,
          dineInTableId,
          couponCode: orderCouponCode,
          offerLines,
          offerBranchIds,
          branchMetaById,
        });
        if (body.useServerCart === true && authenticatedCustomerId) {
          await clearCustomerCart({ customerId: authenticatedCustomerId }).catch(() => {});
        }
        if (authenticatedCustomerId) {
          const checkoutPolicySlugs =
            fulfillment === "delivery"
              ? [...CHECKOUT_POLICY_SLUGS_BASE, "delivery-policy"]
              : [...CHECKOUT_POLICY_SLUGS_BASE];
          await recordPolicyAcceptances({
            customerId: authenticatedCustomerId,
            policySlugs: checkoutPolicySlugs,
            context: "checkout",
            orderId: savedOrder.id,
          }).catch(() => {});
        }
        return sendJson(req, res, 201, {
          order: sanitizeOrderForCustomer(savedOrder),
          accessToken,
        });
      } catch (err) {
        if (err?.httpStatus && err?.code) {
          return sendJson(req, res, err.httpStatus, {
            code: err.code,
            error: err.message,
          });
        }
        if (idempotencyKey && err?.code === "23505") {
          const replay = await getOrderByIdempotencyKey(idempotencyKey);
          if (replay?.order) {
            const replayOwner = replay.order.customerId ?? null;
            if (replayOwner !== authenticatedCustomerId) {
              return sendJson(req, res, 409, {
                code: "IDEMPOTENCY_KEY_CONFLICT",
                error: "Idempotency key cannot be reused across accounts.",
              });
            }
            if (
              replay.idempotencyFingerprint &&
              replay.idempotencyFingerprint !== idempotencyFingerprint
            ) {
              return sendJson(req, res, 409, {
                code: "IDEMPOTENCY_KEY_CONFLICT",
                error: "Idempotency key already used with different order details.",
              });
            }
            return sendJson(req, res, 200, {
              order: sanitizeOrderForCustomer(replay.order),
              idempotentReplay: true,
            });
          }
        }
        throw err;
      }
    }

    // --- Verified Customer Order Ratings & Reviews ---
    const orderReviewMatch = pathname.match(/^\/orders\/([^/]+)\/review$/);
    if (orderReviewMatch && (req.method === "GET" || req.method === "POST")) {
      const orderId = decodeURIComponent(orderReviewMatch[1]);
      const order = await getOrderById(orderId);
      if (!order) return sendJson(req, res, 404, { error: "Order not found." });

      const providedToken = String(req.headers["x-order-token"] || "").trim();
      const storedHash = await getOrderAccessHash(orderId);
      let authorized = false;
      let authenticatedCustomer = null;

      if (providedToken && storedHash) {
        const candidateBuf = Buffer.from(sha256(providedToken));
        const storedBuf = Buffer.from(storedHash);
        authorized =
          candidateBuf.length === storedBuf.length &&
          crypto.timingSafeEqual(candidateBuf, storedBuf);
      }
      if (!authorized && order.customerId) {
        const customerSession = await readCustomerAuth(req);
        if (customerSession?.customer?.id === order.customerId) {
          if (req.method === "POST" && !requireCustomerCsrf(customerSession)) {
            return sendJson(req, res, 403, { error: "Invalid CSRF token." });
          }
          authorized = true;
          authenticatedCustomer = customerSession.customer;
        }
      }
      if (!authorized) {
        return sendJson(req, res, 403, { error: "Order authorization required." });
      }

      const [existing, tracking] = await Promise.all([
        getReviewByOrderId(orderId),
        getOrderTrackingProjection(orderId, { authorized: true }),
      ]);
      const eligible = isOrderEligibleForReview(order, tracking);

      if (req.method === "GET") {
        return sendJson(
          req,
          res,
          200,
          { review: existing, canReview: eligible && !existing },
          { "Cache-Control": "no-store, no-cache, must-revalidate" }
        );
      }

      if (existing) {
        return sendJson(req, res, 409, {
          code: "REVIEW_ALREADY_SUBMITTED",
          error: "A review has already been submitted for this order.",
          review: existing,
        });
      }
      if (!eligible) {
        return sendJson(req, res, 409, {
          code: "ORDER_NOT_ELIGIBLE_FOR_REVIEW",
          error: "You can rate your order once it has been delivered, handed over, or paid.",
        });
      }

      const rateKey = authenticatedCustomer?.id
        ? `cust:${authenticatedCustomer.id}`
        : `ip:${getClientIp()}`;
      const rl = await reviewSubmitLimiter.consume(rateKey);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { code: "RATE_LIMITED", error: "Too many review submissions. Please try again later." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }

      const body = await readBody(req);
      const parsed = validateReviewInput(body);
      if (!parsed.ok) {
        return sendJson(req, res, 400, { code: "INVALID_REVIEW", error: parsed.error });
      }

      const reviewerName = formatPublicReviewerName(
        parsed.reviewerName || authenticatedCustomer?.name || order.customerName
      );
      const created = await createOrderReview({
        orderId,
        customerId: authenticatedCustomer?.id ?? order.customerId ?? null,
        reviewerName,
        rating: parsed.rating,
        comment: parsed.comment,
      });
      if (!created) {
        return sendJson(req, res, 409, {
          code: "REVIEW_ALREADY_SUBMITTED",
          error: "A review has already been submitted for this order.",
        });
      }
      if (created.moderationStatus === "approved") {
        await publicCache.invalidateReviews();
      }
      return sendJson(req, res, 201, {
        review: created,
        message:
          created.moderationStatus === "pending"
            ? "Thank you! Your review has been submitted and will appear once approved."
            : "Thank you! Your review has been published.",
      });
    }

    // --- B7.6: Unified Customer-Facing Order Tracking API (privacy-safe) ---
    const orderTrackingMatch = pathname.match(/^\/orders\/([^/]+)\/tracking$/);
    if (req.method === "GET" && orderTrackingMatch) {
      const orderId = decodeURIComponent(orderTrackingMatch[1]);
      const providedToken = String(req.headers["x-order-token"] || "").trim();
      const [order, storedHash] = await Promise.all([
        getOrderById(orderId),
        providedToken ? getOrderAccessHash(orderId) : Promise.resolve(null),
      ]);
      if (!order) {
        return sendJson(req, res, 404, { error: "Order not found." });
      }

      let authorizedCustomer = false;
      let authorized = false;

      if (providedToken && storedHash) {
        const candidateBuf = Buffer.from(sha256(providedToken));
        const storedBuf = Buffer.from(storedHash);
        authorizedCustomer =
          candidateBuf.length === storedBuf.length &&
          crypto.timingSafeEqual(candidateBuf, storedBuf);
        authorized = authorizedCustomer;
      }
      if (!authorizedCustomer && order.customerId) {
        // Safe, read-only GET endpoint: enforce authenticated ownership without CSRF check.
        const customerSession = await readCustomerAuth(req);
        if (customerSession?.customer?.id === order.customerId) {
          authorizedCustomer = true;
          authorized = true;
        }
      }
      if (!authorized) {
        const auth = await authenticateRequest(req);
        if (auth) {
          const memberships = await listUserMemberships(auth.user.id);
          authorized = evaluateBranchAuthorization({
            user: auth.user,
            memberships,
            targetBranchId: order.branchId,
            requiredPermission: "orders.view",
          }).allowed;
        }
      }

      const [tracking, orchestration] = await Promise.all([
        getOrderTrackingProjection(orderId, { authorized }),
        getOrderOrchestration(orderId),
      ]);
      if (!tracking) return sendJson(req, res, 404, { error: "Order not found." });
      const safeTracking = sanitizeTrackingForCustomer(tracking, orchestration);

      // Automatically provide the single handover verification code to the
      // authorized customer ONLY while the order is active and not yet delivered/handed over.
      const isTerminal =
        order.status !== "ACCEPTED" ||
        safeTracking?.overallStatus === "COMPLETED" ||
        safeTracking?.overallStatus === "REJECTED" ||
        safeTracking?.overallStatus === "CANCELLED" ||
        Boolean(safeTracking?.completedAt) ||
        safeTracking?.delivery?.status === "DELIVERED" ||
        safeTracking?.delivery?.status === "CANCELLED" ||
        Boolean(safeTracking?.delivery?.deliveredAt) ||
        Boolean(safeTracking?.pickup?.handedOverAt);

      if (
        authorizedCustomer &&
        !isTerminal &&
        (order.fulfillment === "delivery" || order.fulfillment === "pickup")
      ) {
        const issued = await issueFulfillmentVerificationCode({
          orderId,
          fulfillment: order.fulfillment,
        });
        if (issued?.code) {
          safeTracking.verificationCode = issued.code;
          safeTracking.verificationCodeExpiresAt = issued.expiresAt;
        }
      }

      return sendJson(req, res, 200, {
        tracking: safeTracking,
      });
    }

    if (req.method === "GET" && pathname.startsWith("/orders/")) {
      const orderId = decodeURIComponent(pathname.slice("/orders/".length));
      const providedToken = String(req.headers["x-order-token"] || "").trim();
      const [order, storedHash] = await Promise.all([
        getOrderById(orderId),
        providedToken ? getOrderAccessHash(orderId) : Promise.resolve(null),
      ]);
      if (!order) {
        return sendJson(req, res, 404, { error: "Order not found." });
      }

      let authorized = false;
      let authorizedStaff = false;

      if (providedToken && storedHash) {
        const candidateBuf = Buffer.from(sha256(providedToken));
        const storedBuf = Buffer.from(storedHash);
        authorized =
          candidateBuf.length === storedBuf.length &&
          crypto.timingSafeEqual(candidateBuf, storedBuf);
      }

      if (!authorized && order.customerId) {
        const customerSession = await readCustomerAuth(req);
        if (customerSession?.customer?.id === order.customerId) {
          authorized = true;
        }
      }

      if (!authorized) {
        const auth = await authenticateRequest(req);
        if (auth) {
          const memberships = await listUserMemberships(auth.user.id);
          const decision = evaluateBranchAuthorization({
            user: auth.user,
            memberships,
            targetBranchId: order.branchId,
            requiredPermission: "orders.view",
          });
          authorized = decision.allowed;
          authorizedStaff = decision.allowed;
        }
      }

      if (authorized) {
        const delivery =
          order.fulfillment === "delivery"
            ? await getOrderDeliverySummary(orderId)
            : null;
        return sendJson(req, res, 200, {
          order: authorizedStaff ? order : sanitizeOrderForCustomer(order),
          ...(delivery ? { delivery } : {}),
        });
      }

      // Public redacted tracking view (no customer PII, internal actor IDs, or branch allocation metadata)
      const {
        customerId: _cid,
        customerName: _cn,
        customerPhone: _cp,
        deliveryAddress: _da,
        instructions: _ins,
        reviewedBy: _rb,
        ...publicOrder
      } = order;
      return sendJson(req, res, 200, {
        order: sanitizeOrderForCustomer(publicOrder),
        redacted: true,
      });
    }

    // --- Protected Admin Endpoints ---
    if (pathname === "/admin/catalog" && req.method === "GET") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      const win = parseCatalogWindow(url.searchParams);
      const isScrollContinuation = Boolean(win && win.offset > 0);
      const store = isScrollContinuation ? await getStore() : await getFreshStore();
      const participating = filterV1ParticipatingBranches(store.branches || []);
      let permittedBranches = participating;
      if (auth.user.role !== "owner") {
        const memberships = await listUserMemberships(auth.user.id);
        const allowedIds = new Set(
          memberships
            .filter((m) => m.status === "active" && hasPermission(m, "catalogue.view"))
            .map((m) => m.branchId)
        );
        permittedBranches = participating.filter((b) => allowedIds.has(b.id));
        if (permittedBranches.length === 0) {
          return sendJson(req, res, 403, { error: "No authorized branch access for catalogue." });
        }
      }
      const overridesByBranch = new Map();
      await Promise.all(
        permittedBranches.map(async (b) => {
          overridesByBranch.set(
            b.id,
            isScrollContinuation
              ? await loadBranchOverridesCached(b.id)
              : await loadBranchOverrides(b.id)
          );
        })
      );
      const items = (store.menu || []).map((item) => {
        const branchIdentities = permittedBranches.map((b) => {
          const ov = overridesByBranch.get(b.id) || {
            itemOverridesById: new Map(),
            variantOverridesById: new Map(),
          };
          const itemOv = ov.itemOverridesById.get(item.id) ?? null;
          const resolved = resolveEffectiveItem({
            item,
            itemOverride: itemOv,
            variantOverridesById: ov.variantOverridesById,
          });
          return {
            branchId: b.id,
            branchName: b.shortName || b.name,
            visible: resolved.visible !== false,
            available: Boolean(resolved.available),
            branchAvailableOverride: itemOv?.available ?? null,
            stockQty: itemOv?.stockQty ?? null,
            lowStockThreshold: itemOv?.lowStockThreshold ?? 5,
            rate: resolved.rate ?? null,
            overrideRate: itemOv?.overrideRate ?? null,
            priceSource: resolved.priceSource || "unlisted",
            ...(Array.isArray(resolved.variants) && resolved.variants.length > 0
              ? {
                  variants: resolved.variants.map((v) => {
                    const vOv =
                      v.id !== undefined
                        ? ov.variantOverridesById.get(String(v.id)) ?? null
                        : null;
                    return {
                      id: v.id,
                      label: v.label,
                      shortLabel: v.shortLabel,
                      multiplier: v.multiplier,
                      available: Boolean(v.available),
                      branchAvailableOverride: vOv?.available ?? null,
                      stockQty: vOv?.stockQty ?? null,
                      lowStockThreshold: vOv?.lowStockThreshold ?? 5,
                      effectiveRate: v.effectiveRate ?? null,
                      overrideRate: vOv?.overrideRate ?? null,
                    };
                  }),
                }
              : {}),
          };
        });
        return {
          ...item,
          rateLabel: formatMenuItemRate(item),
          branches: branchIdentities,
        };
      });
      const winCheck = parseCatalogWindow(url.searchParams);
      if (winCheck) {
        const branchFilter = (url.searchParams.get("branchId") || "all").trim() || "all";
        const summary = computeAdminCatalogSummary(items, branchFilter);
        const filteredItems = filterAdminCatalogItems(items, url.searchParams);
        const { items: windowItems, pagination } = sliceCatalogWindow(filteredItems, winCheck);
        return sendJson(req, res, 200, {
          branches: permittedBranches.map((b) => ({
            id: b.id,
            name: b.name,
            shortName: b.shortName,
            badge: b.badge,
            active: b.active !== false,
          })),
          categories: filterV1RestaurantCategories(store.categories || []),
          items: windowItems,
          pagination,
          summary,
          updatedAt: store.updatedAt,
        });
      }
      return sendJson(req, res, 200, {
        branches: permittedBranches.map((b) => ({
          id: b.id,
          name: b.name,
          shortName: b.shortName,
          badge: b.badge,
          active: b.active !== false,
        })),
        categories: filterV1RestaurantCategories(store.categories || []),
        items,
        updatedAt: store.updatedAt,
      });
    }

    if (pathname === "/admin/offers" && req.method === "GET") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to manage offers." });
      }
      const offers = await listOffersAdmin();
      return sendJson(req, res, 200, { offers });
    }

    if (pathname === "/admin/offers" && req.method === "POST") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to create offers." });
      }
      const body = await readBody(req);
      const result = await createOffer(body, auth.user);
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, {
          ...(result.code ? { code: result.code } : {}),
          error: result.error,
          ...(result.errors ? { errors: result.errors } : {}),
        });
      }
      await publicCache.invalidateOffers();
      await appendAuditLog({
        actor: auth.user,
        action: "OFFER_CREATED",
        targetId: result.offer.id,
        details: `${result.offer.title} (${result.offer.discountType} ${result.offer.discountValue})`,
      });
      return sendJson(req, res, 201, { offer: result.offer });
    }

    const adminOfferRedemptionsMatch = pathname.match(/^\/admin\/offers\/([^/]+)\/redemptions$/);
    if (adminOfferRedemptionsMatch && req.method === "GET") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const offerId = decodeURIComponent(adminOfferRedemptionsMatch[1]);
      const limit = Number(url.searchParams.get("limit")) || 100;
      const redemptions = await listOfferRedemptions(offerId, { limit });
      return sendJson(req, res, 200, { redemptions });
    }

    const adminOfferStatusMatch = pathname.match(/^\/admin\/offers\/([^/]+)\/status$/);
    if (adminOfferStatusMatch && req.method === "POST") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const offerId = decodeURIComponent(adminOfferStatusMatch[1]);
      const body = await readBody(req);
      const result = await setOfferStatus(offerId, String(body.status || "").trim(), auth.user);
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, {
          ...(result.code ? { code: result.code } : {}),
          error: result.error,
        });
      }
      await publicCache.invalidateOffers();
      await appendAuditLog({
        actor: auth.user,
        action: "OFFER_STATUS_CHANGED",
        targetId: offerId,
        details: `status -> ${result.offer.status}`,
      });
      return sendJson(req, res, 200, { offer: result.offer });
    }

    const adminOfferIdMatch = pathname.match(/^\/admin\/offers\/([^/]+)$/);
    if (adminOfferIdMatch && req.method === "PATCH") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const offerId = decodeURIComponent(adminOfferIdMatch[1]);
      const body = await readBody(req);
      const result = await updateOffer(offerId, body, auth.user);
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, {
          ...(result.code ? { code: result.code } : {}),
          error: result.error,
          ...(result.errors ? { errors: result.errors } : {}),
        });
      }
      await publicCache.invalidateOffers();
      await appendAuditLog({
        actor: auth.user,
        action: "OFFER_UPDATED",
        targetId: offerId,
        details: result.offer.title,
      });
      return sendJson(req, res, 200, { offer: result.offer });
    }

    if (adminOfferIdMatch && req.method === "DELETE") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const offerId = decodeURIComponent(adminOfferIdMatch[1]);
      const result = await deleteOffer(offerId, { actor: auth.user });
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, {
          ...(result.code ? { code: result.code } : {}),
          error: result.error,
        });
      }
      try {
        await publicCache.invalidateOffers();
      } catch (cacheErr) {
        console.error(
          "Offer cache invalidation failed after committed delete:",
          cacheErr instanceof Error ? cacheErr.message : cacheErr
        );
      }
      return sendJson(req, res, 200, { deleted: true, id: offerId });
    }

    if (req.method === "PATCH" && pathname === "/menu") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, {
          error: "Owner permission required to modify the global menu. Use branch catalogue overrides for branch pricing.",
        });
      }

      const body = await readBody(req);
      if (!body.id) return sendJson(req, res, 400, { error: "Item id is required." });
      if (body.rate !== undefined && !isValidPriceRate(body.rate)) {
        return sendJson(req, res, 400, {
          error: "rate must be null or a non-negative whole number.",
        });
      }

      let nextImageUrl;
      if (body.imageUrl !== undefined) {
        const trimmed = String(body.imageUrl || "").trim();
        if (trimmed) {
          nextImageUrl = canonicalizeMediaUrlForStorage(trimmed, {
            apiOrigin: resolvePublicApiOrigin(req),
          });
        } else {
          const store = await getStore();
          const current = store.menu.find((m) => m.id === body.id);
          nextImageUrl = getDefaultCategoryImage(current?.category);
        }
      }

      const updated = await updateMenuItem(
        body.id,
        {
          available: body.available,
          rate: body.rate,
          unit: body.unit,
          description: body.description,
          note: body.note,
          imageUrl: nextImageUrl,
          featured: body.featured,
          isChefCombo: body.isChefCombo,
          comboSortOrder: body.comboSortOrder,
        },
        {
          actor: auth.user,
          reason: typeof body.reason === "string" ? body.reason : null,
        }
      );
      if (!updated) return sendJson(req, res, 404, { error: "Menu item not found." });

      if (updated.previousImageUrl && updated.previousImageUrl !== updated.item.imageUrl) {
        const cleanup = await deleteSupabaseStorageObjectIfUnreferenced({
          pool: getPool(),
          imageUrl: updated.previousImageUrl,
        });
        if (cleanup.deleted) {
          await appendAuditLog({
            actor: auth.user,
            action: "MEDIA_OBJECT_DELETED",
            targetId: cleanup.objectPath,
            details: `replaced on menu item ${body.id}`,
          });
        } else if (cleanup.reason === "storage-error") {
          console.warn("[media] Failed to delete replaced menu image:", cleanup);
        }
      }

      await appendAuditLog({
        actor: auth.user,
        action: "MENU_ITEM_UPDATED",
        targetId: body.id,
        details: `available=${updated.item.available}, rate=${updated.item.rate}`,
      });

      const storeForBranches = await getFreshStore();
      const participating = filterV1ParticipatingBranches(storeForBranches.branches || []);
      const branchIdentities = await Promise.all(
        participating.map(async (b) => {
          const ov = await loadBranchOverrides(b.id);
          const itemOv = ov.itemOverridesById.get(updated.item.id) ?? null;
          const resolved = resolveEffectiveItem({
            item: updated.item,
            itemOverride: itemOv,
            variantOverridesById: ov.variantOverridesById,
          });
          return {
            branchId: b.id,
            branchName: b.shortName || b.name,
            visible: resolved.visible !== false,
            available: Boolean(resolved.available),
            branchAvailableOverride: itemOv?.available ?? null,
            stockQty: itemOv?.stockQty ?? null,
            lowStockThreshold: itemOv?.lowStockThreshold ?? 5,
            rate: resolved.rate ?? null,
            overrideRate: itemOv?.overrideRate ?? null,
            priceSource: resolved.priceSource || "unlisted",
            ...(Array.isArray(resolved.variants) && resolved.variants.length > 0
              ? {
                  variants: resolved.variants.map((v) => {
                    const vOv =
                      v.id !== undefined
                        ? ov.variantOverridesById.get(String(v.id)) ?? null
                        : null;
                    return {
                      id: v.id,
                      label: v.label,
                      shortLabel: v.shortLabel,
                      multiplier: v.multiplier,
                      available: Boolean(v.available),
                      branchAvailableOverride: vOv?.available ?? null,
                      stockQty: vOv?.stockQty ?? null,
                      lowStockThreshold: vOv?.lowStockThreshold ?? 5,
                      effectiveRate: v.effectiveRate ?? null,
                      overrideRate: vOv?.overrideRate ?? null,
                    };
                  }),
                }
              : {}),
          };
        })
      );

      return sendJson(req, res, 200, {
        item: {
          ...updated.item,
          rateLabel: formatMenuItemRate(updated.item),
          branches: branchIdentities,
        },
        updatedAt: updated.updatedAt,
      });
    }

    if (req.method === "POST" && pathname === "/menu") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, {
          error: "Owner permission required to create global menu items.",
        });
      }

      const body = await readBody(req);
      if (!body.name || !body.category || !body.floor || !body.dietary) {
        return sendJson(req, res, 400, {
          error: "Name, category, floor, and dietary type are required.",
        });
      }

      // Optional explicit V1 branch assignment on product creation
      let requestedBranchIds = null;
      if (body.branchIds !== undefined) {
        if (!Array.isArray(body.branchIds) || body.branchIds.length === 0) {
          return sendJson(req, res, 400, {
            error: "Select at least one participating branch for this product.",
          });
        }
        const cleaned = [...new Set(body.branchIds.map((b) => String(b || "").trim()).filter(Boolean))];
        for (const bId of cleaned) {
          if (!isV1ParticipatingBranch(bId)) {
            return sendJson(req, res, 409, {
              code: "BRANCH_EXCLUDED_V1",
              error: `Branch '${bId}' is excluded from MFC V1.`,
            });
          }
        }
        if (cleaned.length === 0) {
          return sendJson(req, res, 400, {
            error: "Select at least one participating branch for this product.",
          });
        }
        requestedBranchIds = new Set(cleaned);
      }

      const rawImageUrl = String(body.imageUrl || "").trim();
      const imageUrl = rawImageUrl
        ? canonicalizeMediaUrlForStorage(rawImageUrl, {
            apiOrigin: resolvePublicApiOrigin(req),
          })
        : getDefaultCategoryImage(body.category);

      const slug = String(body.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

      const newItem = {
        id: `${slug}-${Date.now().toString(36)}`,
        name: String(body.name).trim(),
        category: body.category,
        floor: body.floor,
        dietary: body.dietary,
        rate: body.rate ?? null,
        unit: body.unit || "in-store",
        rateSource:
          body.rate !== null && body.rate !== undefined
            ? "in-store-confirmed"
            : "unlisted",
        available: body.available ?? true,
        featured: body.featured ?? false,
        isChefCombo: Boolean(body.isChefCombo),
        comboSortOrder:
          body.comboSortOrder !== undefined && body.comboSortOrder !== null
            ? Math.trunc(Number(body.comboSortOrder))
            : null,
        description:
          typeof body.description === "string" && body.description.trim()
            ? body.description.trim().slice(0, 600)
            : undefined,
        note: body.note ? String(body.note).trim() : undefined,
        imageUrl,
      };

      const saved = await createMenuItem(newItem);

      // Hide unchecked V1 participating branches explicitly via branch overrides
      const currentStore = await getFreshStore();
      const participating = filterV1ParticipatingBranches(currentStore.branches || []);
      if (requestedBranchIds) {
        for (const b of participating) {
          if (!requestedBranchIds.has(b.id)) {
            await upsertBranchItemOverride({
              actor: auth.user,
              branchId: b.id,
              itemId: newItem.id,
              visible: false,
              available: false,
              reason: "Excluded at product creation",
            });
          }
        }
      }

      const branchIdentities = participating.map((b) => {
        const isAssigned = !requestedBranchIds || requestedBranchIds.has(b.id);
        return {
          branchId: b.id,
          branchName: b.shortName || b.name,
          visible: isAssigned,
          available: isAssigned ? Boolean(saved.item.available) : false,
          rate: saved.item.rate ?? null,
          overrideRate: null,
          priceSource:
            saved.item.rate !== null && saved.item.rate !== undefined
              ? "global-item-rate"
              : "unlisted",
        };
      });

      await appendAuditLog({
        actor: auth.user,
        action: "MENU_ITEM_CREATED",
        targetId: newItem.id,
        details: requestedBranchIds
          ? `${newItem.name} [branches: ${[...requestedBranchIds].join(", ")}]`
          : newItem.name,
      });

      return sendJson(req, res, 201, {
        item: {
          ...saved.item,
          rateLabel: formatMenuItemRate(saved.item),
          branches: branchIdentities,
        },
        updatedAt: saved.updatedAt,
      });
    }

    if (req.method === "POST" && pathname === "/admin/upload-image") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, {
          error: "Owner permission required to upload global menu images.",
        });
      }

      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      if (!serviceKey) {
        return sendJson(req, res, 503, {
          error: "Supabase Storage upload is not configured on the API server.",
        });
      }

      const body = await readBody(req, MAX_UPLOAD_REQUEST_BODY_BYTES);
      const bucket = resolveMediaBucket(body.purpose);
      if (!bucket) {
        return sendJson(req, res, 400, {
          error: "Invalid upload purpose. Allowed values: menu, categories, gallery, branches.",
        });
      }

      const rawType = String(body.contentType || "").toLowerCase();
      if (!["image/webp", "image/png", "image/jpeg", "image/jpg"].includes(rawType)) {
        return sendJson(req, res, 400, {
          error: "Only WebP, PNG, and JPEG images are supported.",
        });
      }

      const b64 = String(body.base64 || "").replace(/^data:[^;]+;base64,/, "");
      const rawBuffer = Buffer.from(b64, "base64");
      if (!rawBuffer.length || rawBuffer.length > MAX_RAW_UPLOAD_BYTES) {
        return sendJson(req, res, 400, {
          error: "Image must be non-empty and under 20 MB.",
        });
      }

      let optimized;
      try {
        optimized = await optimizeImageToWebp(rawBuffer);
      } catch (err) {
        return sendJson(req, res, 400, {
          error: err instanceof Error ? err.message : "Invalid image file.",
        });
      }

      const safeStem = String(body.filename || "dish")
        .toLowerCase()
        .replace(/\.[^.]+$/, "")
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 48) || "dish";
      const objectPath = `${safeStem}-${Date.now().toString(36)}.${optimized.ext}`;
      const supabaseUrl = resolveExplicitSupabaseOrigin();
      if (!supabaseUrl) {
        return sendJson(req, res, 503, {
          error: "Supabase Storage upload is not configured on the API server.",
        });
      }

      const uploadRes = await fetch(
        `${supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
            "Content-Type": optimized.contentType,
            "x-upsert": "true",
          },
          body: optimized.buffer,
        }
      );

      if (!uploadRes.ok) {
        return sendJson(req, res, 502, {
          error: "Failed to upload image to Supabase Storage.",
        });
      }

      const publicUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${objectPath}`;
      await appendAuditLog({
        actor: auth.user,
        action: "MEDIA_IMAGE_UPLOADED",
        targetId: `${bucket}/${objectPath}`,
        details: `bucket=${bucket} in=${optimized.inputFormat}:${optimized.inputBytes}B out=webp:${optimized.outputBytes}B ${optimized.width}x${optimized.height} q=${optimized.quality}`,
      });

      return sendJson(req, res, 201, { url: publicUrl, bucket, objectPath });
    }

    if (req.method === "DELETE" && pathname === "/admin/upload-image") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, {
          error: "Owner permission required to delete uploaded images.",
        });
      }

      const body = await readBody(req);
      const rawUrl = String(body.url || "").trim();
      const url = canonicalizeMediaUrlForStorage(rawUrl, {
        apiOrigin: resolvePublicApiOrigin(req),
      });
      const target = extractSupabaseMediaObject(url);
      if (!target) {
        return sendJson(req, res, 400, {
          error: "A valid MFC media URL is required.",
        });
      }

      const cleanup = await deleteSupabaseStorageObjectIfUnreferenced({
        pool: getPool(),
        imageUrl: url,
      });
      if (cleanup.deleted) {
        await appendAuditLog({
          actor: auth.user,
          action: "MEDIA_OBJECT_DELETED",
          targetId: cleanup.objectPath,
          details: "removed unsaved upload from admin form",
        });
      }
      return sendJson(req, res, 200, cleanup);
    }

    // --- Admin Customer Review Moderation (owner-only) ---
    if (req.method === "GET" && pathname === "/admin/reviews") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to manage reviews." });
      }
      const status = url.searchParams.get("status") || "";
      const rawLimit = Number(url.searchParams.get("limit"));
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : 50;
      const rawPage = Number(url.searchParams.get("page"));
      const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
      const offset = (page - 1) * limit;
      const result = await listAdminReviews({ status, limit, offset });
      return sendJson(req, res, 200, {
        ...result,
        page,
        limit,
      });
    }

    const adminModerateReviewMatch = pathname.match(/^\/admin\/reviews\/([^/]+)\/moderate$/);
    if (req.method === "PATCH" && adminModerateReviewMatch) {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to moderate reviews." });
      }
      const reviewId = decodeURIComponent(adminModerateReviewMatch[1]);
      const body = await readBody(req);
      const parsed = validateModerationInput(body);
      if (!parsed.ok) {
        return sendJson(req, res, 400, { code: "INVALID_MODERATION", error: parsed.error });
      }
      const result = await moderateReview({
        reviewId,
        status: parsed.status,
        note: parsed.note,
        actor: auth.user,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status || 404, { error: result.error });
      }
      await publicCache.invalidateReviews();
      await appendAuditLog({
        actor: auth.user,
        action: "CUSTOMER_REVIEW_MODERATED",
        targetId: reviewId,
        details: `${result.previousStatus} -> ${parsed.status}`,
      });
      return sendJson(req, res, 200, { review: result.review });
    }

    // --- Admin Menu Category Management (owner-only) ---
    // --- Public & Owner-Managed Legal Policies (versioned in DB) ---
    if (req.method === "GET" && pathname === "/policies") {
      const policies = await listPublishedPolicies();
      return sendJson(req, res, 200, {
        policies: policies.map(({ sections: _sections, ...meta }) => meta),
      });
    }

    const publicPolicyMatch = pathname.match(/^\/policies\/([^/]+)$/);
    if (publicPolicyMatch && req.method === "GET") {
      const slug = decodeURIComponent(publicPolicyMatch[1]);
      if (!isValidLegalPolicySlug(slug)) {
        return sendJson(req, res, 404, { error: "Policy not found." });
      }
      const policy = await getPublishedPolicy(slug);
      if (!policy) {
        return sendJson(req, res, 404, { error: "Policy not found." });
      }
      return sendJson(req, res, 200, { policy });
    }

    if (req.method === "GET" && pathname === "/admin/policies") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to manage legal policies." });
      }
      const policies = await listPoliciesWithHistory();
      return sendJson(req, res, 200, { policies });
    }

    const adminPolicyMatch = pathname.match(/^\/admin\/policies\/([^/]+)$/);
    if (adminPolicyMatch && req.method === "PUT") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to publish legal policies." });
      }
      const slug = decodeURIComponent(adminPolicyMatch[1]);
      if (!isValidLegalPolicySlug(slug)) {
        return sendJson(req, res, 404, { error: "Policy slug not supported." });
      }
      const body = await readBody(req);
      const validation = validatePolicyPublishInput(body);
      if (!validation.ok) {
        return sendJson(req, res, 400, {
          error: validation.errors.join(" "),
          details: validation.errors,
        });
      }
      try {
        const policy = await publishPolicyVersion({
          slug,
          ...validation.value,
          actorId: auth.user.id,
        });
        await appendAuditLog({
          actor: auth.user,
          action: "LEGAL_POLICY_PUBLISHED",
          targetId: `${slug}@${policy.version}`,
          details: validation.value.changeNote || `effective=${policy.effectiveDate}`,
        });
        return sendJson(req, res, 200, { policy });
      } catch (err) {
        if (err?.code === "23505") {
          return sendJson(req, res, 409, {
            error: `Version ${validation.value.version} already exists for ${slug}. Bump the semantic version to publish changes.`,
          });
        }
        throw err;
      }
    }

    if (req.method === "GET" && pathname === "/customer/policy-acceptances") {
      const customerSession = await getCustomerAuth();
      if (!customerSession) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Customer sign-in required.",
        });
      }
      const acceptances = await listCustomerPolicyAcceptances(customerSession.customer.id);
      return sendJson(req, res, 200, { acceptances });
    }

    if (req.method === "GET" && pathname === "/admin/categories") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to manage categories." });
      }
      const categories = await listAdminCategories();
      return sendJson(req, res, 200, { categories });
    }

    if (req.method === "POST" && pathname === "/admin/categories") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to create categories." });
      }
      const body = await readBody(req);
      const catInput =
        body && body.imageUrl !== undefined
          ? {
              ...body,
              imageUrl: canonicalizeMediaUrlForStorage(body.imageUrl, {
                apiOrigin: resolvePublicApiOrigin(req),
              }),
            }
          : body;
      const result = await createCategory(catInput);
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, {
          ...(result.code ? { code: result.code } : {}),
          error: result.error,
        });
      }
      await Promise.all([
        publicCache.invalidateCategory(result.category.id),
        publicCache.invalidateHomepage(),
      ]);
      await appendAuditLog({
        actor: auth.user,
        action: "CATEGORY_CREATED",
        targetId: result.category.id,
        details: `${result.category.label} (floor=${result.category.floor}, spotlight=${result.category.isSpotlight})`,
      });
      return sendJson(req, res, 201, {
        category: result.category,
        updatedAt: result.updatedAt,
      });
    }

    if (req.method === "POST" && pathname === "/admin/categories/reorder") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to reorder categories." });
      }
      const body = await readBody(req);
      const result = await reorderCategories(body.orderedIds);
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, { error: result.error });
      }
      await Promise.all([
        publicCache.invalidateHomepage(),
        publicCache.del("store", "default"),
      ]);
      await appendAuditLog({
        actor: auth.user,
        action: "CATEGORIES_REORDERED",
        targetId: "categories",
        details: `count=${result.categories.length}`,
      });
      return sendJson(req, res, 200, {
        categories: result.categories,
        updatedAt: result.updatedAt,
      });
    }

    const adminCatMatch = pathname.match(/^\/admin\/categories\/([^/]+)$/);
    if (adminCatMatch && req.method === "PATCH") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to update categories." });
      }
      const categoryId = decodeURIComponent(adminCatMatch[1]);
      const body = await readBody(req);
      const catPatch =
        body && body.imageUrl !== undefined
          ? {
              ...body,
              imageUrl: canonicalizeMediaUrlForStorage(body.imageUrl, {
                apiOrigin: resolvePublicApiOrigin(req),
              }),
            }
          : body;
      const result = await updateCategory(categoryId, catPatch);
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, { error: result.error });
      }
      if (
        result.previousImageUrl &&
        result.previousImageUrl !== result.category.imageUrl
      ) {
        const cleanup = await deleteSupabaseStorageObjectIfUnreferenced({
          pool: getPool(),
          imageUrl: result.previousImageUrl,
        });
        if (cleanup.deleted) {
          await appendAuditLog({
            actor: auth.user,
            action: "MEDIA_OBJECT_DELETED",
            targetId: cleanup.objectPath,
            details: `replaced on category ${categoryId}`,
          });
        } else if (cleanup.reason === "storage-error") {
          console.warn("[media] Failed to delete replaced category image:", cleanup);
        }
      }
      await Promise.all([
        publicCache.invalidateCategory(result.category.id),
        publicCache.invalidateHomepage(),
      ]);
      await appendAuditLog({
        actor: auth.user,
        action: "CATEGORY_UPDATED",
        targetId: result.category.id,
        details: `${result.category.label} (floor=${result.category.floor}, spotlight=${result.category.isSpotlight})`,
      });
      return sendJson(req, res, 200, {
        category: result.category,
        updatedAt: result.updatedAt,
      });
    }

    if (adminCatMatch && req.method === "DELETE") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to delete categories." });
      }
      const categoryId = decodeURIComponent(adminCatMatch[1]);
      const result = await deleteCategory(categoryId);
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, {
          ...(result.code ? { code: result.code } : {}),
          error: result.error,
        });
      }
      if (result.deleted.imageUrl) {
        const cleanup = await deleteSupabaseStorageObjectIfUnreferenced({
          pool: getPool(),
          imageUrl: result.deleted.imageUrl,
        });
        if (cleanup.deleted) {
          await appendAuditLog({
            actor: auth.user,
            action: "MEDIA_OBJECT_DELETED",
            targetId: cleanup.objectPath,
            details: `deleted with category ${categoryId}`,
          });
        }
      }
      await Promise.all([
        publicCache.invalidateCategory(categoryId),
        publicCache.invalidateHomepage(),
      ]);
      await appendAuditLog({
        actor: auth.user,
        action: "CATEGORY_DELETED",
        targetId: categoryId,
        details: result.deleted.label,
      });
      return sendJson(req, res, 200, {
        deleted: result.deleted,
        updatedAt: result.updatedAt,
      });
    }

    // --- Admin Food Gallery Management (owner-only, verified MFC media) ---
    if (req.method === "GET" && pathname === "/admin/gallery") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to manage gallery." });
      }
      const images = await listAdminGalleryImages();
      return sendJson(req, res, 200, { images });
    }

    if (req.method === "POST" && pathname === "/admin/gallery") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to add gallery photos." });
      }
      const body = await readBody(req);
      const parsed = validateCreateGalleryPayload(body, {
        apiOrigin: resolvePublicApiOrigin(req),
      });
      if (!parsed.ok) {
        return sendJson(req, res, 400, { code: "INVALID_GALLERY_IMAGE", error: parsed.error });
      }
      const image = await createGalleryImage(parsed.value, auth.user);
      await publicCache.invalidateGallery();
      await appendAuditLog({
        actor: auth.user,
        action: "GALLERY_IMAGE_CREATED",
        targetId: image.id,
        details: `${image.categoryGroup} (order ${image.sortOrder}, active=${image.isActive})`,
      });
      return sendJson(req, res, 201, { image });
    }

    if (req.method === "POST" && pathname === "/admin/gallery/reorder") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to reorder gallery." });
      }
      const body = await readBody(req);
      const parsed = validateReorderGalleryPayload(body);
      if (!parsed.ok) {
        return sendJson(req, res, 400, { code: "INVALID_GALLERY_ORDER", error: parsed.error });
      }
      const result = await reorderGalleryImages(parsed.orderedIds, auth.user);
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, { error: result.error });
      }
      await publicCache.invalidateGallery();
      await appendAuditLog({
        actor: auth.user,
        action: "GALLERY_REORDERED",
        targetId: "gallery",
        details: `${parsed.orderedIds.length} images reordered`,
      });
      return sendJson(req, res, 200, { images: result.images });
    }

    const adminGalleryIdMatch = pathname.match(/^\/admin\/gallery\/([^/]+)$/);
    if (adminGalleryIdMatch && req.method === "PATCH") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to update gallery photos." });
      }
      const id = decodeURIComponent(adminGalleryIdMatch[1]);
      const existing = await getGalleryImageById(id);
      if (!existing) {
        return sendJson(req, res, 404, { code: "GALLERY_IMAGE_NOT_FOUND", error: "Gallery photo not found." });
      }
      const body = await readBody(req);
      const parsed = validateUpdateGalleryPayload(body, {
        apiOrigin: resolvePublicApiOrigin(req),
      });
      if (!parsed.ok) {
        return sendJson(req, res, 400, { code: "INVALID_GALLERY_IMAGE", error: parsed.error });
      }
      const image = await updateGalleryImage(id, parsed.value, auth.user);
      if (!image) {
        return sendJson(req, res, 404, { code: "GALLERY_IMAGE_NOT_FOUND", error: "Gallery photo not found." });
      }
      if (existing.imageUrl && existing.imageUrl !== image.imageUrl) {
        const cleanup = await deleteSupabaseStorageObjectIfUnreferenced({
          pool: getPool(),
          imageUrl: existing.imageUrl,
        });
        if (cleanup.deleted) {
          await appendAuditLog({
            actor: auth.user,
            action: "MEDIA_OBJECT_DELETED",
            targetId: cleanup.objectPath,
            details: `replaced on gallery item ${image.id}`,
          });
        } else if (cleanup.reason === "storage-error") {
          console.warn("[media] Failed to delete replaced gallery image:", cleanup);
        }
      }
      await publicCache.invalidateGallery();
      await appendAuditLog({
        actor: auth.user,
        action: "GALLERY_IMAGE_UPDATED",
        targetId: image.id,
        details: `active=${image.isActive}, order=${image.sortOrder}, group=${image.categoryGroup}`,
      });
      return sendJson(req, res, 200, { image });
    }

    if (adminGalleryIdMatch && req.method === "DELETE") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required to remove gallery photos." });
      }
      const id = decodeURIComponent(adminGalleryIdMatch[1]);
      const deleted = await deleteGalleryImage(id);
      if (!deleted) {
        return sendJson(req, res, 404, { code: "GALLERY_IMAGE_NOT_FOUND", error: "Gallery photo not found." });
      }
      if (deleted.imageUrl) {
        const cleanup = await deleteSupabaseStorageObjectIfUnreferenced({
          pool: getPool(),
          imageUrl: deleted.imageUrl,
        });
        if (cleanup.deleted) {
          await appendAuditLog({
            actor: auth.user,
            action: "MEDIA_OBJECT_DELETED",
            targetId: cleanup.objectPath,
            details: `deleted with gallery item ${deleted.id}`,
          });
        } else if (cleanup.reason === "storage-error") {
          console.warn("[media] Failed to delete removed gallery image:", cleanup);
        }
      }
      await publicCache.invalidateGallery();
      await appendAuditLog({
        actor: auth.user,
        action: "GALLERY_IMAGE_DELETED",
        targetId: deleted.id,
        details: `removed gallery reference (${deleted.storageObjectPath || deleted.imageUrl})`,
      });
      return sendJson(req, res, 200, { ok: true, id: deleted.id });
    }

    // Enforce branch membership permissions strictly for V1 operational staff on legacy routes.
    const authorizeLegacyBranchOp = async (reqBranchId, requiredPermission) => {
      const auth = await authenticateRequest(req);
      if (!auth) {
        sendJson(req, res, 401, { error: "Authentication required." });
        return null;
      }
      if (auth.user.role === "owner") {
        const reqB = reqBranchId ? String(reqBranchId).trim() : null;
        return { auth, branchId: reqB && reqB !== "all" ? reqB : null };
      }
      const memberships = await listUserMemberships(auth.user.id);
      const activeBranchIds = [
        ...new Set(
          memberships
            .filter((m) => m.status === "active" && Boolean(m.branchId))
            .map((m) => m.branchId)
        ),
      ];
      const requestedBranch =
        reqBranchId && String(reqBranchId).trim() !== "all"
          ? String(reqBranchId).trim()
          : null;
      if (!requestedBranch && activeBranchIds.length > 1) {
        sendJson(req, res, 400, {
          error: "Explicit branchId is required for multi-branch accounts.",
        });
        return null;
      }
      const targetBranchId =
        requestedBranch ?? (activeBranchIds.length === 1 ? activeBranchIds[0] : null);
      if (!targetBranchId) {
        sendJson(req, res, 403, {
          error: "Access denied: no active branch membership.",
        });
        return null;
      }
      const decision = evaluateBranchAuthorization({
        user: auth.user,
        memberships,
        targetBranchId,
        requiredPermission,
      });
      if (!decision.allowed) {
        sendJson(req, res, decision.status, { error: decision.reason });
        return null;
      }
      return { auth, branchId: targetBranchId };
    };

    if (req.method === "PATCH" && pathname === "/branches") {
      const body = await readBody(req);
      const scoped = await authorizeLegacyBranchOp(body.id, "catalogue.manage");
      if (!scoped) return;
      const { auth } = scoped;

      let deliveryRadiusKm;
      if (body.deliveryRadiusKm !== undefined) {
        if (body.deliveryRadiusKm === null || body.deliveryRadiusKm === "") {
          deliveryRadiusKm = null;
        } else {
          const parsedRadius = Number(body.deliveryRadiusKm);
          if (!Number.isFinite(parsedRadius) || parsedRadius <= 0 || parsedRadius > 200) {
            return sendJson(req, res, 400, {
              code: "INVALID_DELIVERY_RADIUS",
              error: "deliveryRadiusKm must be between 0 (exclusive) and 200.",
            });
          }
          deliveryRadiusKm = parsedRadius;
        }
      }
      if (body.active !== undefined && typeof body.active !== "boolean") {
        return sendJson(req, res, 400, { error: "active must be a boolean." });
      }
      if (body.codEnabled !== undefined && typeof body.codEnabled !== "boolean") {
        return sendJson(req, res, 400, { error: "codEnabled must be a boolean." });
      }

      const nextBranchImageUrl =
        body.imageUrl !== undefined
          ? canonicalizeMediaUrlForStorage(body.imageUrl, {
              apiOrigin: resolvePublicApiOrigin(req),
            })
          : undefined;
      const updated = await updateBranch(body.id, {
        hoursSummary: body.hoursSummary,
        hoursDetail: body.hoursDetail,
        isHoursVerified: body.isHoursVerified,
        primaryPhone: body.primaryPhone,
        imageUrl: nextBranchImageUrl,
        ...(body.active !== undefined ? { active: body.active } : {}),
        ...(body.codEnabled !== undefined ? { codEnabled: body.codEnabled } : {}),
        ...(deliveryRadiusKm !== undefined ? { deliveryRadiusKm } : {}),
      });
      if (!updated) return sendJson(req, res, 404, { error: "Branch not found." });

      if (updated.previousImageUrl && updated.previousImageUrl !== updated.branch.imageUrl) {
        const cleanup = await deleteSupabaseStorageObjectIfUnreferenced({
          pool: getPool(),
          imageUrl: updated.previousImageUrl,
        });
        if (cleanup.deleted) {
          await appendAuditLog({
            actor: auth.user,
            action: "MEDIA_OBJECT_DELETED",
            targetId: cleanup.objectPath,
            details: `replaced on branch ${body.id}`,
          });
        } else if (cleanup.reason === "storage-error") {
          console.warn("[media] Failed to delete replaced branch image:", cleanup);
        }
      }

      await appendAuditLog({
        actor: auth.user,
        action: "BRANCH_UPDATED",
        targetId: body.id,
        details: `verified=${updated.branch.isHoursVerified},active=${updated.branch.active ?? true},cod=${updated.branch.codEnabled ?? true}`,
      });

      return sendJson(req, res, 200, {
        branch: {
          ...updated.branch,
          liveStatus: getBranchLiveStatus(updated.branch),
        },
        updatedAt: updated.updatedAt,
      });
    }

    if (req.method === "GET" && pathname === "/admin/orders") {
      const scoped = await authorizeLegacyBranchOp(
        url.searchParams.get("branchId"),
        "orders.view"
      );
      if (!scoped) return;
      const orders = await listOrders(scoped.branchId);
      return sendJson(req, res, 200, { orders });
    }

    if (
      req.method === "PATCH" &&
      pathname.startsWith("/admin/orders/") &&
      pathname.endsWith("/status")
    ) {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });

      const orderId = decodeURIComponent(
        pathname.slice("/admin/orders/".length, -"/status".length)
      );
      const body = await readBody(req);
      const nextStatus = String(body.status || "").trim();
      if (!isCanonicalOrderStatus(nextStatus)) {
        return sendJson(req, res, 400, {
          code: "INVALID_ORDER_STATUS",
          error: "Invalid order status. Allowed canonical V1 statuses: SUBMITTED, ACCEPTED, REJECTED.",
        });
      }

      const existing = await getOrderById(orderId);
      if (!existing) return sendJson(req, res, 404, { error: "Order not found." });

      const memberships = await listUserMemberships(auth.user.id);
      const decision = evaluateBranchAuthorization({
        user: auth.user,
        memberships,
        targetBranchId: existing.branchId,
        requiredPermission: "orders.review",
      });
      if (!decision.allowed) {
        return sendJson(req, res, decision.status, { error: decision.reason });
      }

      const result = await transitionOrderStatus({
        orderId,
        branchId: existing.branchId,
        nextStatus,
        expectedCurrentStatus: body.expectedStatus ?? body.expectedCurrentStatus,
        actor: auth.user,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
          ...(result.from ? { from: result.from } : {}),
          ...(result.to ? { to: result.to } : {}),
        });
      }

      await appendAuditLog({
        actor: auth.user,
        action: `ORDER_${nextStatus}`,
        targetId: orderId,
        details: `${result.transition.from} -> ${result.transition.to}${result.transition.reason ? ` (${result.transition.reason})` : ""}`,
      });

      return sendJson(req, res, 200, {
        order: result.order,
        transition: result.transition,
      });
    }

    // --- Admin Analytics Endpoints (Branch-scoped, bounded date ranges) ---
    if (req.method === "GET" && ANALYTICS_HANDLERS[pathname]) {
      const scoped = await authorizeLegacyBranchOp(
        url.searchParams.get("branchId"),
        "audit.view"
      );
      if (!scoped) return;
      const branchRes = { branchId: scoped.branchId };

      const rangeRes = resolveDateRange({
        period: url.searchParams.get("period"),
        startDate: url.searchParams.get("startDate"),
        endDate: url.searchParams.get("endDate"),
      });
      if (rangeRes.error) {
        return sendJson(req, res, rangeRes.status, { error: rangeRes.error });
      }

      const dataset = await loadAnalyticsDataset({
        prevStartUtc: rangeRes.prevStartUtc,
        endUtc: rangeRes.endUtc,
        branchId: branchRes.branchId,
      });
      const payload = ANALYTICS_HANDLERS[pathname](
        dataset,
        rangeRes,
        branchRes.branchId
      );
      return sendJson(req, res, 200, payload);
    }

    // --- Staff Directory (Owner only globally; branch staff use scoped /admin/v1 endpoints) ---
    if (req.method === "GET" && pathname === "/admin/staff") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, {
          error: "Owner permission required to read the global staff directory.",
        });
      }
      const staff = await listStaffWithDetails();
      return sendJson(req, res, 200, { staff });
    }

    if (req.method === "POST" && pathname === "/admin/staff") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }

      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = body.role === "owner" ? "owner" : "manager";
      const branchId = role === "manager" ? String(body.branchId || "") : null;
      const genderCheck = normalizeOptionalGender(body.gender);
      if (!genderCheck.ok) {
        return sendJson(req, res, genderCheck.status, { code: genderCheck.code, error: genderCheck.error });
      }

      if (!name || !email.includes("@") || password.length < 8) {
        return sendJson(req, res, 400, {
          error: "Name, valid email, and password (8+ characters) are required.",
        });
      }

      const existing = await findUserByEmail(email);
      if (existing) {
        return sendJson(req, res, 409, { error: "Staff email already exists." });
      }

      const created = await createStaffUser({
        id: `usr_${crypto.randomBytes(6).toString("hex")}`,
        name,
        email,
        passwordHash: hashPassword(password),
        role,
        branchId,
        gender: genderCheck.value ?? null,
      });

      if (!created) {
        return sendJson(req, res, 409, { error: "Staff email already exists." });
      }

      const safeStaff = {
        id: created.id,
        name: created.name,
        email: created.email,
        role: created.role,
        branchId: created.branchId,
        gender: created.gender ?? null,
        active: created.active,
        createdAt: created.createdAt,
      };

      await appendAuditLog({
        actor: auth.user,
        action: "STAFF_CREATED",
        targetId: safeStaff.id,
        details: `${email} (${role}${branchId ? ` · ${branchId}` : ""})`,
      });

      return sendJson(req, res, 201, { staff: safeStaff });
    }

    const staffRevokeSessionsMatch = pathname.match(
      /^\/admin\/staff\/([^/]+)\/revoke-sessions$/
    );
    if (req.method === "POST" && staffRevokeSessionsMatch) {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const staffId = decodeURIComponent(staffRevokeSessionsMatch[1]);
      const body = await readBody(req).catch(() => ({}));
      const result = await forceRevokeUserSessions({
        actor: auth.user,
        targetUserId: staffId,
        reason: typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : "Force sign-out by owner",
      });
      if (result.notFound) {
        return sendJson(req, res, 404, { error: "Staff member not found." });
      }
      await appendAuditLog({
        actor: auth.user,
        action: "STAFF_SESSIONS_REVOKED",
        targetId: staffId,
        details: `${result.targetEmail} (${result.revokedSessions} session(s))`,
      });
      return sendJson(req, res, 200, result);
    }

    if (req.method === "PATCH" && pathname.startsWith("/admin/staff/")) {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }

      const staffId = decodeURIComponent(pathname.slice("/admin/staff/".length));
      const body = await readBody(req);

      if (body.active !== undefined && typeof body.active !== "boolean") {
        return sendJson(req, res, 400, {
          error: "Field 'active' must be a boolean (true or false).",
        });
      }
      if (body.role !== undefined && body.role !== "owner" && body.role !== "manager") {
        return sendJson(req, res, 400, {
          error: "Field 'role' must be 'owner' or 'manager'.",
        });
      }
      const genderCheck = normalizeOptionalGender(body.gender);
      if (!genderCheck.ok) {
        return sendJson(req, res, genderCheck.status, { code: genderCheck.code, error: genderCheck.error });
      }
      if (
        body.active === undefined &&
        body.name === undefined &&
        body.role === undefined &&
        body.branchId === undefined &&
        body.gender === undefined
      ) {
        return sendJson(req, res, 400, {
          error: "Provide name, role, branchId, gender, or active to update.",
        });
      }

      const result = await updateStaffAccount({
        actor: auth.user,
        targetUserId: staffId,
        name: body.name,
        role: body.role,
        branchId: body.branchId,
        gender: genderCheck.value,
        active: body.active,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (result.notFound) {
        return sendJson(req, res, 404, { error: "Staff member not found." });
      }
      if (result.badRequest) {
        return sendJson(req, res, 400, { error: result.badRequest });
      }

      await appendAuditLog({
        actor: auth.user,
        action:
          body.active !== undefined
            ? result.staff.active
              ? "STAFF_REACTIVATED"
              : "STAFF_DEACTIVATED"
            : "STAFF_ACCOUNT_UPDATED",
        targetId: staffId,
        details: `${result.staff.email} (${result.staff.role})`,
      });

      return sendJson(req, res, 200, {
        staff: result.staff,
        sessionsInvalidated: result.sessionsInvalidated,
        revokedSessions: result.revokedSessions,
      });
    }

    if (req.method === "GET" && pathname === "/admin/audit-logs") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, {
          error: "Owner permission required to read global audit logs.",
        });
      }
      const logs = await listAuditLogs();
      return sendJson(req, res, 200, { logs });
    }

    if (req.method === "GET" && pathname === "/admin/settings") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      const store = await getStore();
      return sendJson(req, res, 200, {
        brand: store.brand || {},
        updatedAt: store.updatedAt,
      });
    }

    if (req.method === "PATCH" && pathname === "/admin/settings") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const body = await readBody(req);
      const updated = await updateBrandSettings(body);
      await appendAuditLog({
        actor: auth.user,
        action: "BRAND_SETTINGS_UPDATED",
        targetId: "default",
        details: Object.keys(body).join(", "),
      });
      return sendJson(req, res, 200, updated);
    }

    // --- B2.4–B2.7: Branch-Scoped Staff Membership, Invitations & Immutable Authz Audit ---
    const authorizeBranch = async (branchId, requiredPermission) => {
      const auth = await authenticateRequest(req);
      if (!auth) {
        sendJson(req, res, 401, { error: "Authentication required." });
        return null;
      }
      const memberships = await listUserMemberships(auth.user.id);
      const decision = evaluateBranchAuthorization({
        user: auth.user,
        memberships,
        targetBranchId: branchId,
        requiredPermission,
      });
      if (!decision.allowed) {
        sendJson(req, res, decision.status, { error: decision.reason });
        return null;
      }
      return { auth, decision };
    };

    if (req.method === "POST" && pathname === "/auth/invitations/accept") {
      const rl = await staffLoginLimiter.consume(`invite:${getClientIp()}`);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many invitation attempts. Please wait and try again." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      const rawToken = String(body.token || "").trim();
      const password = String(body.password || "");
      if (!rawToken) {
        return sendJson(req, res, 400, { error: "Invitation token is required." });
      }
      if (!isStrongPassword(password)) {
        return sendJson(req, res, 400, {
          error: "Password must be between 8 and 128 characters.",
        });
      }
      const accepted = await acceptStaffInvitation({
        rawToken,
        passwordHash: hashPassword(password),
      });
      if (!accepted) {
        return sendJson(req, res, 400, {
          error: "Invitation link is invalid, already used, or expired.",
        });
      }
      return sendJson(req, res, 200, {
        ok: true,
        membership: accepted.membership,
      });
    }

    const branchMemListMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/staff-memberships$/
    );
    if (req.method === "GET" && branchMemListMatch) {
      const branchId = decodeURIComponent(branchMemListMatch[1]);
      const ok = await authorizeBranch(branchId, "staff.view");
      if (!ok) return;
      const memberships = await listBranchMemberships(branchId);
      return sendJson(req, res, 200, { memberships });
    }

    const branchInviteMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/staff-invitations$/
    );
    if (req.method === "POST" && branchInviteMatch) {
      const branchId = decodeURIComponent(branchInviteMatch[1]);
      const ok = await authorizeBranch(branchId, "staff.manage");
      if (!ok) return;
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const name = String(body.name || "").trim();
      const role = String(body.role || "").trim();
      const genderCheck = normalizeOptionalGender(body.gender);
      if (!genderCheck.ok) {
        return sendJson(req, res, genderCheck.status, { code: genderCheck.code, error: genderCheck.error });
      }
      if (!isValidEmail(email)) {
        return sendJson(req, res, 400, { error: "Valid email address is required." });
      }
      if (!isValidOperationalRole(role)) {
        return sendJson(req, res, 400, {
          error: "Role must be branch_manager, order_handover_staff, or kitchen_staff.",
        });
      }
      const invited = await createStaffInvitation({
        actor: ok.auth.user,
        name: name || email.split("@")[0],
        email,
        branchId,
        role,
        gender: genderCheck.value ?? null,
        extraPermissions: body.extraPermissions,
        tempPasswordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      });
      if (invited.notFound === "branch") {
        return sendJson(req, res, 404, { error: "Branch not found." });
      }
      if (invited.forbidden) {
        return sendJson(req, res, 403, { error: invited.error || "Forbidden." });
      }
      return sendJson(req, res, 201, {
        invitationId: invited.invitationId,
        expiresAt: invited.expiresAt,
        membership: invited.membership,
        ...(!IS_HOSTED ? { invitationToken: invited.rawToken } : {}),
      });
    }

    const branchMemItemMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/staff-memberships\/([^/]+)$/
    );
    if (
      (req.method === "PATCH" || req.method === "DELETE") &&
      branchMemItemMatch
    ) {
      const branchId = decodeURIComponent(branchMemItemMatch[1]);
      const targetUserId = decodeURIComponent(branchMemItemMatch[2]);
      const ok = await authorizeBranch(branchId, "staff.manage");
      if (!ok) return;

      if (req.method === "DELETE") {
        const result = await updateBranchMembership({
          actor: ok.auth.user,
          branchId,
          targetUserId,
          status: "revoked",
          reason: "Revoked via API",
        });
        if (!result) {
          return sendJson(req, res, 404, { error: "Membership not found." });
        }
        if (result.forbidden) {
          return sendJson(req, res, 403, { error: result.error || "Forbidden." });
        }
        return sendJson(req, res, 200, result);
      }

      const body = await readBody(req);
      if (body.role !== undefined && !isValidOperationalRole(body.role)) {
        return sendJson(req, res, 400, {
          error: "Invalid operational role.",
        });
      }
      if (body.status !== undefined && !isValidMembershipStatus(body.status)) {
        return sendJson(req, res, 400, {
          error: "Invalid membership status.",
        });
      }
      const result = await updateBranchMembership({
        actor: ok.auth.user,
        branchId,
        targetUserId,
        role: body.role,
        status: body.status,
        extraPermissions: body.extraPermissions,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (!result) {
        return sendJson(req, res, 404, { error: "Membership not found." });
      }
      if (result.forbidden) {
        return sendJson(req, res, 403, { error: result.error || "Forbidden." });
      }
      return sendJson(req, res, 200, result);
    }

    const branchAuditMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/authz-audit-logs$/
    );
    if (req.method === "GET" && branchAuditMatch) {
      const branchId = decodeURIComponent(branchAuditMatch[1]);
      const ok = await authorizeBranch(branchId, "audit.view");
      if (!ok) return;
      const logs = await listAuthzAuditLogs(branchId, url.searchParams.get("limit"));
      return sendJson(req, res, 200, { logs });
    }

    // --- Unified Staff & Access Management Endpoints (Owner only) ---
    if (req.method === "GET" && pathname === "/admin/v1/staff-memberships") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const branchId = url.searchParams.get("branchId")?.trim() || null;
      const memberships = await listAllBranchMemberships({ branchId });
      return sendJson(req, res, 200, { memberships });
    }

    if (req.method === "GET" && pathname === "/admin/v1/staff-invitations") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const branchId = url.searchParams.get("branchId")?.trim() || null;
      const status = url.searchParams.get("status")?.trim() || "all";
      const invitations = await listStaffInvitations({ branchId, status });
      return sendJson(req, res, 200, { invitations });
    }

    const branchInviteItemMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/staff-invitations\/([^/]+)$/
    );
    if (req.method === "DELETE" && branchInviteItemMatch) {
      const branchId = decodeURIComponent(branchInviteItemMatch[1]);
      const invitationId = decodeURIComponent(branchInviteItemMatch[2]);
      const ok = await authorizeBranch(branchId, "staff.manage");
      if (!ok) return;
      const result = await revokeStaffInvitation({
        actor: ok.auth.user,
        branchId,
        invitationId,
      });
      if (result.notFound) {
        return sendJson(req, res, 404, { error: "Invitation not found." });
      }
      if (result.conflict) {
        return sendJson(req, res, 409, { error: result.error });
      }
      return sendJson(req, res, 200, result);
    }

    if (req.method === "GET" && pathname === "/admin/v1/authz-audit-logs") {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, { error: "Owner permission required." });
      }
      const branchId = url.searchParams.get("branchId")?.trim() || null;
      const logs = await listAllAuthzAuditLogs({
        branchId,
        limit: url.searchParams.get("limit"),
      });
      return sendJson(req, res, 200, { logs });
    }

    // --- B3.2–B3.7: Branch-Specific Catalogue Overrides & Immutable Price Audit ---
    const branchCatalogueMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/catalogue$/
    );
    if (req.method === "GET" && branchCatalogueMatch) {
      const branchId = decodeURIComponent(branchCatalogueMatch[1]);
      const ok = await authorizeBranch(branchId, "catalogue.view");
      if (!ok) return;
      const win = parseCatalogWindow(url.searchParams);
      const isScrollContinuation = Boolean(win && win.offset > 0);
      const store = isScrollContinuation ? await getStore() : await getFreshStore();
      if (!store.branches.some((b) => b.id === branchId)) {
        return sendJson(req, res, 404, { error: "Branch not found." });
      }
      const items = await listBranchCatalogue(branchId, store, {
        useCache: isScrollContinuation,
      });
      if (win) {
        const categories = Array.from(
          new Set(items.map((it) => it.category).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b));
        const summary = computeBranchCatalogueSummary(items);
        const filteredItems = filterBranchCatalogueItems(items, url.searchParams);
        const { items: windowItems, pagination } = sliceCatalogWindow(filteredItems, win);
        return sendJson(req, res, 200, {
          branchId,
          categories,
          items: windowItems,
          pagination,
          summary,
          updatedAt: store.updatedAt,
        });
      }
      return sendJson(req, res, 200, {
        branchId,
        items,
        updatedAt: store.updatedAt,
      });
    }

    const branchCatalogueItemMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/catalogue\/items\/([^/]+)$/
    );
    if (
      (req.method === "PATCH" || req.method === "PUT") &&
      branchCatalogueItemMatch
    ) {
      const branchId = decodeURIComponent(branchCatalogueItemMatch[1]);
      const itemId = decodeURIComponent(branchCatalogueItemMatch[2]);
      const ok = await authorizeBranch(branchId, "catalogue.manage");
      if (!ok) return;
      const body = await readBody(req);

      if (
        body.overrideRate !== undefined &&
        body.overrideRate !== null &&
        (typeof body.overrideRate !== "number" ||
          !Number.isInteger(body.overrideRate) ||
          body.overrideRate < 0)
      ) {
        return sendJson(req, res, 400, {
          error: "overrideRate must be null or a non-negative integer.",
        });
      }
      if (
        body.available !== undefined &&
        body.available !== null &&
        typeof body.available !== "boolean"
      ) {
        return sendJson(req, res, 400, {
          error: "available must be a boolean or null.",
        });
      }
      if (body.visible !== undefined && typeof body.visible !== "boolean") {
        return sendJson(req, res, 400, {
          error: "visible must be a boolean.",
        });
      }
      if (
        body.stockQty !== undefined &&
        body.stockQty !== null &&
        (typeof body.stockQty !== "number" ||
          !Number.isInteger(body.stockQty) ||
          body.stockQty < 0 ||
          body.stockQty > 100000)
      ) {
        return sendJson(req, res, 400, {
          error: "stockQty must be null or a whole number between 0 and 100000.",
        });
      }
      if (
        body.stockDelta !== undefined &&
        body.stockDelta !== null &&
        (typeof body.stockDelta !== "number" ||
          !Number.isInteger(body.stockDelta) ||
          Math.abs(body.stockDelta) > 10000)
      ) {
        return sendJson(req, res, 400, {
          error: "stockDelta must be a whole number between -10000 and 10000.",
        });
      }
      if (
        body.lowStockThreshold !== undefined &&
        body.lowStockThreshold !== null &&
        (typeof body.lowStockThreshold !== "number" ||
          !Number.isInteger(body.lowStockThreshold) ||
          body.lowStockThreshold < 0 ||
          body.lowStockThreshold > 10000)
      ) {
        return sendJson(req, res, 400, {
          error: "lowStockThreshold must be a whole number between 0 and 10000.",
        });
      }

      const result = await upsertBranchItemOverride({
        actor: ok.auth.user,
        branchId,
        itemId,
        overrideRate: body.overrideRate,
        available: body.available,
        visible: body.visible,
        stockQty: body.stockQty,
        stockDelta: body.stockDelta,
        lowStockThreshold: body.lowStockThreshold,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (result.invalidStockDelta) {
        return sendJson(req, res, 409, {
          code: "INVALID_STOCK_DELTA",
          error: result.error,
        });
      }
      if (result.notFound === "branch") {
        return sendJson(req, res, 404, { error: "Branch not found." });
      }
      if (result.notFound === "item") {
        return sendJson(req, res, 404, { error: "Menu item not found." });
      }
      const [singleItems, overrides] = await Promise.all([
        getMenuItemsByIds([itemId]),
        loadBranchOverrides(branchId),
      ]);
      const baseItem = singleItems[0];
      const effectiveItem = baseItem
        ? {
            ...withBranchCatalogueAliases(
              resolveEffectiveItem({
                item: baseItem,
                itemOverride: result.override,
                variantOverridesById: overrides.variantOverridesById,
              })
            ),
            branchOverride: result.override,
          }
        : null;
      return sendJson(req, res, 200, {
        ...result,
        ...(effectiveItem ? { item: effectiveItem } : {}),
        updatedAt: result.override?.updatedAt ?? new Date().toISOString(),
      });
    }

    const branchCatalogueVariantMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/catalogue\/variants\/([^/]+)$/
    );
    if (
      (req.method === "PATCH" || req.method === "PUT") &&
      branchCatalogueVariantMatch
    ) {
      const branchId = decodeURIComponent(branchCatalogueVariantMatch[1]);
      const variantId = decodeURIComponent(branchCatalogueVariantMatch[2]);
      const ok = await authorizeBranch(branchId, "catalogue.manage");
      if (!ok) return;
      const body = await readBody(req);

      if (
        body.overrideRate !== undefined &&
        body.overrideRate !== null &&
        (typeof body.overrideRate !== "number" ||
          !Number.isInteger(body.overrideRate) ||
          body.overrideRate < 0)
      ) {
        return sendJson(req, res, 400, {
          error: "overrideRate must be null or a non-negative integer.",
        });
      }
      if (
        body.available !== undefined &&
        body.available !== null &&
        typeof body.available !== "boolean"
      ) {
        return sendJson(req, res, 400, {
          error: "available must be a boolean or null.",
        });
      }
      if (
        body.stockQty !== undefined &&
        body.stockQty !== null &&
        (typeof body.stockQty !== "number" ||
          !Number.isInteger(body.stockQty) ||
          body.stockQty < 0 ||
          body.stockQty > 100000)
      ) {
        return sendJson(req, res, 400, {
          error: "stockQty must be null or a whole number between 0 and 100000.",
        });
      }
      if (
        body.stockDelta !== undefined &&
        body.stockDelta !== null &&
        (typeof body.stockDelta !== "number" ||
          !Number.isInteger(body.stockDelta) ||
          Math.abs(body.stockDelta) > 10000)
      ) {
        return sendJson(req, res, 400, {
          error: "stockDelta must be a whole number between -10000 and 10000.",
        });
      }
      if (
        body.lowStockThreshold !== undefined &&
        body.lowStockThreshold !== null &&
        (typeof body.lowStockThreshold !== "number" ||
          !Number.isInteger(body.lowStockThreshold) ||
          body.lowStockThreshold < 0 ||
          body.lowStockThreshold > 10000)
      ) {
        return sendJson(req, res, 400, {
          error: "lowStockThreshold must be a whole number between 0 and 10000.",
        });
      }

      const result = await upsertBranchVariantOverride({
        actor: ok.auth.user,
        branchId,
        variantId,
        overrideRate: body.overrideRate,
        available: body.available,
        stockQty: body.stockQty,
        stockDelta: body.stockDelta,
        lowStockThreshold: body.lowStockThreshold,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (result.invalidStockDelta) {
        return sendJson(req, res, 409, {
          code: "INVALID_STOCK_DELTA",
          error: result.error,
        });
      }
      if (result.invalidVariantId) {
        return sendJson(req, res, 400, {
          error: "variantId must be a positive integer.",
        });
      }
      if (result.notFound === "branch") {
        return sendJson(req, res, 404, { error: "Branch not found." });
      }
      if (result.notFound === "variant") {
        return sendJson(req, res, 404, { error: "Variant not found." });
      }
      return sendJson(req, res, 200, result);
    }

    const branchCatalogueBulkInvMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/catalogue\/bulk-inventory$/
    );
    if (req.method === "POST" && branchCatalogueBulkInvMatch) {
      const branchId = decodeURIComponent(branchCatalogueBulkInvMatch[1]);
      const ok = await authorizeBranch(branchId, "catalogue.manage");
      if (!ok) return;
      const body = await readBody(req);
      if (!Array.isArray(body.itemIds)) {
        return sendJson(req, res, 400, { error: "itemIds array is required." });
      }
      if (body.visible !== undefined && typeof body.visible !== "boolean") {
        return sendJson(req, res, 400, { error: "visible must be a boolean." });
      }
      if (
        body.available !== undefined &&
        body.available !== null &&
        typeof body.available !== "boolean"
      ) {
        return sendJson(req, res, 400, { error: "available must be a boolean or null." });
      }
      const result = await bulkUpdateBranchInventory({
        actor: ok.auth.user,
        branchId,
        itemIds: body.itemIds,
        visible: body.visible,
        available: body.available,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, { error: result.error });
      }
      return sendJson(req, res, 200, result);
    }

    const branchInvMovementsMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/inventory\/movements$/
    );
    if (req.method === "GET" && branchInvMovementsMatch) {
      const branchId = decodeURIComponent(branchInvMovementsMatch[1]);
      const ok = await authorizeBranch(branchId, "catalogue.view");
      if (!ok) return;
      const movements = await listBranchInventoryMovements({
        branchId,
        itemId: url.searchParams.get("itemId") || null,
        limit: url.searchParams.get("limit"),
      });
      return sendJson(req, res, 200, { branchId, movements });
    }

    const branchCatalogueAuditMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/catalogue\/audit-logs$/
    );
    if (req.method === "GET" && branchCatalogueAuditMatch) {
      const branchId = decodeURIComponent(branchCatalogueAuditMatch[1]);
      const ok = await authorizeBranch(branchId, "audit.view");
      if (!ok) return;
      const logs = await listCataloguePriceAuditLogs(
        branchId,
        url.searchParams.get("limit")
      );
      return sendJson(req, res, 200, { logs });
    }

    // --- Unified Pricing: Global Variant Rate, Atomic Bulk Updates & Audit History ---
    const globalPricingVariantMatch = pathname.match(
      /^\/admin\/v1\/pricing\/variants\/([^/]+)$/
    );
    if (
      (req.method === "PATCH" || req.method === "PUT") &&
      globalPricingVariantMatch
    ) {
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      if (auth.user.role !== "owner") {
        return sendJson(req, res, 403, {
          error: "Owner permission required to modify global variant base prices.",
        });
      }
      const variantId = decodeURIComponent(globalPricingVariantMatch[1]);
      const body = await readBody(req);
      if (!isValidPriceRate(body.overrideRate)) {
        return sendJson(req, res, 400, {
          error: "overrideRate must be null or a non-negative whole number.",
        });
      }
      const result = await updateGlobalVariantRate({
        actor: auth.user,
        variantId,
        overrideRate: body.overrideRate,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (result.invalidVariantId) {
        return sendJson(req, res, 400, { error: "variantId must be a positive integer." });
      }
      if (result.notFound === "variant") {
        return sendJson(req, res, 404, { error: "Variant not found." });
      }
      return sendJson(req, res, 200, result);
    }

    if (req.method === "POST" && pathname === "/admin/v1/pricing/bulk") {
      const body = await readBody(req, 512 * 1024);
      const validation = validateBulkPricingRequest(body);
      if (!validation.ok) {
        return sendJson(req, res, validation.status, {
          error: validation.error,
          ...(validation.errors ? { errors: validation.errors } : {}),
        });
      }
      const { scope, branchId, updates, reason } = validation.value;
      let actor = null;
      if (scope === "global") {
        const auth = await authenticateRequest(req);
        if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
        if (auth.user.role !== "owner") {
          return sendJson(req, res, 403, {
            error: "Owner permission required for global base-price bulk updates.",
          });
        }
        actor = auth.user;
      } else {
        const ok = await authorizeBranch(branchId, "catalogue.manage");
        if (!ok) return;
        actor = ok.auth.user;
      }
      const result = await applyBulkPricingUpdates({
        actor,
        scope,
        branchId,
        updates,
        dryRun: body.dryRun === true,
        reason,
      });
      return sendJson(req, res, result.status || 200, result);
    }

    if (req.method === "GET" && pathname === "/admin/v1/pricing/audit-logs") {
      const scopeParam = String(url.searchParams.get("scope") || "all").toLowerCase();
      const scope = scopeParam === "global" || scopeParam === "branch" ? scopeParam : "all";
      const branchIdParam = url.searchParams.get("branchId")?.trim() || null;
      const entityTypeParam = url.searchParams.get("entityType")?.trim() || null;
      const limit = url.searchParams.get("limit");

      if (scope === "branch" && branchIdParam) {
        const ok = await authorizeBranch(branchIdParam, "audit.view");
        if (!ok) return;
      } else {
        const auth = await authenticateRequest(req);
        if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
        if (auth.user.role !== "owner") {
          return sendJson(req, res, 403, {
            error: "Owner permission required for global or cross-branch price history.",
          });
        }
      }

      const logs = await listUnifiedCataloguePriceAuditLogs({
        scope,
        branchId: branchIdParam,
        entityType: entityTypeParam,
        limit,
      });
      return sendJson(req, res, 200, { logs });
    }

    // --- B4.2–B4.5: Canonical V1 Order Review & Lifecycle Endpoints ---
    const branchOrdersListMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/orders$/
    );
    if (req.method === "GET" && branchOrdersListMatch) {
      const branchId = decodeURIComponent(branchOrdersListMatch[1]);
      const ok = await authorizeBranch(branchId, "orders.view");
      if (!ok) return;
      const orders = await listOrders(branchId);
      return sendJson(req, res, 200, { orders });
    }

    const branchOrdersAuditMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/orders\/audit-logs$/
    );
    if (req.method === "GET" && branchOrdersAuditMatch) {
      const branchId = decodeURIComponent(branchOrdersAuditMatch[1]);
      const ok = await authorizeBranch(branchId, "audit.view");
      if (!ok) return;
      const logs = await listOrderLifecycleAuditLogs(
        branchId,
        null,
        url.searchParams.get("limit")
      );
      return sendJson(req, res, 200, { logs });
    }

    const branchOrderAuditMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/orders\/([^/]+)\/audit-logs$/
    );
    if (req.method === "GET" && branchOrderAuditMatch) {
      const branchId = decodeURIComponent(branchOrderAuditMatch[1]);
      const orderId = decodeURIComponent(branchOrderAuditMatch[2]);
      const ok = await authorizeBranch(branchId, "audit.view");
      if (!ok) return;
      const logs = await listOrderLifecycleAuditLogs(
        branchId,
        orderId,
        url.searchParams.get("limit")
      );
      return sendJson(req, res, 200, { logs });
    }

    const branchOrderPaymentCollectMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/orders\/([^/]+)\/payment\/collect$/
    );
    if (req.method === "POST" && branchOrderPaymentCollectMatch) {
      const branchId = decodeURIComponent(branchOrderPaymentCollectMatch[1]);
      const orderId = decodeURIComponent(branchOrderPaymentCollectMatch[2]);
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      const memberships = await listUserMemberships(auth.user.id);
      const canHandover = evaluateBranchAuthorization({
        user: auth.user,
        memberships,
        targetBranchId: branchId,
        requiredPermission: "orders.handover",
      });
      const canReview = evaluateBranchAuthorization({
        user: auth.user,
        memberships,
        targetBranchId: branchId,
        requiredPermission: "orders.review",
      });
      if (!canHandover.allowed && !canReview.allowed) {
        return sendJson(req, res, canReview.status || 403, {
          error: canReview.reason || "Permission denied for payment collection.",
        });
      }
      const body = await readBody(req);
      const idempotencyKey =
        req.headers["idempotency-key"] ??
        (typeof body.idempotencyKey === "string" ? body.idempotencyKey : null);
      const result = await collectOrderPayment({
        orderId,
        branchId,
        actorType: "staff",
        actor: auth.user,
        amountInr: body.amountInr,
        note: typeof body.note === "string" ? body.note : null,
        idempotencyKey,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      if (!result.idempotentReplay) {
        await appendAuditLog({
          actor: auth.user,
          action: "PAYMENT_COLLECTED",
          targetId: orderId,
          details: `${result.paymentMethod} INR ${result.amountInr}`,
        });
      } else {
        res.setHeader("Idempotent-Replayed", "true");
      }
      return sendJson(req, res, 200, {
        ok: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        eventId: result.eventId,
        orderId: result.orderId,
        paymentMethod: result.paymentMethod,
        paymentStatus: result.paymentStatus,
        amountInr: result.amountInr,
        paidAt: result.paidAt,
        order: result.order,
      });
    }

    const branchOrderPaymentEventsMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/orders\/([^/]+)\/payment-events$/
    );
    if (req.method === "GET" && branchOrderPaymentEventsMatch) {
      const branchId = decodeURIComponent(branchOrderPaymentEventsMatch[1]);
      const orderId = decodeURIComponent(branchOrderPaymentEventsMatch[2]);
      const ok = await authorizeBranch(branchId, "orders.view");
      if (!ok) return;
      const events = await listPaymentEvents(
        branchId,
        orderId,
        url.searchParams.get("limit")
      );
      return sendJson(req, res, 200, { events });
    }

    // --- Staff-Assisted Order Creation (orders.create_assisted) ---
    // Reuses the canonical createOrder() lifecycle, server-authoritative pricing,
    // branch inventory reservation, idempotency, and audit logging without a separate lifecycle.
    const branchAssistedOrderMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/orders\/assisted$/
    );
    if (req.method === "POST" && branchAssistedOrderMatch) {
      const branchId = decodeURIComponent(branchAssistedOrderMatch[1]);
      const ok = await authorizeBranch(branchId, "orders.create_assisted");
      if (!ok) return;

      if (!isV1ParticipatingBranch(branchId)) {
        return sendJson(req, res, 409, {
          code: "BRANCH_EXCLUDED_V1",
          error: "This branch is excluded from MFC V1 ordering.",
        });
      }

      const body = await readBody(req);
      const fulfillment = String(body.fulfillment || "").trim();
      const customerName = String(body.customerName || "").trim();
      const customerPhone = String(body.customerPhone || "").replace(/\s+/g, "");
      const deliveryAddress = String(body.deliveryAddress || "").trim();
      const instructions = String(body.instructions || "").trim();
      const rawCustomerId =
        typeof body.customerId === "string" && body.customerId.trim()
          ? body.customerId.trim()
          : null;
      const dineInSessionId =
        fulfillment === "dine_in" && typeof body.dineInSessionId === "string" && body.dineInSessionId.trim()
          ? body.dineInSessionId.trim()
          : null;
      const dineInTableId =
        fulfillment === "dine_in" && typeof body.dineInTableId === "string" && body.dineInTableId.trim()
          ? body.dineInTableId.trim()
          : null;

      if (!["pickup", "delivery", "dine_in"].includes(fulfillment)) {
        return sendJson(req, res, 400, {
          error: "Fulfillment must be 'pickup', 'delivery', or 'dine_in'.",
        });
      }
      if (fulfillment === "dine_in" && !dineInSessionId) {
        return sendJson(req, res, 400, {
          code: "DINE_IN_SESSION_REQUIRED",
          error: "An active dine-in session is required for dine-in assisted orders.",
        });
      }
      if (customerName.length < 2) {
        return sendJson(req, res, 400, { error: "Customer name must be at least 2 characters." });
      }
      if (!/^(\+91)?[6-9]\d{9}$/.test(customerPhone)) {
        return sendJson(req, res, 400, {
          error: "Enter a valid 10-digit Indian mobile number.",
        });
      }
      if (fulfillment === "delivery" && deliveryAddress.length < 6) {
        return sendJson(req, res, 400, {
          error: "Delivery address must be at least 6 characters.",
        });
      }

      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (rawItems.length === 0) {
        return sendJson(req, res, 400, { error: "Select at least one menu item." });
      }

      const store = await getFreshStore();
      const branch = store.branches.find((b) => b.id === branchId) ?? null;
      if (!branch) {
        return sendJson(req, res, 404, { error: "Branch not found." });
      }
      if (branch.active === false) {
        return sendJson(req, res, 409, {
          code: "BRANCH_INACTIVE",
          error: "This branch is currently not accepting orders.",
        });
      }

      const rawPaymentMethod =
        body.paymentMethod !== undefined && body.paymentMethod !== null
          ? String(body.paymentMethod).trim().toLowerCase()
          : "";
      const payment = resolveOrderPayment({
        fulfillment,
        requestedPaymentMethod: rawPaymentMethod || undefined,
      });
      if (!payment.ok) {
        return sendJson(req, res, payment.status, {
          code: payment.code,
          error: payment.error,
        });
      }

      const orderCouponCode = normalizeCouponCode(body.couponCode);
      const rawIdempotencyKey =
        req.headers["idempotency-key"] ?? body.idempotencyKey;
      const trimmedIdempotencyKey =
        typeof rawIdempotencyKey === "string" && rawIdempotencyKey.trim()
          ? rawIdempotencyKey.trim().slice(0, 96)
          : null;
      const idempotencyKey = trimmedIdempotencyKey
        ? `assisted:${branchId}:${trimmedIdempotencyKey}`
        : null;

      const idempotencyFingerprint = computeOrderFingerprint({
        branchId: branch.id,
        fulfillment,
        customerId: rawCustomerId || `staff:${ok.auth.user.id}`,
        dineInSessionId,
        dineInTableId,
        couponCode: orderCouponCode,
        customerName,
        customerPhone,
        deliveryAddress: fulfillment === "delivery" ? deliveryAddress : "",
        instructions,
        items: rawItems.map((it) => ({
          productId: it?.productId,
          packMultiplier: it?.packMultiplier,
          quantity: it?.quantity,
          branchId: branch.id,
        })),
      });

      if (idempotencyKey) {
        const replay = await getOrderByIdempotencyKey(idempotencyKey);
        if (replay?.order) {
          if (replay.order.branchId !== branch.id) {
            return sendJson(req, res, 409, {
              code: "IDEMPOTENCY_KEY_CONFLICT",
              error: "Idempotency key cannot be reused across branches.",
            });
          }
          if (
            replay.idempotencyFingerprint &&
            replay.idempotencyFingerprint !== idempotencyFingerprint
          ) {
            return sendJson(req, res, 409, {
              code: "IDEMPOTENCY_KEY_CONFLICT",
              error: "Idempotency key already used with different order details.",
            });
          }
          return sendJson(req, res, 200, {
            order: replay.order,
            idempotentReplay: true,
          });
        }
      }

      const branchOverrides = await loadBranchOverrides(branch.id);
      const lines = [];
      let knownSubtotal = 0;
      let hasUnlistedRates = false;

      for (const reqItem of rawItems) {
        const qty = Number(reqItem?.quantity);
        if (!Number.isInteger(qty) || qty <= 0 || qty > 50) {
          return sendJson(req, res, 400, {
            error: "Every item quantity must be a whole number between 1 and 50.",
          });
        }
        const menuItem = store.menu.find((m) => m.id === reqItem?.productId);
        if (!menuItem) {
          return sendJson(req, res, 409, {
            code: "INVALID_PRODUCT",
            error: `Menu item '${String(reqItem?.productId || "")}' does not exist.`,
          });
        }
        const priced = resolveEffectiveLinePrice({
          item: menuItem,
          itemOverride: branchOverrides.itemOverridesById.get(menuItem.id) ?? null,
          variantOverridesById: branchOverrides.variantOverridesById,
          packMultiplier: reqItem?.packMultiplier,
          quantity: qty,
        });
        if (!priced.ok) {
          return sendJson(req, res, priced.status, {
            ...(priced.code ? { code: priced.code } : {}),
            error: priced.error,
          });
        }
        const lineSubtotal = priced.unitRate !== null ? priced.unitRate * qty : null;
        if (lineSubtotal !== null) {
          knownSubtotal += lineSubtotal;
        } else {
          hasUnlistedRates = true;
        }
        lines.push({
          branchId: branch.id,
          productId: menuItem.id,
          name: menuItem.name,
          quantity: qty,
          unitRate: priced.unitRate,
          unit: priced.unit,
          rateLabel:
            priced.unitRate !== null
              ? `₹${priced.unitRate} ${priced.unit}`
              : formatMenuItemRate(menuItem),
          lineSubtotal,
          variantId: priced.variantId ?? null,
          packMultiplier: priced.multiplier ?? 1,
          priceSource: priced.priceSource ?? null,
        });
      }

      const now = new Date().toISOString();
      const orderId = generateUniqueOrderId(branch);
      const order = {
        id: orderId,
        branchId: branch.id,
        branchName: branch.shortName,
        branchPhone: branch.primaryPhone,
        fulfillment,
        paymentMethod: payment.paymentMethod,
        paymentStatus: payment.paymentStatus,
        customerName,
        customerPhone,
        ...(rawCustomerId ? { customerId: rawCustomerId } : {}),
        ...(dineInSessionId ? { dineInSessionId } : {}),
        deliveryAddress: fulfillment === "delivery" ? deliveryAddress : undefined,
        instructions: instructions || undefined,
        lines,
        knownSubtotal,
        hasUnlistedRates,
        status: INITIAL_ORDER_STATUS,
        customerMessage: ORDER_STATUS_MESSAGES.SUBMITTED,
        events: [
          {
            status: INITIAL_ORDER_STATUS,
            message: `Staff-assisted order created by ${ok.auth.user.name || ok.auth.user.email}.`,
            reason: "staff_assisted_order",
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      const accessToken = crypto.randomBytes(24).toString("hex");
      const accessTokenHash = sha256(accessToken);
      const orderMenuById = new Map((store.menu || []).map((m) => [m.id, m]));
      const offerLines = lines.map((l) => ({
        ...l,
        categoryId: orderMenuById.get(l.productId)?.category ?? null,
      }));
      const branchMetaById = new Map([
        [branch.id, { shortName: branch.shortName, primaryPhone: branch.primaryPhone }],
      ]);

      try {
        const savedOrder = await createOrder(order, {
          idempotencyKey,
          idempotencyFingerprint,
          accessTokenHash,
          customerId: rawCustomerId,
          allowStaffAssisted: true,
          staffActor: ok.auth.user,
          dineInSessionId,
          dineInTableId,
          couponCode: orderCouponCode,
          offerLines,
          offerBranchIds: [branch.id],
          branchMetaById,
        });

        await appendAuditLog({
          actor: ok.auth.user,
          action: "ASSISTED_ORDER_CREATED",
          targetId: savedOrder.id,
          details: `branch=${branch.id}; fulfillment=${fulfillment}; customerId=${rawCustomerId || "walk_in"}; phone=${customerPhone}; subtotal=${knownSubtotal}; items=${lines.length}`,
        });

        return sendJson(req, res, 201, {
          order: savedOrder,
          branchId: branch.id,
          createdBy: {
            id: ok.auth.user.id,
            email: ok.auth.user.email,
            role: ok.auth.user.role,
          },
        });
      } catch (err) {
        if (err?.code === "23505" && idempotencyKey) {
          const replay = await getOrderByIdempotencyKey(idempotencyKey);
          if (replay?.order && replay.order.branchId === branch.id) {
            return sendJson(req, res, 200, {
              order: replay.order,
              idempotentReplay: true,
            });
          }
          return sendJson(req, res, 409, {
            code: "IDEMPOTENCY_KEY_CONFLICT",
            error: "Order with this idempotency key already exists.",
          });
        }
        if (err?.httpStatus) {
          return sendJson(req, res, err.httpStatus, {
            ...(err.code ? { code: err.code } : {}),
            error: err.message,
          });
        }
        throw err;
      }
    }

    const branchOrderActionMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/orders\/([^/]+)\/(accept|reject)$/
    );
    if (req.method === "POST" && branchOrderActionMatch) {
      const branchId = decodeURIComponent(branchOrderActionMatch[1]);
      const orderId = decodeURIComponent(branchOrderActionMatch[2]);
      const action = branchOrderActionMatch[3];
      const ok = await authorizeBranch(branchId, "orders.review");
      if (!ok) return;
      const body = await readBody(req);
      const nextStatus = action === "accept" ? "ACCEPTED" : "REJECTED";
      const result = await transitionOrderStatus({
        orderId,
        branchId,
        nextStatus,
        expectedCurrentStatus: body.expectedStatus ?? body.expectedCurrentStatus,
        actor: ok.auth.user,
        reason: typeof body.reason === "string" ? body.reason : null,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
          ...(result.from ? { from: result.from } : {}),
          ...(result.to ? { to: result.to } : {}),
        });
      }
      await appendAuditLog({
        actor: ok.auth.user,
        action: `ORDER_${nextStatus}`,
        targetId: orderId,
        details: `${result.transition.from} -> ${result.transition.to}${result.transition.reason ? ` (${result.transition.reason})` : ""}`,
      });
      return sendJson(req, res, 200, {
        order: result.order,
        transition: result.transition,
      });
    }

    // --- B5.2–B5.7: Kitchen Queue, Dining Tables & Dine-In Sessions ---
    const branchTablesMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/tables$/
    );
    if (req.method === "GET" && branchTablesMatch) {
      const branchId = decodeURIComponent(branchTablesMatch[1]);
      const ok = await authorizeBranch(branchId, "tables.view");
      if (!ok) return;
      const tables = await listDiningTables(branchId);
      return sendJson(req, res, 200, { tables });
    }
    if (req.method === "POST" && branchTablesMatch) {
      const branchId = decodeURIComponent(branchTablesMatch[1]);
      const ok = await authorizeBranch(branchId, "tables.manage");
      if (!ok) return;
      const body = await readBody(req);
      const tableCode = String(body.tableCode || "").trim().slice(0, 32);
      const label = String(body.label || tableCode).trim().slice(0, 80);
      const capacity = Number(body.capacity);
      if (!tableCode || !Number.isInteger(capacity) || capacity <= 0 || capacity > 50) {
        return sendJson(req, res, 400, {
          error: "tableCode and integer capacity (1–50) are required.",
        });
      }
      const section =
        typeof body.section === "string" && body.section.trim()
          ? body.section.trim().slice(0, 60)
          : "Main Floor";
      const floorOrder =
        body.floorOrder !== undefined ? Number(body.floorOrder) : 0;
      if (!Number.isInteger(floorOrder) || floorOrder < 0 || floorOrder > 9999) {
        return sendJson(req, res, 400, {
          error: "floorOrder must be an integer between 0 and 9999.",
        });
      }
      const parsePos = (val, name) => {
        if (val === undefined || val === null || val === "") return { ok: true, value: null };
        const n = Number(val);
        if (!Number.isInteger(n) || n < 0 || n > 100) {
          return { ok: false, error: `${name} must be an integer between 0 and 100.` };
        }
        return { ok: true, value: n };
      };
      const posXRes = parsePos(body.posX, "posX");
      if (!posXRes.ok) return sendJson(req, res, 400, { error: posXRes.error });
      const posYRes = parsePos(body.posY, "posY");
      if (!posYRes.ok) return sendJson(req, res, 400, { error: posYRes.error });

      const resTbl = await createDiningTable({
        branchId,
        tableCode,
        label,
        capacity,
        section,
        floorOrder,
        posX: posXRes.value,
        posY: posYRes.value,
        available: body.available !== undefined ? Boolean(body.available) : true,
        active: body.active !== undefined ? Boolean(body.active) : true,
      });
      if (resTbl.notFound === "branch") {
        return sendJson(req, res, 404, { error: "Branch not found." });
      }
      if (resTbl.conflict) {
        return sendJson(req, res, 409, {
          code: "DUPLICATE_TABLE_CODE",
          error: "A table with this tableCode already exists in this branch.",
        });
      }
      return sendJson(req, res, 201, { table: resTbl.table });
    }

    const branchTableItemMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/tables\/([^/]+)$/
    );
    if (req.method === "PATCH" && branchTableItemMatch) {
      const branchId = decodeURIComponent(branchTableItemMatch[1]);
      const tableId = decodeURIComponent(branchTableItemMatch[2]);
      const ok = await authorizeBranch(branchId, "tables.manage");
      if (!ok) return;
      const body = await readBody(req);
      if (
        body.capacity !== undefined &&
        (!Number.isInteger(body.capacity) || body.capacity <= 0 || body.capacity > 50)
      ) {
        return sendJson(req, res, 400, {
          error: "capacity must be an integer between 1 and 50.",
        });
      }
      if (body.available !== undefined && typeof body.available !== "boolean") {
        return sendJson(req, res, 400, { error: "available must be a boolean." });
      }
      if (body.active !== undefined && typeof body.active !== "boolean") {
        return sendJson(req, res, 400, { error: "active must be a boolean." });
      }
      if (
        body.tableCode !== undefined &&
        (typeof body.tableCode !== "string" || !body.tableCode.trim() || body.tableCode.trim().length > 32)
      ) {
        return sendJson(req, res, 400, {
          error: "tableCode must be a non-empty string up to 32 characters.",
        });
      }
      if (
        body.floorOrder !== undefined &&
        (!Number.isInteger(body.floorOrder) || body.floorOrder < 0 || body.floorOrder > 9999)
      ) {
        return sendJson(req, res, 400, {
          error: "floorOrder must be an integer between 0 and 9999.",
        });
      }
      const parsePatchPos = (val, name) => {
        if (val === undefined) return { ok: true, value: undefined };
        if (val === null || val === "") return { ok: true, value: null };
        const n = Number(val);
        if (!Number.isInteger(n) || n < 0 || n > 100) {
          return { ok: false, error: `${name} must be an integer between 0 and 100.` };
        }
        return { ok: true, value: n };
      };
      const posXRes = parsePatchPos(body.posX, "posX");
      if (!posXRes.ok) return sendJson(req, res, 400, { error: posXRes.error });
      const posYRes = parsePatchPos(body.posY, "posY");
      if (!posYRes.ok) return sendJson(req, res, 400, { error: posYRes.error });

      const result = await updateDiningTable({
        branchId,
        tableId,
        tableCode: typeof body.tableCode === "string" ? body.tableCode.trim().slice(0, 32) : undefined,
        label: typeof body.label === "string" ? body.label.trim().slice(0, 80) : undefined,
        capacity: body.capacity,
        section:
          typeof body.section === "string" && body.section.trim()
            ? body.section.trim().slice(0, 60)
            : undefined,
        floorOrder: body.floorOrder,
        posX: posXRes.value,
        posY: posYRes.value,
        available: body.available,
        active: body.active,
      });
      if (result.notFound) {
        return sendJson(req, res, 404, { error: "Dining table not found." });
      }
      if (result.conflict) {
        return sendJson(req, res, 409, {
          code: result.conflict,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, { table: result.table });
    }

    const branchSessionsMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/dine-in-sessions$/
    );
    if (req.method === "GET" && branchSessionsMatch) {
      const branchId = decodeURIComponent(branchSessionsMatch[1]);
      const ok = await authorizeBranch(branchId, "tables.view");
      if (!ok) return;
      const statusFilter = url.searchParams.get("status");
      const sessions = await listDineInSessions(branchId, {
        status: statusFilter === "OPEN" || statusFilter === "CLOSED" ? statusFilter : null,
      });
      return sendJson(req, res, 200, { sessions });
    }
    if (req.method === "POST" && branchSessionsMatch) {
      const branchId = decodeURIComponent(branchSessionsMatch[1]);
      const ok = await authorizeBranch(branchId, "tables.manage");
      if (!ok) return;
      const body = await readBody(req);
      const tableId = String(body.tableId || "").trim();
      const guestCount = body.guestCount !== undefined ? Number(body.guestCount) : 1;
      if (!tableId || !Number.isInteger(guestCount) || guestCount <= 0 || guestCount > 50) {
        return sendJson(req, res, 400, {
          error: "tableId and integer guestCount (1–50) are required.",
        });
      }
      const opened = await openDineInSession({
        branchId,
        tableId,
        customerId: typeof body.customerId === "string" ? body.customerId.trim() || null : null,
        guestCount,
        actor: ok.auth.user,
        notes: typeof body.notes === "string" ? body.notes : null,
      });
      if (!opened.ok) {
        return sendJson(req, res, opened.status, {
          code: opened.code,
          error: opened.error,
        });
      }
      return sendJson(req, res, 201, { session: opened.session });
    }

    const branchSessionDetailMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/dine-in-sessions\/([^/]+)$/
    );
    if (req.method === "GET" && branchSessionDetailMatch) {
      const branchId = decodeURIComponent(branchSessionDetailMatch[1]);
      const sessionId = decodeURIComponent(branchSessionDetailMatch[2]);
      const ok = await authorizeBranch(branchId, "tables.view");
      if (!ok) return;
      const session = await getDineInSession(branchId, sessionId);
      if (!session) {
        return sendJson(req, res, 404, { error: "Dine-in session not found." });
      }
      return sendJson(req, res, 200, { session });
    }

    const branchSessionCloseMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/dine-in-sessions\/([^/]+)\/close$/
    );
    if (req.method === "POST" && branchSessionCloseMatch) {
      const branchId = decodeURIComponent(branchSessionCloseMatch[1]);
      const sessionId = decodeURIComponent(branchSessionCloseMatch[2]);
      const ok = await authorizeBranch(branchId, "tables.manage");
      if (!ok) return;
      const body = await readBody(req);
      const closed = await closeDineInSession({
        branchId,
        sessionId,
        actor: ok.auth.user,
        notes: typeof body.notes === "string" ? body.notes : null,
      });
      if (!closed.ok) {
        return sendJson(req, res, closed.status, {
          code: closed.code,
          error: closed.error,
        });
      }
      return sendJson(req, res, 200, { session: closed.session });
    }

    const branchKitchenListMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/kitchen\/tickets$/
    );
    if (req.method === "GET" && branchKitchenListMatch) {
      const branchId = decodeURIComponent(branchKitchenListMatch[1]);
      const ok = await authorizeBranch(branchId, "kitchen.view");
      if (!ok) return;
      const statusParam = url.searchParams.get("status");
      const tickets = await listKitchenTickets(branchId, {
        status: isValidKitchenStatus(statusParam) ? statusParam : null,
      });
      return sendJson(req, res, 200, { tickets });
    }

    const branchKitchenDetailMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/kitchen\/tickets\/([^/]+)$/
    );
    if (req.method === "GET" && branchKitchenDetailMatch) {
      const branchId = decodeURIComponent(branchKitchenDetailMatch[1]);
      const ticketId = decodeURIComponent(branchKitchenDetailMatch[2]);
      const ok = await authorizeBranch(branchId, "kitchen.view");
      if (!ok) return;
      const ticket = await getKitchenTicket(branchId, ticketId);
      if (!ticket) {
        return sendJson(req, res, 404, { error: "Kitchen ticket not found." });
      }
      return sendJson(req, res, 200, { ticket });
    }

    const branchKitchenEventsMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/kitchen\/tickets\/([^/]+)\/events$/
    );
    if (req.method === "GET" && branchKitchenEventsMatch) {
      const branchId = decodeURIComponent(branchKitchenEventsMatch[1]);
      const ticketId = decodeURIComponent(branchKitchenEventsMatch[2]);
      const ok = await authorizeBranch(branchId, "kitchen.view");
      if (!ok) return;
      const events = await listKitchenTicketEvents(
        branchId,
        ticketId,
        url.searchParams.get("limit")
      );
      return sendJson(req, res, 200, { events });
    }

    const branchKitchenTransitionMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/kitchen\/tickets\/([^/]+)\/transition$/
    );
    if (req.method === "POST" && branchKitchenTransitionMatch) {
      const branchId = decodeURIComponent(branchKitchenTransitionMatch[1]);
      const ticketId = decodeURIComponent(branchKitchenTransitionMatch[2]);
      const ok = await authorizeBranch(branchId, "kitchen.transition");
      if (!ok) return;
      const body = await readBody(req);
      const result = await transitionKitchenTicket({
        branchId,
        ticketId,
        nextStatus: String(body.status || "").trim(),
        expectedCurrentStatus: body.expectedStatus ?? body.expectedCurrentStatus,
        actor: ok.auth.user,
        note: typeof body.note === "string" ? body.note : null,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
          ...(result.from ? { from: result.from } : {}),
          ...(result.to ? { to: result.to } : {}),
        });
      }
      return sendJson(req, res, 200, {
        ticket: result.ticket,
        transition: result.transition,
      });
    }

    // --- B6.5 & B6.6: Verification Code Issuance (authorized customer/order-token holder ONLY) ---
    const orderVerifyCodeMatch = pathname.match(/^\/orders\/([^/]+)\/verification-code$/);
    if (req.method === "POST" && orderVerifyCodeMatch) {
      const orderId = decodeURIComponent(orderVerifyCodeMatch[1]);
      const order = await getOrderById(orderId);
      if (!order) return sendJson(req, res, 404, { error: "Order not found." });

      const providedToken = String(req.headers["x-order-token"] || "").trim();
      const storedHash = await getOrderAccessHash(orderId);
      let authorized = false;

      if (providedToken && storedHash) {
        const candidateBuf = Buffer.from(sha256(providedToken));
        const storedBuf = Buffer.from(storedHash);
        authorized =
          candidateBuf.length === storedBuf.length &&
          crypto.timingSafeEqual(candidateBuf, storedBuf);
      }
      if (!authorized && order.customerId) {
        const customerSession = await readCustomerAuth(req);
        if (customerSession?.customer?.id === order.customerId) {
          if (!requireCustomerCsrf(customerSession)) {
            return sendJson(req, res, 403, { error: "Invalid CSRF token." });
          }
          authorized = true;
        }
      }
      if (!authorized) {
        return sendJson(req, res, 403, { error: "Order authorization required." });
      }
      if (order.status !== "ACCEPTED") {
        return sendJson(req, res, 409, {
          error: "Verification code is only available for accepted orders.",
        });
      }
      const issued = await issueFulfillmentVerificationCode({
        orderId,
        fulfillment: order.fulfillment,
      });
      if (!issued) {
        return sendJson(req, res, 409, {
          error: "Verification code cannot be issued for this order state.",
        });
      }
      // Returned ONCE to the authorized customer; only SHA-256 hash is stored
      return sendJson(req, res, 200, {
        code: issued.code,
        expiresAt: issued.expiresAt,
      });
    }

    // --- B6.2–B6.7: Branch Rider Management, Delivery Assignment & Pickup Handover ---
    const branchRidersMatch = pathname.match(/^\/admin\/v1\/branches\/([^/]+)\/riders$/);
    if (req.method === "GET" && branchRidersMatch) {
      const branchId = decodeURIComponent(branchRidersMatch[1]);
      const ok = await authorizeBranch(branchId, "deliveries.view");
      if (!ok) return;
      const riders = await listBranchRiders(branchId);
      return sendJson(req, res, 200, { riders });
    }
    if (req.method === "POST" && branchRidersMatch) {
      const branchId = decodeURIComponent(branchRidersMatch[1]);
      const ok = await authorizeBranch(branchId, "deliveries.manage");
      if (!ok) return;
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const phone = String(body.phone || "").replace(/\s+/g, "");
      const password = String(body.password || "");
      const genderCheck = normalizeOptionalGender(body.gender);
      if (!genderCheck.ok) {
        return sendJson(req, res, genderCheck.status, { code: genderCheck.code, error: genderCheck.error });
      }
      if (name.length < 2 || !isValidEmail(email) || !/^(\+91)?[6-9]\d{9}$/.test(phone) || !isStrongPassword(password)) {
        return sendJson(req, res, 400, {
          error: "Valid name, email, 10-digit Indian phone, and password (8+ chars) are required.",
        });
      }
      const created = await createRider({
        name,
        email,
        phone,
        gender: genderCheck.value ?? null,
        passwordHash: hashPassword(password),
        branchId,
      });
      if (created.notFound === "branch") {
        return sendJson(req, res, 404, { error: "Branch not found." });
      }
      if (created.conflict) {
        return sendJson(req, res, 409, {
          error: "A rider with this email or phone already exists.",
        });
      }
      return sendJson(req, res, 201, { rider: created.rider, branchId: created.branchId });
    }

    const branchRiderStatusMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/riders\/([^/]+)$/
    );
    if (req.method === "PATCH" && branchRiderStatusMatch) {
      const branchId = decodeURIComponent(branchRiderStatusMatch[1]);
      const riderId = decodeURIComponent(branchRiderStatusMatch[2]);
      const ok = await authorizeBranch(branchId, "deliveries.manage");
      if (!ok) return;
      const body = await readBody(req);
      const genderCheck = normalizeOptionalGender(body.gender);
      if (!genderCheck.ok) {
        return sendJson(req, res, genderCheck.status, { code: genderCheck.code, error: genderCheck.error });
      }
      if (
        body.status === undefined &&
        body.gender === undefined &&
        body.name === undefined &&
        body.phone === undefined
      ) {
        return sendJson(req, res, 400, {
          error: "Provide name, phone, gender, or status to update.",
        });
      }
      if (body.status !== undefined && !isValidRiderStatus(body.status)) {
        return sendJson(req, res, 400, {
          error: "status must be active, suspended, or revoked.",
        });
      }
      const updated = await updateRiderAccountStatus({
        branchId,
        riderId,
        status: body.status,
        gender: genderCheck.value,
        name: body.name,
        phone: body.phone,
      });
      if (!updated) return sendJson(req, res, 404, { error: "Rider not found in this branch." });
      if (updated.invalid) return sendJson(req, res, 400, { error: updated.error });
      if (updated.conflict) return sendJson(req, res, 409, { error: updated.error });
      await appendAuditLog({
        actor: ok.auth.user,
        action: body.status !== undefined ? "RIDER_STATUS_UPDATED" : "RIDER_PROFILE_UPDATED",
        targetId: riderId,
        details: `${branchId}: ${[
          body.name !== undefined ? "name" : null,
          body.phone !== undefined ? "phone" : null,
          body.gender !== undefined ? "gender" : null,
          body.status !== undefined ? `status=${body.status}` : null,
        ].filter(Boolean).join(", ")}`,
      });
      return sendJson(req, res, 200, updated);
    }

    const branchRiderResetPwMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/riders\/([^/]+)\/reset-password$/
    );
    if (req.method === "POST" && branchRiderResetPwMatch) {
      const branchId = decodeURIComponent(branchRiderResetPwMatch[1]);
      const riderId = decodeURIComponent(branchRiderResetPwMatch[2]);
      const ok = await authorizeBranch(branchId, "deliveries.manage");
      if (!ok) return;
      const body = await readBody(req);
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      if (newPassword.length < 8 || newPassword.length > 128) {
        return sendJson(req, res, 400, {
          code: "INVALID_PASSWORD",
          error: "Temporary password must be between 8 and 128 characters.",
        });
      }
      const newPasswordHash = hashPassword(newPassword);
      const result = await adminResetRiderPassword({
        branchId,
        riderId,
        newPasswordHash,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      await appendAuditLog({
        actor: ok.auth.user,
        action: "RIDER_PASSWORD_RESET",
        targetId: riderId,
        details: `${branchId}: password reset and all active sessions revoked`,
      });
      return sendJson(req, res, 200, { ok: true, sessionsRevoked: true });
    }

    const branchRiderIssuesMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/rider-issues$/
    );
    if (req.method === "GET" && branchRiderIssuesMatch) {
      const branchId = decodeURIComponent(branchRiderIssuesMatch[1]);
      const ok = await authorizeBranch(branchId, "deliveries.view");
      if (!ok) return;
      const statusFilter = url.searchParams.get("status");
      const issues = await listBranchRiderIssues(branchId, { status: statusFilter });
      return sendJson(req, res, 200, { issues });
    }

    const branchRiderIssueResolveMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/rider-issues\/([^/]+)\/resolve$/
    );
    if (req.method === "POST" && branchRiderIssueResolveMatch) {
      const branchId = decodeURIComponent(branchRiderIssueResolveMatch[1]);
      const issueId = decodeURIComponent(branchRiderIssueResolveMatch[2]);
      const ok = await authorizeBranch(branchId, "deliveries.manage");
      if (!ok) return;
      const body = await readBody(req);
      const action = String(body.action || "resolve").trim().toLowerCase();
      const note = typeof body.note === "string" ? body.note : null;
      const result = await resolveBranchRiderIssue({
        branchId,
        issueId,
        actor: ok.auth.user,
        action,
        resolutionNote: note,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      await appendAuditLog({
        actor: ok.auth.user,
        action: action === "reopen" ? "RIDER_ISSUE_REOPENED" : "RIDER_ISSUE_RESOLVED",
        targetId: issueId,
        details: `${branchId}${note ? `: ${note.trim().slice(0, 200)}` : ""}`,
      });
      return sendJson(req, res, 200, { ok: true, issue: result.issue });
    }

    const branchHandoversMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/rider-handovers$/
    );
    if (req.method === "GET" && branchHandoversMatch) {
      const branchId = decodeURIComponent(branchHandoversMatch[1]);
      const ok = await authorizeBranch(branchId, "deliveries.view");
      if (!ok) return;
      const statusFilter = url.searchParams.get("status");
      const handovers = await listBranchCashHandovers(branchId, { status: statusFilter });
      return sendJson(req, res, 200, { handovers });
    }

    const branchHandoverReviewMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/rider-handovers\/([^/]+)\/review$/
    );
    if (req.method === "POST" && branchHandoverReviewMatch) {
      const branchId = decodeURIComponent(branchHandoverReviewMatch[1]);
      const handoverId = decodeURIComponent(branchHandoverReviewMatch[2]);
      const ok = await authorizeBranch(branchId, "deliveries.manage");
      if (!ok) return;
      const body = await readBody(req);
      const result = await reviewBranchCashHandover({
        branchId,
        handoverId,
        actor: ok.auth.user,
        action: String(body.action || "").trim().toLowerCase(),
        note: typeof body.note === "string" ? body.note : null,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, { ok: true, handover: result.handover });
    }

    const branchDeliveriesMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/deliveries$/
    );
    if (req.method === "GET" && branchDeliveriesMatch) {
      const branchId = decodeURIComponent(branchDeliveriesMatch[1]);
      const ok = await authorizeBranch(branchId, "deliveries.view");
      if (!ok) return;
      const statusFilter = url.searchParams.get("status");
      const deliveries = await listBranchDeliveries(branchId, {
        status: isValidDeliveryStatus(statusFilter) ? statusFilter : null,
      });
      return sendJson(req, res, 200, { deliveries });
    }

    const branchDeliveryEventsMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/deliveries\/([^/]+)\/events$/
    );
    if (req.method === "GET" && branchDeliveryEventsMatch) {
      const branchId = decodeURIComponent(branchDeliveryEventsMatch[1]);
      const deliveryId = decodeURIComponent(branchDeliveryEventsMatch[2]);
      const ok = await authorizeBranch(branchId, "deliveries.view");
      if (!ok) return;
      const events = await listDeliveryEvents(
        branchId,
        deliveryId,
        url.searchParams.get("limit")
      );
      return sendJson(req, res, 200, { events });
    }

    const branchOrderGroupsListMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/order-groups$/
    );
    if (req.method === "GET" && branchOrderGroupsListMatch) {
      const branchId = decodeURIComponent(branchOrderGroupsListMatch[1]);
      if (!isV1ParticipatingBranch(branchId)) {
        return sendJson(req, res, 403, {
          code: "BRANCH_EXCLUDED_V1",
          error: "This branch is excluded from MFC V1 operations.",
        });
      }
      const ok = await authorizeBranch(branchId, "orders.view");
      if (!ok) return;
      const groups = await listBranchOrderGroups(branchId, {
        status: url.searchParams.get("status") || null,
      });
      return sendJson(req, res, 200, { groups });
    }

    const branchOrderGroupActionMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/order-groups\/([^/]+)\/(accept|reject)$/
    );
    if (req.method === "POST" && branchOrderGroupActionMatch) {
      const branchId = decodeURIComponent(branchOrderGroupActionMatch[1]);
      const groupId = decodeURIComponent(branchOrderGroupActionMatch[2]);
      const action = branchOrderGroupActionMatch[3];
      if (!isV1ParticipatingBranch(branchId)) {
        return sendJson(req, res, 403, {
          code: "BRANCH_EXCLUDED_V1",
          error: "This branch is excluded from MFC V1 operations.",
        });
      }
      const ok = await authorizeBranch(branchId, "orders.review");
      if (!ok) return;
      const body = await readBody(req);
      const result =
        action === "accept"
          ? await acceptOrderBranchGroup({
              branchId,
              groupId,
              actor: ok.auth.user,
            })
          : await rejectOrderBranchGroup({
              branchId,
              groupId,
              actor: ok.auth.user,
              reason: typeof body.reason === "string" ? body.reason : "",
            });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, result);
    }

    // Decision 1: Parent-order central delivery assignment (owner OR any participating branch_manager)
    const centralDeliveryAssignMatch = pathname.match(
      /^\/admin\/v1\/deliveries\/([^/]+)\/(assign|reassign)$/
    );
    if (req.method === "POST" && centralDeliveryAssignMatch) {
      const deliveryId = decodeURIComponent(centralDeliveryAssignMatch[1]);
      const isReassign = centralDeliveryAssignMatch[2] === "reassign";
      const auth = await authenticateRequest(req);
      if (!auth) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const riderId = String(body.riderId || "").trim();
      if (!riderId) {
        return sendJson(req, res, 400, { error: "riderId is required." });
      }
      const isOwner = auth.user.role === "owner";
      let actorBranchId = null;
      if (!isOwner) {
        const memberships = await listUserMemberships(auth.user.id);
        const managerBranches = memberships
          .filter((m) => m.status === "active" && isV1ParticipatingBranch(m.branchId))
          .map((m) => m.branchId)
          .filter((bId) =>
            evaluateBranchAuthorization({
              user: auth.user,
              memberships,
              targetBranchId: bId,
              requiredPermission: "deliveries.manage",
            }).allowed
          );
        if (managerBranches.length === 0) {
          return sendJson(req, res, 403, {
            error: "Only an owner or participating branch manager may assign riders.",
          });
        }
        const requestedBranch =
          typeof body.branchId === "string" && body.branchId.trim()
            ? body.branchId.trim()
            : null;
        if (requestedBranch) {
          if (!managerBranches.includes(requestedBranch)) {
            return sendJson(req, res, 403, {
              error: "Not authorized for the requested branch.",
            });
          }
          actorBranchId = requestedBranch;
        } else {
          // Match caller's participating manager branch automatically (preserving 403 for unrelated branches,
          // and allowing participating managers to reach the authoritative 409 ORDER_CANCELLED / DELIVERY_CANCELLED check).
          const ordInfo = await getPool().query(
            `SELECT DISTINCT g.branch_id
             FROM deliveries d
             JOIN order_branch_groups g ON g.order_id = d.order_id
             WHERE d.id = $1`,
            [deliveryId]
          );
          const partSet = new Set(ordInfo.rows.map((r) => r.branch_id));
          actorBranchId = managerBranches.find((b) => partSet.has(b)) || null;
          if (!actorBranchId) {
            return sendJson(req, res, 403, {
              code: "NOT_PARTICIPATING_BRANCH",
              error: "Only a manager of a participating branch may assign or reassign the rider for this order.",
            });
          }
        }
      }
      const result = await assignRiderToDelivery({
        branchId: isOwner ? null : actorBranchId,
        deliveryId,
        riderId,
        actor: auth.user,
        reason: typeof body.reason === "string" ? body.reason : null,
        isReassign,
        isOwner,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, {
        delivery: result.delivery,
        assignmentId: result.assignmentId,
      });
    }

    const branchDeliveryAssignMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/deliveries\/([^/]+)\/(assign|reassign)$/
    );
    if (req.method === "POST" && branchDeliveryAssignMatch) {
      const branchId = decodeURIComponent(branchDeliveryAssignMatch[1]);
      const deliveryId = decodeURIComponent(branchDeliveryAssignMatch[2]);
      const isReassign = branchDeliveryAssignMatch[3] === "reassign";
      if (!isV1ParticipatingBranch(branchId)) {
        return sendJson(req, res, 403, {
          code: "BRANCH_EXCLUDED_V1",
          error: "This branch is excluded from MFC V1 operations.",
        });
      }
      const ok = await authorizeBranch(branchId, "deliveries.manage");
      if (!ok) return;
      const body = await readBody(req);
      const riderId = String(body.riderId || "").trim();
      if (!riderId) {
        return sendJson(req, res, 400, { error: "riderId is required." });
      }
      const result = await assignRiderToDelivery({
        branchId,
        deliveryId,
        riderId,
        actor: ok.auth.user,
        reason: typeof body.reason === "string" ? body.reason : null,
        isReassign,
        isOwner: ok.auth.user.role === "owner",
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, {
        delivery: result.delivery,
        assignmentId: result.assignmentId,
      });
    }

    const branchPickupQueueMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/pickup-queue$/
    );
    if (req.method === "GET" && branchPickupQueueMatch) {
      const branchId = decodeURIComponent(branchPickupQueueMatch[1]);
      const ok = await authorizeBranch(branchId, "orders.handover");
      if (!ok) return;
      const queue = await listPickupReadyQueue(branchId);
      return sendJson(req, res, 200, { queue });
    }

    const branchPickupHandoverMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/pickup\/([^/]+)\/handover$/
    );
    if (req.method === "POST" && branchPickupHandoverMatch) {
      const branchId = decodeURIComponent(branchPickupHandoverMatch[1]);
      const orderId = decodeURIComponent(branchPickupHandoverMatch[2]);
      const ok = await authorizeBranch(branchId, "orders.handover");
      if (!ok) return;
      const body = await readBody(req);
      const result = await completePickupHandover({
        branchId,
        orderId,
        actor: ok.auth.user,
        verificationCode: String(body.verificationCode || "").trim(),
        notes: typeof body.notes === "string" ? body.notes : null,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, { handover: result.handover });
    }

    // --- B6.2, B6.4 & B6.7: Separate Rider Auth & Self-Service Delivery Endpoints ---
    if (req.method === "POST" && pathname === "/rider/auth/login") {
      const ip =
        String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
        req.socket?.remoteAddress ||
        "unknown";
      const rl = await riderLoginLimiter.consume(ip);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many sign-in attempts. Please wait and try again." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const rider = await findRiderByEmail(email);
      if (!rider || rider.status !== "active" || !verifyPassword(password, rider.passwordHash)) {
        return sendJson(req, res, 401, { error: "Invalid email or password." });
      }
      const session = await createRiderSession({
        riderId: rider.id,
        userAgent: req.headers["user-agent"] || "",
        ipAddress: ip,
      });
      await riderLoginLimiter.reset(ip);
      await recordRiderHeartbeat({ riderId: rider.id, appState: "foreground" });
      const { passwordHash: _, ...safeRider } = rider;
      return sendJson(
        req,
        res,
        200,
        { rider: safeRider, token: session.rawToken },
        {
          "Set-Cookie": buildNamedCookieHeader(
            req,
            RIDER_COOKIE_NAME,
            session.rawToken,
            session.maxAgeSeconds
          ),
        }
      );
    }

    if (req.method === "POST" && pathname === "/rider/auth/logout") {
      const cookies = parseCookies(req);
      const authHeader = String(req.headers.authorization || "");
      const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : "";
      const tokenToRevoke = cookies[RIDER_COOKIE_NAME] || bearerToken;
      if (tokenToRevoke) {
        const session = await readRiderAuth(req).catch(() => null);
        await revokeRiderSessionByToken(tokenToRevoke);
        if (session?.rider?.id) {
          await clearRiderPresence(session.rider.id);
        }
      }
      return sendJson(
        req,
        res,
        200,
        { ok: true },
        {
          "Set-Cookie": buildNamedCookieHeader(req, RIDER_COOKIE_NAME, "", 0),
        }
      );
    }

    if (req.method === "GET" && pathname === "/rider/auth/me") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      return sendJson(req, res, 200, {
        rider: session.rider,
        activeBranches: session.activeBranches,
      });
    }

    if (req.method === "PATCH" && pathname === "/rider/me") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const cleanName = String(body.name || "").trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        return sendJson(req, res, 400, {
          error: "Name must be between 2 and 80 characters.",
        });
      }
      const updated = await updateRiderProfile(session.rider.id, { name: cleanName });
      if (!updated || updated.invalid) {
        return sendJson(req, res, updated?.invalid ? 400 : 404, {
          error: updated?.invalid ? "Name must be between 2 and 80 characters." : "Rider not found.",
        });
      }
      return sendJson(req, res, 200, { ok: true, rider: updated });
    }

    if (req.method === "POST" && pathname === "/rider/me/change-password") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      if (!currentPassword) {
        return sendJson(req, res, 400, {
          code: "CURRENT_PASSWORD_REQUIRED",
          error: "Enter your current password.",
        });
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        return sendJson(req, res, 400, {
          code: "INVALID_PASSWORD",
          error: "New password must be between 8 and 128 characters.",
        });
      }
      if (newPassword === currentPassword) {
        return sendJson(req, res, 400, {
          code: "PASSWORD_UNCHANGED",
          error: "New password must be different from your current password.",
        });
      }
      const result = await changeRiderPassword({
        riderId: session.rider.id,
        currentSessionId: session.sessionId,
        currentPassword,
        newPasswordHash: hashPassword(newPassword),
        verifyPasswordFn: verifyPassword,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, {
        ok: true,
        message: "Password updated successfully.",
      });
    }

    if (req.method === "POST" && pathname === "/rider/me/avatar") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      const supabaseUrl = resolveExplicitSupabaseOrigin();
      if (!serviceKey || !supabaseUrl) {
        return sendJson(req, res, 503, { error: "Image upload is temporarily unavailable." });
      }
      const body = await readBody(req, 12 * 1024 * 1024);
      const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
      const contentType = String(body.contentType || "image/jpeg").toLowerCase();
      if (!allowedTypes.includes(contentType)) {
        return sendJson(req, res, 400, { error: "Only JPEG, PNG, and WebP photos are supported." });
      }
      const b64 = String(body.base64 || "").replace(/^data:[^;]+;base64,/, "");
      const rawBuffer = Buffer.from(b64, "base64");
      if (!rawBuffer.length || rawBuffer.length > 8 * 1024 * 1024) {
        return sendJson(req, res, 400, { error: "Photo must be non-empty and under 8 MB." });
      }
      let optimized;
      try {
        optimized = await optimizeImageToWebp(rawBuffer, {
          maxRawBytes: 8 * 1024 * 1024,
        });
      } catch (err) {
        return sendJson(req, res, 400, {
          error: err instanceof Error ? err.message : "Invalid image file.",
        });
      }
      const safeId = String(session.rider.id).replace(/[^a-zA-Z0-9_-]/g, "");
      const objectPath = `${safeId}-${Date.now().toString(36)}.${optimized.ext}`;
      const uploadRes = await fetch(
        `${supabaseUrl}/storage/v1/object/riders/${objectPath}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
            "Content-Type": optimized.contentType,
            "x-upsert": "true",
          },
          body: optimized.buffer,
        }
      );
      if (!uploadRes.ok) {
        return sendJson(req, res, 502, { error: "Failed to upload rider photo." });
      }
      const publicApiOrigin = resolvePublicApiOrigin(req);
      const avatarUrl = `${publicApiOrigin}/media/riders/${objectPath}`;
      const updated = await updateRiderAvatar(session.rider.id, avatarUrl);
      if (!updated) {
        return sendJson(req, res, 404, { error: "Rider not found." });
      }
      // Best-effort cleanup of prior avatar object
      if (updated.previousAvatarUrl) {
        const oldMatch = updated.previousAvatarUrl.match(/\/media\/riders\/([a-zA-Z0-9._-]+)$/);
        if (oldMatch && oldMatch[1] !== objectPath) {
          fetch(`${supabaseUrl}/storage/v1/object/riders/${oldMatch[1]}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
          }).catch(() => {});
        }
      }
      return sendJson(req, res, 200, { ok: true, rider: updated.rider, avatarUrl });
    }

    if (req.method === "DELETE" && pathname === "/rider/me/avatar") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const updated = await updateRiderAvatar(session.rider.id, null);
      if (!updated) {
        return sendJson(req, res, 404, { error: "Rider not found." });
      }
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      const supabaseUrl = resolveExplicitSupabaseOrigin();
      if (serviceKey && supabaseUrl && updated.previousAvatarUrl) {
        const oldMatch = updated.previousAvatarUrl.match(/\/media\/riders\/([a-zA-Z0-9._-]+)$/);
        if (oldMatch) {
          fetch(`${supabaseUrl}/storage/v1/object/riders/${oldMatch[1]}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey },
          }).catch(() => {});
        }
      }
      return sendJson(req, res, 200, { ok: true, rider: updated.rider });
    }

    if (req.method === "PATCH" && pathname === "/rider/me/availability") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      if (typeof body.available !== "boolean") {
        return sendJson(req, res, 400, { error: "available must be a boolean." });
      }
      const updated = await setRiderAvailability(session.rider.id, body.available);
      if (!updated) return sendJson(req, res, 403, { error: "Rider account is not active." });
      return sendJson(req, res, 200, { rider: updated });
    }

    if (req.method === "POST" && pathname === "/rider/me/heartbeat") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const appState =
        body.appState === "background" ? "background" : "foreground";
      const coords = normalizeLatLngPair(body.latitude, body.longitude);
      const heading =
        typeof body.heading === "number" &&
        Number.isFinite(body.heading) &&
        body.heading >= 0 &&
        body.heading <= 360
          ? body.heading
          : null;
      const accuracyM =
        typeof body.accuracyM === "number" &&
        Number.isFinite(body.accuracyM) &&
        body.accuracyM >= 0 &&
        body.accuracyM <= 5000
          ? body.accuracyM
          : null;

      const serverNowIso = new Date().toISOString();
      const [hb, activeRes] = await Promise.all([
        recordRiderHeartbeat({
          riderId: session.rider.id,
          appState,
          latitude: coords?.latitude,
          longitude: coords?.longitude,
          heading,
          accuracyM,
          isLocationUpdate: Boolean(coords),
          nowIso: serverNowIso,
        }),
        getPool().query(
          `SELECT COUNT(*)::int AS active_count
           FROM deliveries
           WHERE current_rider_id = $1
             AND status IN ('ASSIGNED', 'ACCEPTED', 'PICKED_UP')`,
          [session.rider.id]
        ),
      ]);
      const activeDeliveryCount = Number(activeRes.rows[0]?.active_count) || 0;
      const presence = resolveRiderPresence({
        rider: session.rider,
        presenceRecord: hb.record,
        activeDeliveryCount,
        nowMs: Date.parse(serverNowIso),
      });
      return sendJson(req, res, 200, {
        ok: true,
        serverTime: serverNowIso,
        heartbeatIntervalSeconds: RIDER_PRESENCE_POLICY.heartbeatIntervalSeconds,
        connectedMaxAgeSeconds: RIDER_PRESENCE_POLICY.connectedMaxAgeSeconds,
        locationStaleSeconds: RIDER_PRESENCE_POLICY.locationStaleSeconds,
        presence,
      });
    }

    if (req.method === "POST" && pathname === "/rider/me/push-token") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const token = String(body.token || "").trim();
      const platform = String(body.platform || "android").trim().toLowerCase();
      if (!["android", "ios", "web"].includes(platform)) {
        return sendJson(req, res, 400, { error: "Platform must be android, ios, or web." });
      }
      if (token.length < 16 || token.length > 4096) {
        return sendJson(req, res, 400, { error: "Valid push token is required." });
      }
      const saved = await upsertRiderDeviceToken({
        riderId: session.rider.id,
        token,
        platform,
      });
      return sendJson(req, res, 200, { ok: true, device: saved });
    }

    if (req.method === "DELETE" && pathname === "/rider/me/push-token") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const token = String(body.token || "").trim();
      if (!token) {
        return sendJson(req, res, 400, { error: "Push token is required." });
      }
      await deactivateRiderDeviceToken({ riderId: session.rider.id, token });
      return sendJson(req, res, 200, { ok: true });
    }

    if (req.method === "GET" && pathname === "/rider/deliveries") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const includeHistory = url.searchParams.get("includeHistory") !== "false";
      const historyLimit = url.searchParams.get("historyLimit");
      const deliveries = await listRiderDeliveries(session.rider.id, {
        includeHistory,
        historyLimit,
      });
      return sendJson(req, res, 200, { deliveries });
    }

    if (req.method === "GET" && pathname === "/rider/payments/summary") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const summary = await getRiderPaymentSummary(session.rider.id);
      return sendJson(req, res, 200, summary);
    }

    if (req.method === "POST" && pathname === "/rider/payments/handover") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const branchId = typeof body.branchId === "string" && body.branchId.trim()
        ? body.branchId.trim()
        : null;
      const result = await submitRiderCashHandover({
        riderId: session.rider.id,
        branchId,
        note: typeof body.note === "string" ? body.note : null,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 201, { ok: true, handover: result.handover });
    }

    if (req.method === "GET" && pathname === "/rider/notifications") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const category = url.searchParams.get("category") || "all";
      const limit = url.searchParams.get("limit");
      const data = await listRiderNotifications(session.rider.id, { category, limit });
      return sendJson(req, res, 200, data);
    }

    if (req.method === "POST" && pathname === "/rider/notifications/read-all") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const updated = await markAllRiderNotificationsRead(session.rider.id);
      return sendJson(req, res, 200, { ok: true, updated });
    }

    const riderNotifReadMatch = pathname.match(
      /^\/rider\/notifications\/([^/]+)\/read$/
    );
    if (req.method === "PATCH" && riderNotifReadMatch) {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const notificationId = decodeURIComponent(riderNotifReadMatch[1]);
      const notification = await markRiderNotificationRead(session.rider.id, notificationId);
      if (!notification) {
        return sendJson(req, res, 404, { error: "Notification not found." });
      }
      return sendJson(req, res, 200, { ok: true, notification });
    }

    if (req.method === "GET" && pathname === "/rider/issues") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const issues = await listRiderIssueReports(session.rider.id);
      return sendJson(req, res, 200, { issues });
    }

    if (req.method === "POST" && pathname === "/rider/issues") {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const body = await readBody(req);
      const result = await createRiderIssueReport({
        riderId: session.rider.id,
        branchId: typeof body.branchId === "string" ? body.branchId : null,
        orderId: typeof body.orderId === "string" ? body.orderId : null,
        category: typeof body.category === "string" ? body.category : "delivery",
        description: body.description,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 201, { ok: true, issue: result.issue });
    }

    const riderResendOtpMatch = pathname.match(
      /^\/rider\/deliveries\/([^/]+)\/resend-otp$/
    );
    if (req.method === "POST" && riderResendOtpMatch) {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const deliveryId = decodeURIComponent(riderResendOtpMatch[1]);
      const result = await resendDeliveryOtpReminder({
        rider: session.rider,
        deliveryId,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, { ok: true, message: result.message });
    }

    const riderPaymentCollectMatch = pathname.match(
      /^\/rider\/deliveries\/([^/]+)\/payment\/collect$/
    );
    if (req.method === "POST" && riderPaymentCollectMatch) {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const deliveryId = decodeURIComponent(riderPaymentCollectMatch[1]);
      const body = await readBody(req);
      const idempotencyKey =
        req.headers["idempotency-key"] ??
        (typeof body.idempotencyKey === "string" ? body.idempotencyKey : null);
      const result = await collectOrderPayment({
        deliveryId,
        actorType: "rider",
        actor: session.rider,
        amountInr: body.amountInr,
        note: typeof body.note === "string" ? body.note : null,
        idempotencyKey,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      if (result.idempotentReplay) {
        res.setHeader("Idempotent-Replayed", "true");
      }
      return sendJson(req, res, 200, {
        ok: true,
        ...(result.idempotentReplay ? { idempotentReplay: true } : {}),
        eventId: result.eventId,
        orderId: result.orderId,
        paymentMethod: result.paymentMethod,
        paymentStatus: result.paymentStatus,
        amountInr: result.amountInr,
        paidAt: result.paidAt,
      });
    }

    const riderStopCollectMatch = pathname.match(
      /^\/rider\/deliveries\/([^/]+)\/stops\/([^/]+)\/collect$/
    );
    if (req.method === "POST" && riderStopCollectMatch) {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const deliveryId = decodeURIComponent(riderStopCollectMatch[1]);
      const stopId = decodeURIComponent(riderStopCollectMatch[2]);
      const result = await collectDeliveryStop({
        rider: session.rider,
        deliveryId,
        stopId,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, { ok: true, stop: result.stop });
    }

    const riderLocationMatch = pathname.match(
      /^\/rider\/deliveries\/([^/]+)\/location$/
    );
    if (req.method === "POST" && riderLocationMatch) {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const rl = await riderLocationLimiter.consume(`rider:${session.rider.id}`);
      if (!rl.allowed) {
        return sendJson(req, res, 429, {
          code: "RATE_LIMITED",
          error: "Too many location updates. Please wait a few seconds.",
        });
      }
      const deliveryId = decodeURIComponent(riderLocationMatch[1]);
      const body = await readBody(req);
      const parsed = validateRiderLocationInput(body);
      if (!parsed.ok) {
        return sendJson(req, res, parsed.status, {
          code: parsed.code,
          error: parsed.error,
        });
      }
      const result = await updateDeliveryRiderLocation({
        deliveryId,
        riderId: session.rider.id,
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        heading: parsed.heading,
        accuracyM: parsed.accuracyM,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
        });
      }
      return sendJson(req, res, 200, {
        ok: true,
        deliveryId: result.deliveryId,
        status: result.status,
        locationUpdatedAt: result.locationUpdatedAt,
      });
    }

    const riderActionMatch = pathname.match(
      /^\/rider\/deliveries\/([^/]+)\/(accept|pickup|deliver)$/
    );
    if (req.method === "POST" && riderActionMatch) {
      const session = await readRiderAuth(req);
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const deliveryId = decodeURIComponent(riderActionMatch[1]);
      const action = riderActionMatch[2];
      const nextStatus =
        action === "accept"
          ? "ACCEPTED"
          : action === "pickup"
            ? "PICKED_UP"
            : "DELIVERED";
      const body = await readBody(req);
      const result = await transitionRiderDelivery({
        rider: session.rider,
        deliveryId,
        nextStatus,
        expectedCurrentStatus: body.expectedStatus ?? body.expectedCurrentStatus,
        verificationCode:
          typeof body.verificationCode === "string" ? body.verificationCode : undefined,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status, {
          code: result.code,
          error: result.error,
          ...(result.from ? { from: result.from } : {}),
          ...(result.to ? { to: result.to } : {}),
        });
      }
      return sendJson(req, res, 200, {
        delivery: result.delivery,
        transition: result.transition,
      });
    }

    // --- B7.4: Branch Outbox Monitoring (audit.view) ---
    const branchOutboxMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/outbox-events$/
    );
    if (req.method === "GET" && branchOutboxMatch) {
      const branchId = decodeURIComponent(branchOutboxMatch[1]);
      const ok = await authorizeBranch(branchId, "audit.view");
      if (!ok) return;
      const statusParam = url.searchParams.get("status");
      const allowedOutbox = new Set(["PENDING", "PROCESSING", "SENT", "FAILED", "DEAD_LETTER"]);
      const events = await listBranchOutboxEvents(branchId, {
        status: allowedOutbox.has(statusParam) ? statusParam : null,
        limit: url.searchParams.get("limit"),
      });
      return sendJson(req, res, 200, { events });
    }

    // --- B1.5–B1.8: Customer Identity & Authentication (Email + Password, isolated from staff `users`) ---
    const getCustomerAuth = async () => readCustomerAuth(req);

    // --- B7.7: Customer In-App Notifications & Preferences (strictly customer-scoped) ---
    if (req.method === "GET" && pathname === "/customer/notifications") {
      const session = await getCustomerAuth();
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const notifications = await listCustomerNotifications(
        session.customer.id,
        url.searchParams.get("limit")
      );
      return sendJson(req, res, 200, { notifications });
    }

    const notifReadMatch = pathname.match(/^\/customer\/notifications\/([^/]+)\/read$/);
    if (req.method === "POST" && notifReadMatch) {
      const session = await getCustomerAuth();
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const notifId = decodeURIComponent(notifReadMatch[1]);
      const updated = await markCustomerNotificationRead(session.customer.id, notifId);
      if (!updated) return sendJson(req, res, 404, { error: "Notification not found." });
      return sendJson(req, res, 200, { notification: updated });
    }

    if (req.method === "GET" && pathname === "/customer/notification-preferences") {
      const session = await getCustomerAuth();
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      const preferences = await getCustomerNotificationPreferences(session.customer.id);
      return sendJson(req, res, 200, { preferences });
    }

    if (req.method === "PATCH" && pathname === "/customer/notification-preferences") {
      const session = await getCustomerAuth();
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const body = await readBody(req);
      const allowedKeys = [
        "emailEnabled",
        "smsEnabled",
        "inAppEnabled",
        "pushEnabled",
        "orderUpdatesEnabled",
        "reservationUpdatesEnabled",
        "promotionalOffersEnabled",
      ];
      for (const k of allowedKeys) {
        if (body[k] !== undefined && typeof body[k] !== "boolean") {
          return sendJson(req, res, 400, { code: "INVALID_PREFERENCE", error: `${k} must be a boolean.` });
        }
      }
      const preferences = await updateCustomerNotificationPreferences(session.customer.id, {
        emailEnabled: body.emailEnabled,
        smsEnabled: body.smsEnabled,
        inAppEnabled: body.inAppEnabled,
        pushEnabled: body.pushEnabled,
        orderUpdatesEnabled: body.orderUpdatesEnabled,
        reservationUpdatesEnabled: body.reservationUpdatesEnabled,
        promotionalOffersEnabled: body.promotionalOffersEnabled,
      });
      return sendJson(req, res, 200, { preferences });
    }

    if (req.method === "POST" && pathname === "/customer/me/push-token") {
      const session = await getCustomerAuth();
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const body = await readBody(req);
      const token = String(body.token || "").trim();
      const platform = String(body.platform || "web").trim().toLowerCase();
      if (!["web", "android", "ios"].includes(platform)) {
        return sendJson(req, res, 400, { error: "Platform must be web, android, or ios." });
      }
      if (token.length < 16 || token.length > 4096) {
        return sendJson(req, res, 400, { error: "Valid push token is required." });
      }
      const saved = await upsertCustomerDeviceToken({
        customerId: session.customer.id,
        token,
        platform,
      });
      return sendJson(req, res, 200, { ok: true, device: saved });
    }

    if (req.method === "DELETE" && pathname === "/customer/me/push-token") {
      const session = await getCustomerAuth();
      if (!session) return sendJson(req, res, 401, { error: "Authentication required." });
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const body = await readBody(req);
      const token = String(body.token || "").trim();
      if (!token) {
        return sendJson(req, res, 400, { error: "Push token is required." });
      }
      await deactivateCustomerDeviceToken({ customerId: session.customer.id, token });
      return sendJson(req, res, 200, { ok: true });
    }

    // --- Phase 1: Authenticated-Only PostgreSQL Customer Cart ---
    const loadUnifiedCartMenuMap = async () => {
      const store = await getFreshStore();
      const scoped = await resolveBranchScopedMenu(store, "");
      const rawActiveOffers = Array.isArray(store._rawActiveOffers)
        ? store._rawActiveOffers
        : [];
      const map = new Map();
      for (const item of filterV1RestaurantMenu(scoped.menu || [])) {
        const activeOffer = resolveBestProductOffer({
          item,
          offers: rawActiveOffers,
        });
        const { activeOffer: _oldOffer, ...rest } = item;
        map.set(item.id, {
          ...rest,
          ...(activeOffer ? { activeOffer } : {}),
        });
      }
      return map;
    };

    const loadCartStockResolver = async () => {
      const store = await getFreshStore();
      const participating = filterV1ParticipatingBranches(store.branches || []);
      const menuById = new Map((store.menu || []).map((m) => [m.id, m]));
      const overridesByBranch = new Map();
      await Promise.all(
        participating.map(async (b) => {
          overridesByBranch.set(b.id, await loadBranchOverrides(b.id));
        })
      );
      return ({ productId, variantId }) =>
        computeMaxFulfillableStock({
          item: menuById.get(productId) ?? null,
          variantId,
          participatingBranches: participating,
          overridesByBranch,
        });
    };

    const sendCartError = (err) => {
      if (err?.status && err?.code) {
        return sendJson(req, res, err.status, {
          code: err.code,
          error: err.message,
          ...(err.currentVersion !== undefined
            ? { currentVersion: err.currentVersion }
            : {}),
        });
      }
      console.error("[cart] unexpected error:", err);
      return sendJson(req, res, 500, {
        code: "INTERNAL_ERROR",
        error: "Unable to process cart request.",
      });
    };

    if (req.method === "GET" && pathname === "/customer/cart") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account to view your cart.",
        });
      }
      try {
        const unifiedMenuById = await loadUnifiedCartMenuMap();
        const cart = await getCustomerCart({
          customerId: session.customer.id,
          unifiedMenuById,
        });
        return sendJson(req, res, 200, { cart });
      } catch (err) {
        return sendCartError(err);
      }
    }

    if (req.method === "POST" && pathname === "/customer/cart/items") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account to add items to your cart.",
        });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const body = await readBody(req);
      const validated = validateAddCartItemInput(body);
      if (!validated.ok) {
        return sendJson(req, res, 422, {
          code: validated.code,
          error: validated.error,
        });
      }
      try {
        const [unifiedMenuById, resolveMaxStockQty] = await Promise.all([
          loadUnifiedCartMenuMap(),
          loadCartStockResolver(),
        ]);
        const cart = await addCustomerCartItem({
          customerId: session.customer.id,
          productId: validated.productId,
          variantId: validated.variantId,
          packMultiplier: validated.packMultiplier,
          quantity: validated.quantity,
          expectedVersion: validated.expectedVersion,
          unifiedMenuById,
          resolveMaxStockQty,
        });
        return sendJson(req, res, 200, { cart });
      } catch (err) {
        return sendCartError(err);
      }
    }

    const customerCartItemMatch = pathname.match(/^\/customer\/cart\/items\/([^/]+)$/);
    if (customerCartItemMatch && req.method === "PATCH") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account to update your cart.",
        });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const itemId = decodeURIComponent(customerCartItemMatch[1]);
      const body = await readBody(req);
      const validated = validateUpdateCartItemInput(body);
      if (!validated.ok) {
        return sendJson(req, res, 422, {
          code: validated.code,
          error: validated.error,
        });
      }
      try {
        const [unifiedMenuById, resolveMaxStockQty] = await Promise.all([
          loadUnifiedCartMenuMap(),
          loadCartStockResolver(),
        ]);
        const cart = await updateCustomerCartItem({
          customerId: session.customer.id,
          itemId,
          quantity: validated.quantity,
          expectedVersion: validated.expectedVersion,
          unifiedMenuById,
          resolveMaxStockQty,
        });
        return sendJson(req, res, 200, { cart });
      } catch (err) {
        return sendCartError(err);
      }
    }

    if (customerCartItemMatch && req.method === "DELETE") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account to update your cart.",
        });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const itemId = decodeURIComponent(customerCartItemMatch[1]);
      const versionParam =
        url.searchParams.get("expectedVersion") ??
        req.headers["if-match"]?.toString().replaceAll('"', "");
      const versionCheck = validateExpectedVersion(versionParam);
      if (!versionCheck.ok) {
        return sendJson(req, res, 422, {
          code: versionCheck.code,
          error: versionCheck.error,
        });
      }
      try {
        const unifiedMenuById = await loadUnifiedCartMenuMap();
        const cart = await removeCustomerCartItem({
          customerId: session.customer.id,
          itemId,
          expectedVersion: versionCheck.expectedVersion,
          unifiedMenuById,
        });
        return sendJson(req, res, 200, { cart });
      } catch (err) {
        return sendCartError(err);
      }
    }

    if (req.method === "DELETE" && pathname === "/customer/cart") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account to clear your cart.",
        });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const versionParam =
        url.searchParams.get("expectedVersion") ??
        req.headers["if-match"]?.toString().replaceAll('"', "");
      const versionCheck = validateExpectedVersion(versionParam);
      if (!versionCheck.ok) {
        return sendJson(req, res, 422, {
          code: versionCheck.code,
          error: versionCheck.error,
        });
      }
      try {
        const cart = await clearCustomerCart({
          customerId: session.customer.id,
          expectedVersion: versionCheck.expectedVersion,
        });
        return sendJson(req, res, 200, { cart });
      } catch (err) {
        return sendCartError(err);
      }
    }

    // --- Phase 3: Public & Authenticated Customer Table Reservations ---
    const sendReservationError = (err) => {
      if (err?.status && err?.code) {
        return sendJson(req, res, err.status, {
          code: err.code,
          error: err.message,
          ...(err.existingReservation ? { existingReservation: err.existingReservation } : {}),
        });
      }
      console.error("[reservations] unexpected error:", err);
      return sendJson(req, res, 500, {
        code: "INTERNAL_ERROR",
        error: "Unable to process reservation request.",
      });
    };

    if (req.method === "GET" && pathname === "/reservations/availability") {
      const branchId = (url.searchParams.get("branchId") || "").trim();
      const guestCount = Number(url.searchParams.get("guestCount") || 2);
      const reservationStart = url.searchParams.get("reservationStart") || "";
      const durationMinutes = Number(url.searchParams.get("durationMinutes") || 90);
      if (!branchId) {
        return sendJson(req, res, 422, { code: "INVALID_RESERVATION", error: "branchId is required." });
      }
      if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > 20) {
        return sendJson(req, res, 422, { code: "INVALID_RESERVATION", error: "guestCount must be 1 to 20." });
      }
      const win = validateReservationWindow(reservationStart, durationMinutes);
      if (!win.ok) {
        return sendJson(req, res, 422, { code: win.code, error: win.error });
      }
      try {
        const availability = await checkReservationAvailability({
          branchId,
          startIso: win.startIso,
          endIso: win.endIso,
          guestCount,
        });
        return sendJson(req, res, 200, availability, {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        });
      } catch (err) {
        return sendReservationError(err);
      }
    }

    if (req.method === "GET" && pathname === "/customer/reservations") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account to view reservations.",
        });
      }
      try {
        const reservations = await listCustomerReservations(
          session.customer.id,
          url.searchParams.get("limit")
        );
        return sendJson(req, res, 200, { reservations });
      } catch (err) {
        return sendReservationError(err);
      }
    }

    if (req.method === "POST" && pathname === "/customer/reservations") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account to reserve a table.",
        });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const body = await readBody(req);
      const validated = validateCreateReservationInput(body);
      if (!validated.ok) {
        return sendJson(req, res, 422, { code: validated.code, error: validated.error });
      }
      try {
        const reservation = await createCustomerReservation({
          customer: session.customer,
          branchId: validated.branchId,
          tableId: validated.tableId,
          guestCount: validated.guestCount,
          startIso: validated.startIso,
          endIso: validated.endIso,
          notes: validated.notes,
        });
        return sendJson(req, res, 201, { reservation });
      } catch (err) {
        return sendReservationError(err);
      }
    }

    const customerResvCancelMatch = pathname.match(/^\/customer\/reservations\/([^/]+)\/cancel$/);
    if (req.method === "POST" && customerResvCancelMatch) {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account.",
        });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const reservationId = decodeURIComponent(customerResvCancelMatch[1]);
      const body = await readBody(req);
      try {
        const reservation = await cancelCustomerReservation({
          customer: session.customer,
          reservationId,
          reason: typeof body.reason === "string" ? body.reason : null,
        });
        return sendJson(req, res, 200, { reservation });
      } catch (err) {
        return sendReservationError(err);
      }
    }

    const customerResvIdMatch = pathname.match(/^\/customer\/reservations\/([^/]+)$/);
    if (req.method === "GET" && customerResvIdMatch) {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, {
          code: "CUSTOMER_AUTH_REQUIRED",
          error: "Please sign in with your customer account.",
        });
      }
      const reservationId = decodeURIComponent(customerResvIdMatch[1]);
      try {
        const reservation = await getCustomerReservation({
          customerId: session.customer.id,
          reservationId,
        });
        if (!reservation) {
          return sendJson(req, res, 404, {
            code: "RESERVATION_NOT_FOUND",
            error: "Reservation not found.",
          });
        }
        return sendJson(req, res, 200, { reservation });
      } catch (err) {
        return sendReservationError(err);
      }
    }

    const adminResvListMatch = pathname.match(/^\/admin\/v1\/branches\/([^/]+)\/reservations$/);
    if (req.method === "GET" && adminResvListMatch) {
      const branchId = decodeURIComponent(adminResvListMatch[1]);
      const ok = await authorizeBranch(branchId, "tables.view");
      if (!ok) return;
      try {
        const reservations = await listBranchReservations({
          branchId,
          status: url.searchParams.get("status"),
        });
        return sendJson(req, res, 200, { reservations });
      } catch (err) {
        return sendReservationError(err);
      }
    }
    if (req.method === "POST" && adminResvListMatch) {
      const branchId = decodeURIComponent(adminResvListMatch[1]);
      const ok = await authorizeBranch(branchId, "tables.manage");
      if (!ok) return;
      const body = await readBody(req);
      const validated = validateCreateReservationInput({
        ...body,
        branchId,
      });
      if (!validated.ok) {
        return sendJson(req, res, 422, {
          code: validated.code,
          error: validated.error,
        });
      }
      const guestName = String(body.guestName || "").trim();
      if (guestName.length < 2) {
        return sendJson(req, res, 422, {
          code: "GUEST_NAME_REQUIRED",
          error: "Guest name (at least 2 characters) is required.",
        });
      }
      const initialStatus =
        String(body.status || "CONFIRMED").toUpperCase() === "PENDING"
          ? "PENDING"
          : "CONFIRMED";
      try {
        const reservation = await createStaffReservation({
          actor: ok.auth.user,
          branchId,
          guestName,
          guestPhone: typeof body.guestPhone === "string" ? body.guestPhone.trim() : null,
          tableId: validated.tableId,
          guestCount: validated.guestCount,
          startIso: validated.startIso,
          endIso: validated.endIso,
          initialStatus,
          notes: validated.notes,
        });
        return sendJson(req, res, 201, { reservation });
      } catch (err) {
        return sendReservationError(err);
      }
    }

    const adminResvAuditMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/reservations\/([^/]+)\/audit-logs$/
    );
    if (req.method === "GET" && adminResvAuditMatch) {
      const branchId = decodeURIComponent(adminResvAuditMatch[1]);
      const reservationId = decodeURIComponent(adminResvAuditMatch[2]);
      const ok = await authorizeBranch(branchId, "tables.view");
      if (!ok) return;
      try {
        const logs = await getReservationAuditLogs(branchId, reservationId);
        return sendJson(req, res, 200, { logs });
      } catch (err) {
        return sendReservationError(err);
      }
    }

    const adminResvActionMatch = pathname.match(
      /^\/admin\/v1\/branches\/([^/]+)\/reservations\/([^/]+)\/action$/
    );
    if (req.method === "POST" && adminResvActionMatch) {
      const branchId = decodeURIComponent(adminResvActionMatch[1]);
      const reservationId = decodeURIComponent(adminResvActionMatch[2]);
      const ok = await authorizeBranch(branchId, "tables.manage");
      if (!ok) return;
      const body = await readBody(req);
      const action = String(body.action || "").trim().toLowerCase();
      try {
        const reservation = await performBranchReservationAction({
          actor: ok.auth.user,
          branchId,
          reservationId,
          action,
          tableId: body.tableId,
          reservationStart: body.reservationStart,
          durationMinutes: body.durationMinutes,
          reason: typeof body.reason === "string" ? body.reason : null,
        });
        return sendJson(req, res, 200, { reservation });
      } catch (err) {
        return sendReservationError(err);
      }
    }

    if (req.method === "GET" && pathname === "/customer/orders") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      const orders = await listCustomerOrders(
        session.customer.id,
        url.searchParams.get("limit")
      );
      return sendJson(req, res, 200, { orders: orders.map(sanitizeOrderForCustomer) });
    }

    if (req.method === "GET" && pathname === "/customer/reviews/eligible") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      const orders = await listEligibleOrdersForReview(
        session.customer.id,
        { limit: url.searchParams.get("limit") || 25 }
      );
      return sendJson(
        req,
        res,
        200,
        { orders },
        { "Cache-Control": "no-store, no-cache, must-revalidate" }
      );
    }

    if (req.method === "GET" && pathname === "/customer/reviews") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      const reviews = await listCustomerOwnReviews(
        session.customer.id,
        { limit: url.searchParams.get("limit") || 50 }
      );
      return sendJson(
        req,
        res,
        200,
        { reviews },
        { "Cache-Control": "no-store, no-cache, must-revalidate" }
      );
    }

    const customerReviewEditMatch = pathname.match(/^\/customer\/reviews\/([^/]+)$/);
    if (req.method === "PATCH" && customerReviewEditMatch) {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const rl = await reviewSubmitLimiter.consume(`cust:${session.customer.id}`);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { code: "RATE_LIMITED", error: "Too many review updates. Please try again later." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const reviewId = decodeURIComponent(customerReviewEditMatch[1]);
      const body = await readBody(req);
      const parsed = validateReviewInput(body);
      if (!parsed.ok) {
        return sendJson(req, res, 400, { code: "INVALID_REVIEW", error: parsed.error });
      }
      const reviewerName = parsed.reviewerName
        ? formatPublicReviewerName(parsed.reviewerName)
        : null;
      const result = await updateCustomerReview({
        reviewId,
        customerId: session.customer.id,
        rating: parsed.rating,
        comment: parsed.comment,
        reviewerName,
      });
      if (!result.ok) {
        return sendJson(req, res, result.status || 400, {
          code: result.code,
          error: result.error,
        });
      }
      await publicCache.invalidateReviews();
      return sendJson(req, res, 200, {
        review: result.review,
        message:
          result.review.moderationStatus === "pending"
            ? "Your review has been updated and will appear once approved."
            : "Your review has been updated.",
      });
    }

    if (req.method === "POST" && pathname === "/customer/auth/register") {
      const rl = await customerRegisterLimiter.consume(getClientIp());
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many registration attempts. Please try again later." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      if (name.length < 2 || name.length > 120) {
        return sendJson(req, res, 400, { error: "Please enter a valid full name." });
      }
      if (!isValidEmail(email)) {
        return sendJson(req, res, 400, { error: "Please enter a valid email address." });
      }
      if (!isStrongPassword(password)) {
        return sendJson(req, res, 400, {
          error: "Password must be between 8 and 128 characters.",
        });
      }

      const result = await registerCustomer({
        name,
        email,
        passwordHash: hashPassword(password),
      });
      if (result.conflict) {
        return sendJson(req, res, 409, {
          error: "An account with this email already exists.",
        });
      }

      if (body.acceptedTerms === true) {
        await recordPolicyAcceptances({
          customerId: result.customer.id,
          policySlugs: REGISTRATION_POLICY_SLUGS,
          context: "registration",
        }).catch(() => {});
      }

      const emailDispatch = await sendCustomerAuthEmail({
        type: AUTH_EMAIL_TYPES.EMAIL_VERIFICATION,
        name: result.customer.name,
        to: result.customer.email,
        rawToken: result.verificationToken,
        expiresAt: result.verificationExpiresAt,
        requestId: req._requestId,
      });

      // Never return password hash or raw tokens in hosted production responses
      return sendJson(req, res, 201, {
        customer: result.customer,
        verificationRequired: true,
        verificationEmailSent: emailDispatch.ok && !emailDispatch.skipped,
        ...(!IS_HOSTED
          ? { verificationToken: result.verificationToken }
          : {}),
      });
    }

    if (req.method === "POST" && pathname === "/customer/auth/resend-verification") {
      const rl = await customerVerifyResendLimiter.consume(getClientIp());
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many verification email requests. Please try again later." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const issued = isValidEmail(email)
        ? await reissueEmailVerificationToken(email)
        : null;
      if (issued?.alreadyVerified) {
        return sendJson(req, res, 200, {
          ok: true,
          alreadyVerified: true,
          emailSent: false,
          code: "EMAIL_ALREADY_VERIFIED",
          message: "Your email is already verified. You can sign in now.",
        });
      }
      let verificationEmailSent = false;
      if (issued) {
        const emailDispatch = await sendCustomerAuthEmail({
          type: AUTH_EMAIL_TYPES.EMAIL_VERIFICATION,
          name: issued.name,
          to: issued.email,
          rawToken: issued.verificationToken,
          expiresAt: issued.expiresAt,
          requestId: req._requestId,
        });
        verificationEmailSent = emailDispatch.ok && !emailDispatch.skipped;
        if (!emailDispatch.ok || (IS_HOSTED && emailDispatch.skipped)) {
          return sendJson(req, res, 503, {
            ok: false,
            emailSent: false,
            code: "EMAIL_DELIVERY_FAILED",
            error:
              "We couldn't send the verification email right now. Please try again in a moment.",
          });
        }
      }
      // Generic response prevents account enumeration
      return sendJson(req, res, 200, {
        ok: true,
        message:
          "If an unverified account exists for this email, a verification link has been sent.",
        ...(!IS_HOSTED && issued
          ? { emailSent: verificationEmailSent, verificationToken: issued.verificationToken }
          : {}),
      });
    }

    if (req.method === "POST" && pathname === "/customer/auth/verify-email") {
      const body = await readBody(req);
      const rawToken = String(body.token || "").trim();
      if (!rawToken) {
        return sendJson(req, res, 400, { error: "Verification token is required." });
      }
      const verified = await consumeCustomerToken({
        rawToken,
        purpose: "email_verify",
      });
      if (!verified) {
        return sendJson(req, res, 400, {
          code: "TOKEN_INVALID",
          error: "Verification link is invalid.",
        });
      }
      if (verified.errorCode === "TOKEN_EXPIRED") {
        return sendJson(req, res, 400, {
          code: "TOKEN_EXPIRED",
          error: "This verification link has expired. Request another.",
        });
      }
      if (verified.alreadyVerified) {
        // Keep HTTP 400 so single-use token replay remains strictly rejected for API callers,
        // while signaling the client UI to show the verified status and Sign In action.
        return sendJson(req, res, 400, {
          code: "EMAIL_ALREADY_VERIFIED",
          alreadyVerified: true,
          error: "Your email is already verified. Continue to sign in.",
        });
      }
      return sendJson(req, res, 200, {
        ok: true,
        emailVerified: true,
      });
    }

    if (req.method === "POST" && pathname === "/customer/auth/login") {
      const ip = getClientIp();
      const rl = await customerLoginLimiter.consume(ip);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many sign-in attempts. Please wait 15 minutes and try again." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const customer = await findCustomerByEmail(email);

      if (!customer || !customer.active || !verifyPassword(password, customer.passwordHash)) {
        return sendJson(req, res, 401, { error: "Invalid email or password." });
      }
      if (!customer.emailVerified) {
        return sendJson(req, res, 403, {
          error: "Please verify your email address before signing in.",
          code: "EMAIL_NOT_VERIFIED",
        });
      }

      const session = await createCustomerSession({
        customerId: customer.id,
        userAgent: req.headers["user-agent"] || "",
        ipAddress: ip,
      });
      await customerLoginLimiter.reset(ip);
      const safeCustomer = {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        emailVerified: customer.emailVerified,
      };
      return sendJson(
        req,
        res,
        200,
        { customer: safeCustomer, csrfToken: session.csrfToken },
        {
          "Set-Cookie": buildNamedCookieHeader(
            req,
            CUSTOMER_COOKIE_NAME,
            session.rawToken,
            session.maxAgeSeconds
          ),
        }
      );
    }

    if (req.method === "POST" && pathname === "/customer/auth/logout") {
      const cookies = parseCookies(req);
      await revokeCustomerSessionByToken(cookies[CUSTOMER_COOKIE_NAME] || "");
      return sendJson(
        req,
        res,
        200,
        { ok: true },
        {
          "Set-Cookie": buildNamedCookieHeader(req, CUSTOMER_COOKIE_NAME, "", 0),
        }
      );
    }

    if (req.method === "GET" && pathname === "/customer/auth/me") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      return sendJson(req, res, 200, { customer: session.customer });
    }

    if (req.method === "PATCH" && pathname === "/customer/auth/me") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const body = await readBody(req);
      const validated = validateCustomerProfilePatch(body);
      if (!validated.ok) {
        return sendJson(req, res, validated.status, {
          code: validated.code,
          error: validated.error,
        });
      }
      const updated = await updateCustomerProfile(session.customer.id, validated.patch);
      if (!updated.ok) {
        return sendJson(req, res, updated.status, { error: updated.error });
      }
      return sendJson(req, res, 200, { customer: updated.customer });
    }

    if (req.method === "POST" && pathname === "/customer/auth/change-password") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const rl = await customerResetLimiter.consume(`pw:${session.customer.id}`);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { code: "RATE_LIMITED", error: "Too many password change attempts. Please try again later." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      if (!currentPassword || !isStrongPassword(newPassword)) {
        return sendJson(req, res, 400, {
          code: "INVALID_PASSWORD",
          error: "Current password and a new password (8–128 characters) are required.",
        });
      }
      if (currentPassword === newPassword) {
        return sendJson(req, res, 400, {
          code: "PASSWORD_UNCHANGED",
          error: "Choose a new password that differs from your current password.",
        });
      }
      const record = await findCustomerByIdWithPassword(session.customer.id);
      if (!record || !verifyPassword(currentPassword, record.passwordHash)) {
        return sendJson(req, res, 400, {
          code: "INVALID_CURRENT_PASSWORD",
          error: "Current password is incorrect.",
        });
      }
      const ok = await updateCustomerPassword(session.customer.id, {
        newPasswordHash: hashPassword(newPassword),
        keepSessionId: session.sessionId,
      });
      if (!ok) {
        return sendJson(req, res, 404, { error: "Account not found." });
      }
      await appendAuditLog({
        actor: { id: session.customer.id, email: session.customer.email, role: "customer" },
        action: "CUSTOMER_PASSWORD_CHANGED",
        targetId: session.customer.id,
        details: "Revoked other active sessions",
      }).catch(() => {});
      return sendJson(req, res, 200, { ok: true });
    }

    if (req.method === "DELETE" && pathname === "/customer/auth/account") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const rl = await customerResetLimiter.consume(`del:${session.customer.id}`);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { code: "RATE_LIMITED", error: "Too many attempts. Please try again later." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      if (body.confirm !== "DELETE") {
        return sendJson(req, res, 400, {
          code: "CONFIRMATION_REQUIRED",
          error: "Type DELETE to confirm account deletion.",
        });
      }
      const currentPassword = String(body.currentPassword || "");
      if (!currentPassword) {
        return sendJson(req, res, 400, {
          code: "PASSWORD_REQUIRED",
          error: "Enter your current password to delete your account.",
        });
      }
      const record = await findCustomerByIdWithPassword(session.customer.id);
      if (!record || !verifyPassword(currentPassword, record.passwordHash)) {
        return sendJson(req, res, 400, {
          code: "INVALID_CURRENT_PASSWORD",
          error: "Current password is incorrect.",
        });
      }
      const deactivated = await deactivateCustomerAccount(session.customer.id);
      if (!deactivated) {
        return sendJson(req, res, 404, { error: "Account not found." });
      }
      await appendAuditLog({
        actor: { id: session.customer.id, email: session.customer.email, role: "customer" },
        action: "CUSTOMER_ACCOUNT_DELETED",
        targetId: session.customer.id,
        details: "Customer deactivated account and scrubbed profile PII",
      }).catch(() => {});
      return sendJson(
        req,
        res,
        200,
        { ok: true },
        { "Set-Cookie": buildNamedCookieHeader(req, CUSTOMER_COOKIE_NAME, "", 0) }
      );
    }

    if (req.method === "GET" && pathname === "/customer/preferences") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      const preferences = await getCustomerPreferences(session.customer.id);
      return sendJson(req, res, 200, { preferences });
    }

    if (req.method === "PATCH" && pathname === "/customer/preferences") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const body = await readBody(req);
      const validated = validateCustomerPreferencesPatch(body);
      if (!validated.ok) {
        return sendJson(req, res, validated.status, {
          code: validated.code,
          error: validated.error,
        });
      }
      const preferences = await updateCustomerPreferences(session.customer.id, validated.patch);
      return sendJson(req, res, 200, { preferences });
    }

    // B19-009: Origin-restricted CSRF recovery endpoint (never weakens mutation CSRF checks).
    if (req.method === "POST" && pathname === "/customer/auth/refresh-csrf") {
      const allowedOrigin = getAllowedOrigin(req);
      if (!allowedOrigin) {
        return sendJson(req, res, 403, {
          error: "Trusted origin required to refresh CSRF token.",
        });
      }
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      const newCsrf = await rotateCustomerCsrfToken(session.sessionId);
      if (!newCsrf) {
        return sendJson(req, res, 401, { error: "Session is no longer active." });
      }
      return sendJson(
        req,
        res,
        200,
        { csrfToken: newCsrf },
        { "Cache-Control": "no-store, no-cache, must-revalidate, private" }
      );
    }

    if (req.method === "GET" && pathname === "/customer/auth/sessions") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      const sessions = await listCustomerSessions(
        session.customer.id,
        session.sessionId
      );
      return sendJson(req, res, 200, { sessions });
    }

    if (
      req.method === "DELETE" &&
      pathname.startsWith("/customer/auth/sessions/")
    ) {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const targetId = decodeURIComponent(
        pathname.slice("/customer/auth/sessions/".length)
      );
      const ok = await revokeCustomerSessionById(session.customer.id, targetId);
      if (!ok) {
        return sendJson(req, res, 404, { error: "Session not found." });
      }
      return sendJson(req, res, 200, { ok: true });
    }

    if (
      req.method === "POST" &&
      pathname === "/customer/auth/revoke-other-sessions"
    ) {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const revoked = await revokeOtherCustomerSessions(
        session.customer.id,
        session.sessionId
      );
      return sendJson(req, res, 200, { ok: true, revoked });
    }

    if (req.method === "POST" && pathname === "/customer/auth/forgot-password") {
      const rl = await customerResetLimiter.consume(getClientIp());
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: "Too many reset requests. Please try again later." },
          { "Retry-After": String(rl.retryAfterSec) }
        );
      }
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const issued = isValidEmail(email)
        ? await createPasswordResetToken(email)
        : null;
      let resetEmailSent = false;
      if (issued) {
        const emailDispatch = await sendCustomerAuthEmail({
          type: AUTH_EMAIL_TYPES.PASSWORD_RESET,
          name: issued.name,
          to: issued.email,
          rawToken: issued.resetToken,
          expiresAt: issued.expiresAt,
          requestId: req._requestId,
        });
        resetEmailSent = emailDispatch.ok && !emailDispatch.skipped;
        if (!emailDispatch.ok || (IS_HOSTED && emailDispatch.skipped)) {
          return sendJson(req, res, 503, {
            ok: false,
            emailSent: false,
            code: "EMAIL_DELIVERY_FAILED",
            error:
              "We couldn't send the password reset email right now. Please try again in a moment.",
          });
        }
      }
      // Always return generic success to prevent account enumeration
      return sendJson(req, res, 200, {
        ok: true,
        message:
          "If an account exists, a password reset link will be sent.",
        ...(!IS_HOSTED && issued
          ? { emailSent: resetEmailSent, resetToken: issued.resetToken }
          : {}),
      });
    }

    if (req.method === "POST" && pathname === "/customer/auth/reset-password") {
      const body = await readBody(req);
      const rawToken = String(body.token || "").trim();
      const newPassword = String(body.newPassword || "");
      if (!rawToken) {
        return sendJson(req, res, 400, { error: "Reset token is required." });
      }
      if (!isStrongPassword(newPassword)) {
        return sendJson(req, res, 400, {
          error: "Password must be between 8 and 128 characters.",
        });
      }
      const reset = await resetCustomerPassword({
        rawToken,
        newPasswordHash: hashPassword(newPassword),
      });
      if (!reset) {
        return sendJson(req, res, 400, {
          error: "Reset link is invalid or expired.",
        });
      }
      return sendJson(req, res, 200, { ok: true });
    }

    if (req.method === "GET" && pathname === "/customer/addresses") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      const addresses = await listCustomerAddresses(session.customer.id);
      return sendJson(req, res, 200, { addresses });
    }

    if (req.method === "POST" && pathname === "/customer/addresses") {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const body = await readBody(req);
      const validated = validateCustomerAddressInput(body, { partial: false });
      if (!validated.ok) {
        return sendJson(req, res, validated.status, {
          code: validated.code,
          error: validated.error,
        });
      }
      const address = await createCustomerAddress(session.customer.id, validated.value);
      return sendJson(req, res, 201, { address });
    }

    if (
      req.method === "PATCH" &&
      pathname.startsWith("/customer/addresses/")
    ) {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const addressId = decodeURIComponent(
        pathname.slice("/customer/addresses/".length)
      );
      const body = await readBody(req);
      const validated = validateCustomerAddressInput(body, { partial: true });
      if (!validated.ok) {
        return sendJson(req, res, validated.status, {
          code: validated.code,
          error: validated.error,
        });
      }
      const address = await updateCustomerAddress(
        session.customer.id,
        addressId,
        validated.value
      );
      if (!address) {
        return sendJson(req, res, 404, { error: "Address not found." });
      }
      return sendJson(req, res, 200, { address });
    }

    if (
      req.method === "DELETE" &&
      pathname.startsWith("/customer/addresses/")
    ) {
      const session = await getCustomerAuth();
      if (!session) {
        return sendJson(req, res, 401, { error: "Authentication required." });
      }
      if (!requireCustomerCsrf(session)) {
        return sendJson(req, res, 403, { error: "Invalid CSRF token." });
      }
      const addressId = decodeURIComponent(
        pathname.slice("/customer/addresses/".length)
      );
      const deleted = await deleteCustomerAddress(session.customer.id, addressId);
      if (!deleted) {
        return sendJson(req, res, 404, { error: "Address not found." });
      }
      return sendJson(req, res, 200, { ok: true });
    }

    sendJson(req, res, 404, { error: "Not found" });
  } catch (err) {
    if (err?.httpStatus && (err.httpStatus === 400 || err.httpStatus === 413)) {
      return sendJson(req, res, err.httpStatus, {
        code: err.code || (err.httpStatus === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST"),
        error: err.message,
        requestId: req._requestId,
      });
    }
    // B1.2: Safe client error envelope with correlation ID; full detail logged server-side only
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: "error",
        component: "api",
        requestId: req._requestId,
        method: req.method,
        path: pathname,
        message: err instanceof Error ? err.message : "Server error",
      })
    );
    sendJson(req, res, 500, {
      error: "An unexpected error occurred.",
      requestId: req._requestId,
    });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  if (!hasDatabase()) {
    console.error("DATABASE_URL is required. Exiting.");
    process.exit(1);
  }
  console.log(
    `MFC standalone API listening on http://0.0.0.0:${PORT} (storage: postgres)`
  );
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

let shuttingDown = false;
for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    server.close(async () => {
      if (outboxWorker) await outboxWorker.stop();
      await closeRedis();
      await closePools();
      process.exit(0);
    });
    // Hard safety exit so orchestrator isn't blocked on hung keep-alive sockets
    setTimeout(async () => {
      if (outboxWorker) await outboxWorker.stop();
      await closeRedis();
      await closePools();
      process.exit(0);
    }, 8000).unref();
  });
}

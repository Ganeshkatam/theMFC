# MFC V1 — Firebase Cloud Messaging (FCM) Operations Guide

## Architecture
MFC sends push notifications directly from the Node.js API outbox worker (`api/lib/outboxWorker.mjs`) using the **FCM HTTP v1 API** (`api/lib/fcmProvider.mjs`) with zero Firebase Admin SDK dependency.

- **Rider device tokens:** `rider_device_tokens` (migration `012`), isolated to `riders(id)`.
- **Customer device tokens:** `customer_device_tokens` (migration `013`), isolated to `customers(id)`.
- **Delivery tracking & dedup:** `notification_deliveries` with `channel = 'push'` (migration `014`).
  - `dedup_key` uses SHA-256 hash prefixes (`${eventId}:push_rider:${hash16}` / `${eventId}:push_customer:${hash16}`) so raw FCM tokens are **never** stored in outbox payloads, delivery logs, or stdout/stderr.
- **Database role:** Operates strictly under `mfc_app_role` (RLS enabled, `anon`/`authenticated` revoked, no DDL).

## Event Dispatch Matrix

| Outbox Event | Rider Push | Customer Push | Customer Preference |
| --- | --- | --- | --- |
| `ORDER_SUBMITTED` | — | Yes | `inAppEnabled` |
| `ORDER_ACCEPTED` | — | Yes | `inAppEnabled` |
| `ORDER_REJECTED` | — | Yes | `inAppEnabled` |
| `KITCHEN_READY` | — | Yes | `inAppEnabled` |
| `RIDER_ASSIGNED` | Yes (mandatory operational alert) | Yes | `inAppEnabled` |
| `RIDER_REASSIGNED` | Yes (mandatory operational alert) | Yes | `inAppEnabled` |
| `DELIVERY_PICKED_UP` | — | Yes | `inAppEnabled` |
| `DELIVERY_DELIVERED` | — | Yes | `inAppEnabled` |
| `PICKUP_COMPLETED` | — | Yes | `inAppEnabled` |

> **Rider preferences:** Riders do not have a push opt-out toggle in V1; assignment pushes are mandatory operational alerts sent only to riders who are `status = 'active'` and hold an `active` `rider_branch_memberships` row for the delivery branch.

## Safeguards & Retry Classification

| Condition | Token Deactivated? | Outbox Retry? | Notes |
| --- | --- | --- | --- |
| `200 OK` | No | No | Recorded as `SENT` with `provider_message_id` |
| Credentials unconfigured | No | No | Recorded as `SKIPPED` (`fcm-unconfigured`) |
| `404` / `UNREGISTERED` | **Yes** | No | Dead token deactivated automatically |
| `400` / `INVALID_ARGUMENT` (registration token) | **Yes** | No | Malformed/invalid device token deactivated |
| `401` / `UNAUTHENTICATED` | No | **Yes** | Cached OAuth2 access token invalidated immediately |
| `429` / `QUOTA_EXCEEDED` / `5xx` / `INTERNAL` / `UNAVAILABLE` / network / timeout | No | **Yes** | Bounded exponential backoff via outbox worker |
| Other `400` / `403` / `SENDER_ID_MISMATCH` | No | No | Permanent config/payload error logged safely |

- **Stale reassignment guard:** `RIDER_ASSIGNED` / `RIDER_REASSIGNED` events carry `payload.riderId`; if `deliveries.current_rider_id` has changed before dispatch, the stale event is skipped instead of double-notifying the new rider.
- **Session revocation hygiene:**
  - Suspending or revoking a rider (`updateRiderAccountStatus`) atomically deactivates all of that rider's active `rider_device_tokens`.
  - Customer password reset (`resetCustomerPassword`) atomically deactivates all of that customer's active `customer_device_tokens`.
  - Token listing queries join `riders` / `customers` and enforce `active` status.
- **Single-flight OAuth2 cache:** Concurrent sends share a single OAuth2 token refresh request; `expires_in` is clamped to `60..86400` seconds.
- **Redaction:** `sanitizeFcmError()` strips PEM blocks, `Bearer` headers, `ya29.*` tokens, and 32+ char token-like strings before logging or saving `last_error` / `error_message`.

## Environment Variables (`api/`)
Provide **either** `FCM_SERVICE_ACCOUNT_JSON` **or** the three individual variables:
- `FCM_PROJECT_ID` — Firebase project ID (must match client config)
- `FCM_CLIENT_EMAIL` — Service account email
- `FCM_PRIVATE_KEY` — PEM private key (`\n` escapes supported)
- `FCM_TIMEOUT_MS` — Optional per-device send timeout in ms (`1000..15000`, default `5000`)

## Known Uncovered Gaps (Deferred to Final Testing)
- Real-device Android foreground/background/terminated FCM certification.
- Real-browser Web Push certification across Chrome/Edge/Android Web.
- Live token rotation & delivery-after-logout tests against production Firebase.
- Cross-tab browser `localStorage` lock coordination (`navigator.locks`) for Customer Web Push.

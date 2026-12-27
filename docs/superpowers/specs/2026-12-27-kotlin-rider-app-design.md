# MFC Rider — Native Kotlin + Jetpack Compose Android App Design

## Goal
Replace the dated, basic Capacitor rider UI with a modern, unmistakably **MFC (Manikanta Food Court)** native Kotlin + Jetpack Compose Android app in `rider-android/`, reusing the existing `in.grkone.mfc.rider` application ID, `google-services.json`, and `/rider/*` backend API.

## Scope & Real-Data Boundaries
- **Included:**
  - **Login** — MFC chef-hat wordmark, scooter delivery illustration, **Email + Password** fields (matches `POST /rider/auth/login`), password toggle, offline banner.
  - **Home** — MFC Rider top bar with notification bell status, greeting (`Good Morning/Afternoon/Evening, <FirstName>`), live **Online / Offline** toggle (`PATCH /rider/me/availability`), 2 real KPI tiles (**Assigned** and **Delivered** counts — **no Earnings**), featured **Next Assignment** card when an active delivery exists, and compact quick-action grid (**My Orders**, **Order History**, **Profile**, **Support**).
  - **Orders (`My Orders`)** — Segmented filter pills (**Assigned**, **Picked Up**, **Completed**) showing real order cards (Order ID, branch name, subtotal/COD status, status badge, chevron).
  - **Order Details** — Real 4-step progress stepper (**Assigned → Accepted → Picked Up → Delivered**), itemized order lines + real subtotal + payment method/status, delivery address card with external Google Maps button, primary action button (**Accept Order** / **Pick Up Order** / **Deliver Order**), **Record COD Collected** action when eligible, and **Call Customer**.
  - **Confirm Delivery** — Clean verification icon badge (no handover illustration), **6-digit OTP** boxes matching `generateVerificationCode()`, auto-advance & paste support, **Complete Delivery** CTA (`POST /rider/deliveries/:id/deliver`).
  - **Profile** — Rider avatar initial, name, live status pill, **Rider Details**, **Order History**, **Availability** switch, **Assignment Alerts** status, **Support** (real branch phone via `/store`), and **Log Out**.
  - **Bottom Navigation** — 3 tabs (**Home**, **Orders**, **Profile**) — **no Earnings tab**.
  - **Background Alerts** — Native `FirebaseMessagingService` (`mfc_rider_assignments` high-importance channel, `#EA580C` accent) so riders receive assignment push alerts when the app is backgrounded or closed, plus instant foreground refresh on `ON_RESUME`.
  - **Security & Packaging** — HTTPS-only (`usesCleartextTraffic="false"`), encrypted session token storage (`EncryptedSharedPreferences` / Android Keystore), R8/ProGuard rules, and `keystore.properties` / env-driven release signing.
- **Explicitly Excluded:**
  - No **Earnings** feature, payout calculations, or fake revenue numbers.
  - No fabricated distance (`km`) or ETA (`min`) values.
  - No fake live GPS route map or background location tracking (no backend location API exists yet).
  - No Change Password screen (no `/rider/auth/change-password` endpoint exists yet).
  - Existing `rider/` Capacitor app remains untouched until the Kotlin APK is phone-tested.

## Architecture
- `rider-android/` standalone Gradle project (AGP `9.x`, Kotlin, Jetpack Compose BOM, Material 3, OkHttp `4.x`, `org.json` / Gson or `kotlinx.serialization`, Navigation Compose, Firebase Messaging BoM).
- Clean MVVM:
  - `data/` — `RiderApiClient` (OkHttp + coroutines), `SessionStore` (Android Keystore-backed SharedPreferences), `RiderModels` (real API DTOs).
  - `push/` — `MfcFirebaseMessagingService` + notification channel helper.
  - `ui/theme/` — MFC design tokens (`#FCF6EA` cream, `#EA580C` saffron, `#C2410C` deep saffron, `#241309` espresso, `#15803D` online green, `#EEDEC9` warm border).
  - `ui/screens/` — `LoginScreen`, `HomeScreen`, `OrdersScreen`, `OrderDetailScreen`, `ConfirmDeliveryScreen`, `ProfileScreen`.
  - `ui/RiderViewModel.kt` — single `StateFlow<RiderUiState>` with lifecycle resume refresh and 15-second foreground polling.

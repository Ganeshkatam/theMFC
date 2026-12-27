"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCircle2,
  History,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Truck,
  User,
} from "lucide-react";
import {
  formatPaymentMethod,
  formatPaymentStatus,
  riderFetch,
  RiderDelivery,
  RiderProfile,
  setRiderToken,
} from "@/lib/api";
import {
  getRiderPushPermissionStatus,
  initRiderPushNotifications,
  unregisterRiderPushToken,
  type RiderPushPermissionState,
} from "@/lib/pushNotifications";
import { inferToastTone, useToast } from "@/components/ToastProvider";

type RiderTab = "active" | "history" | "profile";

export default function RiderMobileApp() {
  const toast = useToast();
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [deliveries, setDeliveries] = useState<RiderDelivery[]>([]);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<RiderTab>("active");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [loginError, setLoginError] = useState("");
  const setNotice = useCallback(
    (msg: string) => {
      if (!msg) return;
      toast.show({ message: msg, tone: inferToastTone(msg) });
    },
    [toast]
  );
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<RiderPushPermissionState>("web");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, []);

  const loadDeliveries = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await riderFetch<{ deliveries: RiderDelivery[] }>("/rider/deliveries");
      setDeliveries(res.deliveries || []);
      setLastSyncedAt(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not sync deliveries.");
    } finally {
      setSyncing(false);
    }
  }, [setNotice]);

  const loadMe = useCallback(async () => {
    setChecking(true);
    try {
      const me = await riderFetch<{ rider: RiderProfile; activeBranches: string[] }>(
        "/rider/auth/me"
      );
      setRider(me.rider);
      setBranches(me.activeBranches || []);
      await loadDeliveries();
    } catch {
      setRider(null);
      setDeliveries([]);
    } finally {
      setChecking(false);
    }
  }, [loadDeliveries]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  useEffect(() => {
    if (!rider) return;
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void loadDeliveries();
      }
    };
    const id = window.setInterval(refreshIfVisible, 15_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    window.addEventListener("online", refreshIfVisible);

    let cancelled = false;
    let cleanupPush: (() => void) | null = null;
    void initRiderPushNotifications({
      onDeliveryUpdate: () => {
        void loadDeliveries();
      },
    }).then((fn) => {
      if (cancelled) fn();
      else cleanupPush = fn;
      return getRiderPushPermissionStatus();
    }).then((status) => {
      if (!cancelled) setPushStatus(status);
    });
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
      window.removeEventListener("online", refreshIfVisible);
      if (cleanupPush) cleanupPush();
    };
  }, [rider, loadDeliveries]);

  const activeDeliveries = useMemo(
    () => deliveries.filter((d) => d.status !== "DELIVERED"),
    [deliveries]
  );
  const completedDeliveries = useMemo(
    () => deliveries.filter((d) => d.status === "DELIVERED"),
    [deliveries]
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setBusy(true);
    try {
      const res = await riderFetch<{ rider: RiderProfile; token?: string }>("/rider/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (res.token) setRiderToken(res.token);
      setRider(res.rider);
      setPassword("");
      await loadMe();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await unregisterRiderPushToken();
    try {
      await riderFetch("/rider/auth/logout", { method: "POST" });
    } catch {}
    setRiderToken(null);
    setRider(null);
    setDeliveries([]);
    setNotice("");
    setTab("active");
  };

  const toggleAvailability = async () => {
    if (!rider) return;
    setNotice("");
    try {
      const res = await riderFetch<{ rider: RiderProfile }>("/rider/me/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ available: !rider.available }),
      });
      setRider(res.rider);
      setNotice(res.rider.available ? "You are now Online." : "You are now Offline.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update status.");
    }
  };

  const runAction = async (
    delivery: RiderDelivery,
    action: "accept" | "pickup" | "deliver"
  ) => {
    if (!online) {
      setNotice("You are offline. Reconnect before updating delivery status.");
      return;
    }
    if (actionBusyId === delivery.id) return;
    setNotice("");
    const payload: Record<string, string> = { expectedStatus: delivery.status };
    if (action === "deliver") {
      const code = (codes[delivery.id] || "").trim();
      if (!/^\d{6}$/.test(code)) {
        setNotice("Enter the 6-digit delivery code from the customer.");
        return;
      }
      payload.verificationCode = code;
    }
    setActionBusyId(delivery.id);
    try {
      await riderFetch(`/rider/deliveries/${encodeURIComponent(delivery.id)}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setNotice(
        action === "deliver"
          ? `Order ${delivery.orderId} marked Delivered.`
          : `Order ${delivery.orderId} updated (${action}).`
      );
      if (action === "deliver") {
        setCodes((prev) => {
          const next = { ...prev };
          delete next[delivery.id];
          return next;
        });
      }
      await loadDeliveries();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setActionBusyId(null);
    }
  };

  const collectCodPayment = async (delivery: RiderDelivery) => {
    if (!online) {
      setNotice("You are offline. Reconnect before recording COD collection.");
      return;
    }
    if (actionBusyId === delivery.id) return;
    setNotice("");
    setActionBusyId(delivery.id);
    try {
      const res = await riderFetch<{ amountInr: number; paidAt: string }>(
        `/rider/deliveries/${encodeURIComponent(delivery.id)}/payment/collect`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      setNotice(`Recorded COD collection of ₹${res.amountInr} for ${delivery.orderId}.`);
      await loadDeliveries();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not record COD collection.");
    } finally {
      setActionBusyId(null);
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-brand-dark text-white">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand shadow-lg">
          <Truck className="h-8 w-8" aria-hidden="true" />
        </div>
        <p className="mt-4 text-sm font-semibold tracking-wide">MFC Rider</p>
        <p className="mt-1 text-xs text-border">Connecting…</p>
      </div>
    );
  }

  if (!rider) {
    return (
      <main
        className="flex min-h-screen flex-col justify-center bg-brand-dark px-5 py-10"
        style={{ paddingTop: "max(2rem, env(safe-area-inset-top))" }}
      >
        <div className="mx-auto w-full max-w-sm rounded-3xl bg-card p-6 shadow-xl">
          <div className="mb-6 flex flex-col items-center text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-white shadow-sm">
              <Truck className="h-7 w-7" aria-hidden="true" />
            </span>
            <h1 className="mt-3 text-xl font-bold text-brand-dark">MFC Rider</h1>
            <p className="text-xs text-muted">Sign in to start your shift</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-border bg-page px-3.5 text-sm outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-border bg-page px-3.5 text-sm outline-none focus:border-brand"
              />
            </div>
            {!online && (
              <div
                role="alert"
                className="rounded-xl border border-[#F3C8CD] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
              >
                You are offline. Reconnect to sign in and sync deliveries.
              </div>
            )}

            {loginError && (
              <p role="alert" className="rounded-xl bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]">
                {loginError}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="min-h-[50px] w-full rounded-xl bg-brand text-sm font-bold text-white active:opacity-90 disabled:opacity-50"
            >
              {busy ? "Signing in…" : "Sign In"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-page">
      {/* Native-style Top App Bar */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-brand-dark px-4 pb-3 text-white shadow-sm"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-border">
            MFC Rider
          </p>
          <h1 className="truncate text-base font-bold leading-tight">{rider.name}</h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleAvailability()}
            className={`min-h-[36px] rounded-full px-3.5 text-xs font-bold text-white ${
              rider.available ? "bg-[#15803d]" : "bg-[#57534e]"
            }`}
          >
            {rider.available ? "● Online" : "○ Offline"}
          </button>
          <button
            type="button"
            aria-label="Refresh deliveries"
            disabled={syncing}
            onClick={() => void loadDeliveries()}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white active:bg-white/20 disabled:opacity-70"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Scrollable App Content */}
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pb-24 pt-4">
        {!online && (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-[#F3C8CD] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]"
        >
          You are offline. Reconnect to sync deliveries or mark orders delivered.
        </div>
      )}

        {tab === "active" && (
          <div className="space-y-3">
            {lastSyncedAt && (
              <p className="text-right text-[11px] font-medium text-muted">
                Last synced {lastSyncedAt}
              </p>
            )}
            {activeDeliveries.length === 0 ? (
              <div className="rounded-2xl border border-border bg-card p-8 text-center">
                <Truck className="mx-auto h-8 w-8 text-brand/60" aria-hidden="true" />
                <p className="mt-3 text-sm font-bold text-ink">No active deliveries</p>
                <p className="mt-1 text-xs text-muted">
                  {rider.available
                    ? "You're online. New assignments will sync automatically."
                    : "Switch Online to receive delivery assignments."}
                </p>
              </div>
            ) : (
              activeDeliveries.map((d) => {
                const mapsUrl = d.deliveryAddress
                  ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      d.deliveryAddress
                    )}`
                  : null;
                return (
                  <article
                    key={d.id}
                    className="rounded-2xl border border-border bg-card p-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-brand-dark">
                        {d.orderId}
                      </span>
                      <span className="rounded-full bg-page px-2.5 py-0.5 text-[11px] font-bold text-brand">
                        {d.status.replaceAll("_", " ")}
                      </span>
                    </div>

                    {d.customerName && (
                      <p className="mt-2 text-sm font-semibold text-ink">{d.customerName}</p>
                    )}

                    {d.deliveryAddress && (
                      <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                        <MapPin
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand"
                          aria-hidden="true"
                        />
                        <span>{d.deliveryAddress}</span>
                      </p>
                    )}

                    {d.lines && d.lines.length > 0 && (
                      <p className="mt-2 rounded-lg bg-page px-2.5 py-1.5 text-[11px] text-ink">
                        {d.lines.map((l) => `${l.quantity} × ${l.name}`).join(", ")}
                        {d.knownSubtotal !== null && d.knownSubtotal > 0
                          ? ` · ₹${d.knownSubtotal}${d.hasUnlistedRates ? "+" : ""}`
                          : ""}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-full bg-page px-2.5 py-0.5 font-bold text-ink">
                        {formatPaymentMethod(d.paymentMethod)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-bold ${
                          d.paymentStatus === "paid"
                            ? "bg-[#EAF6EE] text-[#15803d]"
                            : d.paymentMethod !== "pay_at_counter"
                              ? "bg-[#FDF3E7] text-[#9e5705]"
                              : "bg-page text-muted"
                        }`}
                      >
                        {d.paymentStatus === "paid"
                          ? `Paid${
                              d.paymentCollectedAmountInr != null
                                ? ` ₹${d.paymentCollectedAmountInr}`
                                : ""
                            }`
                          : d.paymentMethod !== "pay_at_counter"
                            ? d.knownSubtotal !== null && d.knownSubtotal > 0
                              ? `Collect ₹${d.knownSubtotal}${d.hasUnlistedRates ? "+" : ""}`
                              : "Collect COD"
                            : formatPaymentStatus(d.paymentStatus)}
                      </span>
                      {d.status === "PICKED_UP" &&
                        d.paymentMethod !== "pay_at_counter" &&
                        d.paymentStatus !== "paid" && (
                          d.hasUnlistedRates || !d.knownSubtotal || d.knownSubtotal <= 0 ? (
                            <span className="ml-auto rounded-full bg-[#FDF3E7] px-3 py-1 text-[11px] font-bold text-[#9e5705]">
                              Unresolved pricing
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!online || actionBusyId === d.id}
                              onClick={() => void collectCodPayment(d)}
                              className="ml-auto rounded-full bg-[#15803d] px-3 py-1 text-[11px] font-bold text-white active:opacity-90 disabled:opacity-50"
                            >
                              {actionBusyId === d.id ? "Saving…" : "Mark COD Paid"}
                            </button>
                          )
                        )}
                    </div>

                    {d.instructions && (
                      <p className="mt-1.5 text-[11px] italic text-muted">
                        Note: {d.instructions}
                      </p>
                    )}

                    {/* Native quick actions */}
                    {(d.customerPhone || mapsUrl) && (
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {d.customerPhone ? (
                          <a
                            href={`tel:${d.customerPhone}`}
                            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-border bg-page text-xs font-bold text-ink active:bg-border/40"
                          >
                            <Phone className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                            Call
                          </a>
                        ) : (
                          <span />
                        )}
                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-border bg-page text-xs font-bold text-ink active:bg-border/40"
                          >
                            <Navigation className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                            Navigate
                          </a>
                        )}
                      </div>
                    )}

                    {d.status === "ASSIGNED" && (
                      <button
                        type="button"
                        disabled={!online || actionBusyId === d.id}
                        onClick={() => void runAction(d, "accept")}
                        className="mt-3 min-h-[48px] w-full rounded-xl bg-brand text-sm font-bold text-white active:opacity-90 disabled:opacity-50"
                      >
                        {actionBusyId === d.id ? "Updating…" : "Accept Delivery"}
                      </button>
                    )}
                    {d.status === "ACCEPTED" && (
                      <button
                        type="button"
                        disabled={!online || actionBusyId === d.id}
                        onClick={() => void runAction(d, "pickup")}
                        className="mt-3 min-h-[48px] w-full rounded-xl bg-brand-dark text-sm font-bold text-white active:opacity-90 disabled:opacity-50"
                      >
                        {actionBusyId === d.id ? "Updating…" : "Confirm Picked Up"}
                      </button>
                    )}
                    {d.status === "PICKED_UP" && (
                      <div className="mt-3 flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="6-digit code"
                          value={codes[d.id] || ""}
                          onChange={(e) =>
                            setCodes((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          className="min-h-[48px] flex-1 rounded-xl border border-border bg-page px-3 text-center font-mono text-base font-bold tracking-[0.2em] outline-none focus:border-brand"
                        />
                        <button
                          type="button"
                          disabled={!online || actionBusyId === d.id}
                          onClick={() => void runAction(d, "deliver")}
                          className="min-h-[48px] rounded-xl bg-[#15803d] px-5 text-sm font-bold text-white active:opacity-90 disabled:opacity-50"
                        >
                          {actionBusyId === d.id ? "…" : "Deliver"}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        )}

        {tab === "history" && (
          <div className="space-y-3">
            {completedDeliveries.length === 0 ? (
              <div className="rounded-2xl border border-border bg-card p-8 text-center text-xs text-muted">
                Completed deliveries will appear here.
              </div>
            ) : (
              completedDeliveries.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-2xl border border-border bg-card p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-ink">{d.orderId}</p>
                    <p className="text-xs text-muted">
                      {d.deliveryAddress || d.customerName || "Delivered"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink">
                      {formatPaymentMethod(d.paymentMethod)} · {formatPaymentStatus(d.paymentStatus)}
                      {d.paymentCollectedAmountInr != null
                        ? ` (₹${d.paymentCollectedAmountInr})`
                        : d.knownSubtotal !== null && d.knownSubtotal > 0
                          ? ` · ₹${d.knownSubtotal}${d.hasUnlistedRates ? "+" : ""}`
                          : ""}
                      {d.isVerified ? " · Verified" : ""}
                    </p>
                    {d.paymentMethod !== "pay_at_counter" && d.paymentStatus !== "paid" && (
                      d.hasUnlistedRates || !d.knownSubtotal || d.knownSubtotal <= 0 ? (
                        <p className="mt-1 text-[11px] font-semibold text-[#9e5705]">
                          Unresolved pricing — confirm with branch
                        </p>
                      ) : (
                        <button
                          type="button"
                          disabled={!online || actionBusyId === d.id}
                          onClick={() => void collectCodPayment(d)}
                          className="mt-2 rounded-lg bg-[#15803d] px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
                        >
                          {actionBusyId === d.id ? "Saving…" : "Record COD Collected"}
                        </button>
                      )
                    )}
                    {d.deliveredAt && (
                      <p className="mt-0.5 text-[11px] text-muted">
                        Delivered {new Date(d.deliveredAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#15803d]" aria-hidden="true" />
                </div>
              ))
            )}
          </div>
        )}

        {tab === "profile" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="text-lg font-bold text-brand-dark">{rider.name}</h2>
              <p className="mt-1 text-xs text-muted">{rider.email}</p>
              <p className="text-xs text-muted">{rider.phone}</p>
              {branches.length > 0 && (
                <p className="mt-3 rounded-xl bg-page px-3 py-2 text-xs font-medium text-ink">
                  Branch: <strong>{branches.join(", ")}</strong>
                </p>
              )}
            </div>

            {pushStatus !== "web" && (
              <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4">
                <Bell className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-ink">Assignment Alerts</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {pushStatus === "granted"
                      ? "Push alerts are active for new deliveries even when the app is closed."
                      : pushStatus === "denied"
                        ? "Notifications are blocked. Enable them in Android Settings → Apps → MFC Rider."
                        : "Enable push alerts to hear about new assignments immediately."}
                  </p>
                  {pushStatus === "prompt" && (
                    <button
                      type="button"
                      onClick={() => {
                        void initRiderPushNotifications({
                          onDeliveryUpdate: () => void loadDeliveries(),
                        }).then(async () => {
                          setPushStatus(await getRiderPushPermissionStatus());
                        });
                      }}
                      className="mt-2.5 min-h-[38px] rounded-xl bg-brand px-4 text-xs font-bold text-white"
                    >
                      Enable Alerts
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void toggleAvailability()}
              className={`min-h-[48px] w-full rounded-xl text-sm font-bold text-white ${
                rider.available ? "bg-[#57534e]" : "bg-[#15803d]"
              }`}
            >
              {rider.available ? "Go Offline" : "Go Online"}
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#F3C8CD] bg-[#FCECED] text-sm font-bold text-[#991B1B]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        )}
      </main>

      {/* Fixed Native Bottom Tab Bar */}
      <nav
        aria-label="Rider navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card shadow-[0_-2px_10px_rgba(67,20,7,0.06)]"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-3">
          {[
            { id: "active" as const, label: "Deliveries", count: activeDeliveries.length, icon: Truck },
            { id: "history" as const, label: "History", count: completedDeliveries.length, icon: History },
            { id: "profile" as const, label: "Profile", count: 0, icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  selected ? "text-brand" : "text-muted"
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.count > 0 && item.id === "active" && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold text-white">
                      {item.count}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

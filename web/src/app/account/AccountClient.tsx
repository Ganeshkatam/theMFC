"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, LogOut, MapPin, Package, Shield, Trash2 } from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import {
  flushPendingCustomerPushCleanups,
  getSavedCustomerPushToken,
  isWebPushConfigured,
  isWebPushSupported,
  listenForegroundWebPush,
  registerCustomerWebPush,
  unregisterCustomerWebPush,
} from "@/lib/pushNotifications";

type AccountTab = "orders" | "addresses" | "notifications" | "sessions";

interface CustomerOrder {
  id: string;
  fulfillment: string;
  paymentMethod?: "cod" | "pay_at_counter";
  paymentStatus?: "unpaid" | "pending" | "paid" | "refunded" | "failed";
  couponCode?: string;
  discountAmountInr?: number;
  originalSubtotalInr?: number;
  payableTotalInr?: number;
  status: string;
  knownSubtotal: number;
  hasUnlistedRates?: boolean;
  createdAt: string;
}

function formatPaymentMethod(method?: string): string {
  if (method === "cod") return "COD";
  if (method === "pay_at_counter") return "Pay at Counter";
  return "";
}

function formatPaymentStatus(status?: string): string {
  if (!status) return "";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

interface SavedAddress {
  id: string;
  tag: "Home" | "Work" | "Other";
  doorNo: string;
  street: string;
  locality?: string;
  pin: string;
  isDefault: boolean;
}

interface InAppNotification {
  id: string;
  orderId: string | null;
  type: string;
  subject: string | null;
  body: string;
  readAt: string | null;
  createdAt: string;
}

interface NotificationPrefs {
  emailEnabled: boolean;
  inAppEnabled: boolean;
  pushEnabled: boolean;
}

interface CustomerSession {
  id: string;
  userAgent: string;
  createdAt: string;
  current: boolean;
}

export function AccountClient() {
  const { customer, loading, csrfToken, updateProfile, logout, authedFetch } = useCustomerAuth();
  const [tab, setTab] = useState<AccountTab>("orders");
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    emailEnabled: true,
    inAppEnabled: true,
    pushEnabled: true,
  });
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [sessions, setSessions] = useState<CustomerSession[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [devicePushRegistered, setDevicePushRegistered] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(false);

  const [tag, setTag] = useState<"Home" | "Work" | "Other">("Home");
  const [doorNo, setDoorNo] = useState("");
  const [street, setStreet] = useState("");
  const [locality, setLocality] = useState("");
  const [pin, setPin] = useState("");

  const loadData = useCallback(async () => {
    if (!customer) return;
    setBusy(true);
    try {
      const [ordRes, addrRes, nRes, pRes, sRes] = await Promise.all([
        authedFetch("/customer/orders"),
        authedFetch("/customer/addresses"),
        authedFetch("/customer/notifications"),
        authedFetch("/customer/notification-preferences"),
        authedFetch("/customer/auth/sessions"),
      ]);
      if (ordRes.ok) {
        const d = (await ordRes.json()) as { orders?: CustomerOrder[] };
        setOrders(d.orders || []);
      }
      if (addrRes.ok) {
        const d = (await addrRes.json()) as { addresses?: SavedAddress[] };
        setAddresses(d.addresses || []);
      }
      if (nRes.ok) {
        const d = (await nRes.json()) as { notifications?: InAppNotification[] };
        setNotifications(d.notifications || []);
      }
      if (pRes.ok) {
        const d = (await pRes.json()) as { preferences?: Partial<NotificationPrefs> };
        if (d.preferences) {
          setPrefs({
            emailEnabled: d.preferences.emailEnabled ?? true,
            inAppEnabled: d.preferences.inAppEnabled ?? true,
            pushEnabled: d.preferences.pushEnabled ?? true,
          });
        }
      }
      if (sRes.ok) {
        const d = (await sRes.json()) as { sessions?: CustomerSession[] };
        setSessions(d.sessions || []);
      }
    } finally {
      setBusy(false);
    }
  }, [authedFetch, customer]);

  // ACC-008/ACC-009: Strictly clear all customer-owned state on logout or identity switch
  useEffect(() => {
    setOrders([]);
    setAddresses([]);
    setNotifications([]);
    setSessions([]);
    setPrefs({ emailEnabled: true, inAppEnabled: true, pushEnabled: true });
    setNotice("");
    setEditingProfile(false);
    setProfileName(customer?.name || "");
  }, [customer?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setPushSupported(isWebPushSupported());
    setPushConfigured(isWebPushConfigured());
    setDevicePushRegistered(Boolean(getSavedCustomerPushToken()));
  }, []);

  useEffect(() => {
    if (!customer) return;
    if (csrfToken) {
      void flushPendingCustomerPushCleanups(authedFetch).then(() => {
        setDevicePushRegistered(Boolean(getSavedCustomerPushToken()));
      });
    }
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    void listenForegroundWebPush((msg) => {
      setNotice(msg.title ? `${msg.title}${msg.body ? ` — ${msg.body}` : ""}` : "New order update received.");
      void loadData();
    }).then((fn) => {
      if (cancelled) fn();
      else unsubscribe = fn;
    });
    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [customer, csrfToken, authedFetch, loadData]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14 text-sm text-grey">
        Loading your account…
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-8 text-center">
          <h1 className="font-serif text-3xl font-bold text-charcoal">My Account</h1>
          <p className="mt-2 text-sm text-grey">
            Sign in to view your order history, saved addresses, and notifications.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-border-warm bg-white px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-parchment"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice("");
    const res = await authedFetch("/customer/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tag, doorNo, street, locality, pin, isDefault: addresses.length === 0 }),
    });
    const data = (await res.json().catch(() => ({}))) as { address?: SavedAddress; error?: string };
    if (!res.ok) {
      setNotice(data.error || "Could not save address.");
      return;
    }
    if (data.address) setAddresses((prev) => [data.address!, ...prev]);
    setDoorNo("");
    setStreet("");
    setLocality("");
    setPin("");
    setNotice("Address saved.");
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await authedFetch(`/customer/addresses/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    }
  };

  const handleMarkRead = async (id: string) => {
    const res = await authedFetch(`/customer/notifications/${encodeURIComponent(id)}/read`, {
      method: "POST",
    });
    if (res.ok) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt || new Date().toISOString() } : n))
      );
    }
  };

  const handleTogglePref = async (
    key: "emailEnabled" | "inAppEnabled" | "pushEnabled",
    next: boolean
  ) => {
    if (!csrfToken) {
      setNotice("Please sign in again to update notification preferences.");
      return;
    }
    setPrefsBusy(true);
    setNotice("");
    try {
      const res = await authedFetch("/customer/notification-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: next }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        preferences?: Partial<NotificationPrefs>;
        error?: string;
      };
      if (!res.ok) {
        setNotice(data.error || "Could not update notification preferences.");
        return;
      }
      if (data.preferences) {
        setPrefs({
          emailEnabled: data.preferences.emailEnabled ?? prefs.emailEnabled,
          inAppEnabled: data.preferences.inAppEnabled ?? prefs.inAppEnabled,
          pushEnabled: data.preferences.pushEnabled ?? prefs.pushEnabled,
        });
      }
      setNotice("Notification preferences updated.");
    } catch {
      setNotice("Network error while updating preferences.");
    } finally {
      setPrefsBusy(false);
    }
  };

  const handleToggleBrowserPush = async () => {
    if (!csrfToken) {
      setNotice("Please sign in again to update browser push alerts.");
      return;
    }
    setPushBusy(true);
    setNotice("");
    try {
      if (devicePushRegistered) {
        const res = await unregisterCustomerWebPush(authedFetch);
        if (res.ok) {
          setDevicePushRegistered(false);
          setNotice("Browser push alerts disabled for this device.");
        } else {
          setNotice(
            res.error ||
              "Could not turn off push notifications right now. We will retry automatically."
          );
        }
      } else {
        const res = await registerCustomerWebPush(authedFetch);
        if (res.ok) {
          setDevicePushRegistered(true);
          setNotice("Browser push alerts enabled for this device.");
        } else {
          setNotice(res.error || "Could not enable browser push notifications.");
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    const res = await authedFetch(`/customer/auth/sessions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setNotice("Session revoked.");
    }
  };

  const handleRevokeOthers = async () => {
    const res = await authedFetch("/customer/auth/revoke-other-sessions", { method: "POST" });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.current));
      setNotice("All other sessions signed out.");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csrfToken) {
      setNotice("Please sign in again to update your profile.");
      return;
    }
    setProfileBusy(true);
    setNotice("");
    const res = await updateProfile(profileName);
    setProfileBusy(false);
    if (!res.ok) {
      setNotice(res.error || "Could not update profile.");
      return;
    }
    setEditingProfile(false);
    setNotice("Profile updated.");
  };

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-warm pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-grey">Customer Account</p>
          {editingProfile ? (
            <form onSubmit={handleSaveProfile} className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                aria-label="Full name"
                className="rounded-[10px] border border-border-warm bg-white px-3 py-1.5 text-sm font-semibold text-charcoal outline-none focus:border-saffron"
              />
              <button
                type="submit"
                disabled={profileBusy}
                className="rounded-[10px] bg-saffron px-3 py-1.5 text-xs font-semibold text-cream hover:bg-saffron-deep disabled:opacity-50"
              >
                {profileBusy ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingProfile(false);
                  setProfileName(customer.name);
                }}
                className="rounded-[10px] border border-border-warm bg-white px-3 py-1.5 text-xs font-semibold text-charcoal"
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="mt-0.5 font-serif text-3xl font-bold text-charcoal">{customer.name}</h1>
              <button
                type="button"
                onClick={() => {
                  setProfileName(customer.name);
                  setEditingProfile(true);
                }}
                className="text-xs font-semibold text-saffron hover:underline"
              >
                Edit name
              </button>
            </div>
          )}
          <p className="text-xs text-grey">
            {customer.email}{" "}
            {customer.emailVerified ? (
              <span className="ml-1 font-semibold text-[#166534]">· Verified</span>
            ) : (
              <span className="ml-1 font-semibold text-[#9e5705]">· Unverified</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] border border-border-warm bg-white px-4 py-2 text-xs font-semibold text-charcoal hover:bg-parchment"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </button>
      </div>

      {!csrfToken && (
        <p className="mt-4 rounded-[10px] border border-[#F4DEC0] bg-[#FDF3E7] p-3 text-xs text-[#9e5705]">
          Your browser refreshed without a CSRF token. You can view your records, or{" "}
          <Link href="/login" className="font-semibold underline">
            sign in again
          </Link>{" "}
          to make changes.
        </p>
      )}

      {notice && (
        <p className="mt-4 rounded-[10px] border border-border-warm bg-white p-3 text-xs font-medium text-charcoal">
          {notice}
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: "orders" as const, label: `Orders (${orders.length})`, icon: Package },
          { id: "addresses" as const, label: `Addresses (${addresses.length})`, icon: MapPin },
          { id: "notifications" as const, label: `Notifications${unreadCount ? ` (${unreadCount})` : ""}`, icon: Bell },
          { id: "sessions" as const, label: `Sessions (${sessions.length})`, icon: Shield },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-semibold transition ${
                active
                  ? "bg-saffron text-cream"
                  : "border border-border-warm bg-white text-charcoal hover:bg-parchment"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mt-6 mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-6">
        {busy && <p className="text-xs text-grey">Refreshing…</p>}

        {tab === "orders" && (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <p className="text-sm text-grey">
                No orders yet.{" "}
                <Link href="/menu" className="font-semibold text-saffron underline">
                  Browse menu
                </Link>
              </p>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border-warm bg-white p-4"
                >
                  <div>
                    <p className="font-semibold text-charcoal">{o.id}</p>
                    <p className="text-xs text-grey">
                      <span className="capitalize">{o.fulfillment.replaceAll("_", " ")}</span> ·{" "}
                      {o.status}
                      {o.paymentMethod
                        ? ` · ${formatPaymentMethod(o.paymentMethod)}${
                            o.paymentStatus ? ` (${formatPaymentStatus(o.paymentStatus)})` : ""
                          }`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-sm font-bold tabular-nums text-charcoal">
                        ₹{o.payableTotalInr ?? o.knownSubtotal}
                        {o.hasUnlistedRates ? "+" : ""}
                      </span>
                      {o.discountAmountInr && o.discountAmountInr > 0 ? (
                        <p className="text-[11px] font-medium text-leaf tabular-nums">
                          {o.couponCode ? `${o.couponCode} · ` : ""}Saved ₹{o.discountAmountInr}
                          {o.originalSubtotalInr && o.originalSubtotalInr > (o.payableTotalInr ?? o.knownSubtotal)
                            ? ` (was ₹${o.originalSubtotalInr})`
                            : ""}
                        </p>
                      ) : null}
                    </div>
                    <Link
                      href={`/orders/${encodeURIComponent(o.id)}`}
                      className="rounded-[8px] bg-saffron px-3 py-1.5 text-xs font-semibold text-white hover:bg-saffron-deep"
                    >
                      Track
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "addresses" && (
          <div className="space-y-6">
            <form onSubmit={handleAddAddress} className="grid gap-3 sm:grid-cols-2">
              <select
                value={tag}
                onChange={(e) => setTag(e.target.value as "Home" | "Work" | "Other")}
                className="min-h-[42px] rounded-[10px] border border-border-warm bg-white px-3 text-sm"
              >
                <option value="Home">Home</option>
                <option value="Work">Work</option>
                <option value="Other">Other</option>
              </select>
              <input
                required
                placeholder="Door / Flat No."
                value={doorNo}
                onChange={(e) => setDoorNo(e.target.value)}
                className="min-h-[42px] rounded-[10px] border border-border-warm bg-white px-3 text-sm"
              />
              <input
                required
                placeholder="Street / Landmark"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                className="min-h-[42px] rounded-[10px] border border-border-warm bg-white px-3 text-sm"
              />
              <input
                placeholder="Locality (optional)"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="min-h-[42px] rounded-[10px] border border-border-warm bg-white px-3 text-sm"
              />
              <input
                required
                pattern="\d{6}"
                placeholder="6-digit PIN code"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="min-h-[42px] rounded-[10px] border border-border-warm bg-white px-3 text-sm"
              />
              <button
                type="submit"
                className="min-h-[42px] rounded-[10px] bg-saffron px-4 text-sm font-semibold text-cream hover:bg-saffron-deep"
              >
                Save Address
              </button>
            </form>

            <div className="space-y-2">
              {addresses.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-3 rounded-[12px] border border-border-warm bg-white p-4 text-sm"
                >
                  <div>
                    <span className="font-semibold text-charcoal">{a.tag}</span>
                    {a.isDefault && (
                      <span className="ml-2 text-xs font-semibold text-saffron">Default</span>
                    )}
                    <p className="text-xs text-grey">
                      {a.doorNo}, {a.street}
                      {a.locality ? `, ${a.locality}` : ""} — {a.pin}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete address"
                    onClick={() => void handleDeleteAddress(a.id)}
                    className="rounded-lg p-2 text-grey hover:bg-[#FCECED] hover:text-[#991B1B]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "notifications" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-border-warm bg-white p-4 text-xs">
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 font-medium text-charcoal">
                  <input
                    type="checkbox"
                    disabled={prefsBusy}
                    checked={prefs.emailEnabled}
                    onChange={(e) => void handleTogglePref("emailEnabled", e.target.checked)}
                  />
                  Email notifications (MFC Orders)
                </label>
                <label className="flex items-center gap-2 font-medium text-charcoal">
                  <input
                    type="checkbox"
                    disabled={prefsBusy}
                    checked={prefs.inAppEnabled}
                    onChange={(e) => void handleTogglePref("inAppEnabled", e.target.checked)}
                  />
                  In-app notifications
                </label>
                <label className="flex items-center gap-2 font-medium text-charcoal">
                  <input
                    type="checkbox"
                    disabled={prefsBusy}
                    checked={prefs.pushEnabled}
                    onChange={(e) => void handleTogglePref("pushEnabled", e.target.checked)}
                  />
                  Push notifications (account)
                </label>
              </div>
              <button
                type="button"
                disabled={pushBusy || !pushSupported || !pushConfigured}
                onClick={() => void handleToggleBrowserPush()}
                className={`min-h-[36px] rounded-[8px] px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  devicePushRegistered
                    ? "border border-border-warm bg-parchment text-charcoal hover:bg-white"
                    : "bg-saffron text-cream hover:bg-saffron-deep"
                }`}
              >
                {pushBusy
                  ? "Updating…"
                  : !pushSupported
                    ? "Push unsupported"
                    : !pushConfigured
                      ? "Push unavailable"
                      : devicePushRegistered
                        ? "Disable this device"
                        : "Enable on this device"}
              </button>
            </div>

            <div className="space-y-2">
              {notifications.length === 0 ? (
                <p className="text-sm text-grey">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-[12px] border p-4 ${
                      n.readAt ? "border-border-warm bg-white" : "border-saffron/40 bg-parchment/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-charcoal">
                        {n.subject || n.type.replaceAll("_", " ")}
                      </p>
                      {!n.readAt && (
                        <button
                          type="button"
                          onClick={() => void handleMarkRead(n.id)}
                          className="text-xs font-semibold text-saffron hover:underline"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-grey">{n.body}</p>
                    {n.orderId && (
                      <Link
                        href={`/orders/${encodeURIComponent(n.orderId)}`}
                        className="mt-2 inline-block text-xs font-semibold text-saffron hover:underline"
                      >
                        View order {n.orderId}
                      </Link>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === "sessions" && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void handleRevokeOthers()}
                className="rounded-[10px] border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2 text-xs font-semibold text-[#991B1B]"
              >
                Sign out other devices
              </button>
            </div>
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border-warm bg-white p-4 text-xs"
              >
                <div>
                  <p className="font-semibold text-charcoal">
                    {s.userAgent} {s.current ? "(Current device)" : ""}
                  </p>
                  <p className="text-grey">Started {new Date(s.createdAt).toLocaleString()}</p>
                </div>
                {!s.current && (
                  <button
                    type="button"
                    onClick={() => void handleRevokeSession(s.id)}
                    className="font-semibold text-[#991B1B] hover:underline"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

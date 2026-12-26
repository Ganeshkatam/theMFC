"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  Home,
  LogOut,
  Mail,
  MapPin,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Shield,
  ShoppingBag,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { inferToastTone, useToast } from "@/components/feedback/ToastProvider";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref } from "@/lib/safeRedirect";
import {
  canCancelReservation,
  formatAccountBranch,
  formatAccountDate,
  formatAccountDateTime,
  formatAccountTime,
  formatOrderStatusPill,
  formatPaymentMethodLabel,
  formatPaymentStatusLabel,
  formatReservationStatusPill,
  getAccountInitials,
  selectUpcomingReservation,
  summarizeOrderLines,
  type AccountOrderLine,
} from "@/lib/accountCore";
import {
  flushPendingCustomerPushCleanups,
  getSavedCustomerPushToken,
  isWebPushConfigured,
  isWebPushSupported,
  listenForegroundWebPush,
  registerCustomerWebPush,
  unregisterCustomerWebPush,
} from "@/lib/pushNotifications";

type AccountTab =
  | "overview"
  | "orders"
  | "reservations"
  | "addresses"
  | "notifications"
  | "profile"
  | "security";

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
  lines?: AccountOrderLine[];
  createdAt: string;
}

interface CustomerReservation {
  id: string;
  referenceCode: string;
  branchId: string;
  tableId: string | null;
  tableCode?: string;
  tableLabel?: string;
  guestCount: number;
  reservationStart: string;
  reservationEnd: string;
  status: string;
  notes?: string | null;
  createdAt: string;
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
  const router = useRouter();
  const toast = useToast();
  const { customer, loading, csrfToken, updateProfile, logout, authedFetch } =
    useCustomerAuth();

  const [tab, setTab] = useState<AccountTab>("overview");
  const [moreOpen, setMoreOpen] = useState(false);

  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [reservations, setReservations] = useState<CustomerReservation[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    emailEnabled: true,
    inAppEnabled: true,
    pushEnabled: true,
  });
  const [sessions, setSessions] = useState<CustomerSession[]>([]);

  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [cancellingResvId, setCancellingResvId] = useState<string | null>(null);

  const [profileName, setProfileName] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [resendBusy, setResendBusy] = useState(false);
  const [resendError, setResendError] = useState("");

  const [devicePushRegistered, setDevicePushRegistered] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(false);

  const [tag, setTag] = useState<"Home" | "Work" | "Other">("Home");
  const [doorNo, setDoorNo] = useState("");
  const [street, setStreet] = useState("");
  const [locality, setLocality] = useState("");
  const [pin, setPin] = useState("");
  const [addressBusy, setAddressBusy] = useState(false);
  const [addressError, setAddressError] = useState("");

  const notify = useCallback(
    (msg: string) => {
      if (!msg) return;
      toast.show({ message: msg, tone: inferToastTone(msg) });
    },
    [toast]
  );

  const loadData = useCallback(async () => {
    if (!customer) return;
    setBusy(true);
    setLoadError(null);
    try {
      const [ordRes, resvRes, addrRes, nRes, pRes, sRes] = await Promise.all([
        authedFetch("/customer/orders"),
        authedFetch("/customer/reservations"),
        authedFetch("/customer/addresses"),
        authedFetch("/customer/notifications"),
        authedFetch("/customer/notification-preferences"),
        authedFetch("/customer/auth/sessions"),
      ]);

      const anyFailed = !ordRes.ok && !resvRes.ok && !addrRes.ok;
      if (anyFailed) {
        setLoadError("We couldn't load your account details right now.");
        return;
      }

      if (ordRes.ok) {
        const d = (await ordRes.json()) as { orders?: CustomerOrder[] };
        setOrders(Array.isArray(d.orders) ? d.orders : []);
      }
      if (resvRes.ok) {
        const d = (await resvRes.json()) as { reservations?: CustomerReservation[] };
        setReservations(Array.isArray(d.reservations) ? d.reservations : []);
      }
      if (addrRes.ok) {
        const d = (await addrRes.json()) as { addresses?: SavedAddress[] };
        setAddresses(Array.isArray(d.addresses) ? d.addresses : []);
      }
      if (nRes.ok) {
        const d = (await nRes.json()) as { notifications?: InAppNotification[] };
        setNotifications(Array.isArray(d.notifications) ? d.notifications : []);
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
        setSessions(Array.isArray(d.sessions) ? d.sessions : []);
      }
    } catch {
      setLoadError("Couldn't connect to MFC right now. Check your connection and retry.");
    } finally {
      setBusy(false);
    }
  }, [authedFetch, customer]);

  // Strictly clear customer-owned state on logout or identity switch
  useEffect(() => {
    setOrders([]);
    setReservations([]);
    setAddresses([]);
    setNotifications([]);
    setSessions([]);
    setPrefs({ emailEnabled: true, inAppEnabled: true, pushEnabled: true });
    setLoadError(null);
    setProfileError("");
    setAddressError("");
    setResendError("");
    setProfileName(customer?.name || "");
  }, [customer?.id, customer?.name]);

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
      notify(
        msg.title
          ? `${msg.title}${msg.body ? ` — ${msg.body}` : ""}`
          : "New order update received."
      );
      void loadData();
    }).then((fn) => {
      if (cancelled) fn();
      else unsubscribe = fn;
    });
    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [customer, csrfToken, authedFetch, loadData, notify]);

  useEffect(() => {
    if (!loading && !customer) {
      router.replace(buildAuthHref("/login", "/account"));
    }
  }, [loading, customer, router]);

  const upcomingReservation = useMemo(
    () => selectUpcomingReservation(reservations),
    [reservations]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.readAt).length,
    [notifications]
  );

  const recentOrders = useMemo(() => orders.slice(0, 3), [orders]);

  const selectTab = (next: AccountTab) => {
    setTab(next);
    setMoreOpen(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (loading || !customer) {
    return (
      <div className="min-h-[75vh] bg-[#FCF6EA]">
        <div className="h-36 w-full bg-[linear-gradient(105deg,#3A1608_0%,#6B290B_55%,#A24112_100%)] sm:h-44" />
        <div className="mx-auto max-w-[1280px] space-y-5 px-4 py-8 sm:px-6 lg:px-10">
          <div className="h-24 animate-pulse rounded-2xl bg-[#F3E6D6] motion-reduce:animate-none" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-[#F3E6D6] motion-reduce:animate-none"
              />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="h-52 animate-pulse rounded-2xl bg-[#F3E6D6] motion-reduce:animate-none lg:col-span-7" />
            <div className="h-52 animate-pulse rounded-2xl bg-[#F3E6D6] motion-reduce:animate-none lg:col-span-5" />
          </div>
        </div>
      </div>
    );
  }

  const initials = getAccountInitials(customer.name);

  const handleSignOut = () => {
    setMoreOpen(false);
    void logout().then((res) => {
      if (!res.ok && res.error) toast.error(res.error);
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError("");
    if (!csrfToken) {
      router.replace(buildAuthHref("/login", "/account", { reason: "session-expired" }));
      return;
    }
    const clean = profileName.trim();
    if (clean.length < 2 || clean.length > 80) {
      setProfileError("Full name must be between 2 and 80 characters.");
      return;
    }
    setProfileBusy(true);
    try {
      const res = await updateProfile(clean);
      if (!res.ok) {
        setProfileError(res.error || "Could not update profile.");
        return;
      }
      toast.success("Profile updated.");
    } finally {
      setProfileBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendBusy) return;
    setResendBusy(true);
    setResendError("");
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: customer.email }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        alreadyVerified?: boolean;
        emailSent?: boolean;
        error?: string;
        message?: string;
      };
      if (res.ok && data.alreadyVerified) {
        toast.success(data.message || "Your email is already verified.");
        return;
      }
      if (res.ok && data.emailSent !== false) {
        toast.success("A new verification link has been sent to your email.");
      } else {
        setResendError(data.error || "We couldn't send the verification email right now.");
      }
    } catch {
      setResendError("Unable to connect. Check your connection and try again.");
    } finally {
      setResendBusy(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddressError("");
    if (!csrfToken) {
      router.replace(buildAuthHref("/login", "/account", { reason: "session-expired" }));
      return;
    }
    setAddressBusy(true);
    try {
      const res = await authedFetch("/customer/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tag,
          doorNo: doorNo.trim(),
          street: street.trim(),
          locality: locality.trim(),
          pin: pin.trim(),
          isDefault: addresses.length === 0,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        address?: SavedAddress;
        error?: string;
      };
      if (!res.ok) {
        setAddressError(data.error || "Could not save address.");
        return;
      }
      if (data.address) setAddresses((prev) => [data.address!, ...prev]);
      setDoorNo("");
      setStreet("");
      setLocality("");
      setPin("");
      toast.success("Address saved.");
    } catch {
      setAddressError("Couldn't save your address right now. Please try again.");
    } finally {
      setAddressBusy(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    if (!csrfToken) {
      router.replace(buildAuthHref("/login", "/account", { reason: "session-expired" }));
      return;
    }
    try {
      const res = await authedFetch(`/customer/addresses/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Could not remove address.");
        return;
      }
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      toast.success("Address removed.");
    } catch {
      toast.error("Couldn't remove address right now.");
    }
  };

  const handleCancelReservation = async (id: string) => {
    if (!csrfToken) {
      router.replace(buildAuthHref("/login", "/account", { reason: "session-expired" }));
      return;
    }
    setCancellingResvId(id);
    try {
      const res = await authedFetch(
        `/customer/reservations/${encodeURIComponent(id)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "Cancelled by customer" }),
        }
      );
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(d.error || "Could not cancel reservation.");
        return;
      }
      toast.success("Reservation cancelled.");
      await loadData();
    } catch {
      toast.error("Couldn't cancel reservation right now.");
    } finally {
      setCancellingResvId(null);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      const res = await authedFetch(
        `/customer/notifications/${encodeURIComponent(id)}/read`,
        { method: "POST" }
      );
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === id ? { ...n, readAt: n.readAt || new Date().toISOString() } : n
          )
        );
      }
    } catch {
      toast.error("Couldn't update notification.");
    }
  };

  const handleTogglePref = async (
    key: "emailEnabled" | "inAppEnabled" | "pushEnabled",
    next: boolean
  ) => {
    if (!csrfToken) {
      router.replace(buildAuthHref("/login", "/account", { reason: "session-expired" }));
      return;
    }
    setPrefsBusy(true);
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
        toast.error(data.error || "Could not update notification preferences.");
        return;
      }
      if (data.preferences) {
        setPrefs({
          emailEnabled: data.preferences.emailEnabled ?? prefs.emailEnabled,
          inAppEnabled: data.preferences.inAppEnabled ?? prefs.inAppEnabled,
          pushEnabled: data.preferences.pushEnabled ?? prefs.pushEnabled,
        });
      }
      toast.success("Notification preferences updated.");
    } catch {
      toast.error("Couldn't save your choices right now. Please try again.");
    } finally {
      setPrefsBusy(false);
    }
  };

  const handleToggleBrowserPush = async () => {
    if (!csrfToken) {
      router.replace(buildAuthHref("/login", "/account", { reason: "session-expired" }));
      return;
    }
    setPushBusy(true);
    try {
      if (devicePushRegistered) {
        const res = await unregisterCustomerWebPush(authedFetch);
        if (res.ok) {
          setDevicePushRegistered(false);
          toast.success("Alerts turned off for this device.");
        } else {
          toast.error(
            res.error || "Couldn't turn off alerts right now. Please try again shortly."
          );
        }
      } else {
        const res = await registerCustomerWebPush(authedFetch);
        if (res.ok) {
          setDevicePushRegistered(true);
          toast.success("Alerts turned on for this device.");
        } else {
          toast.error(res.error || "Couldn't turn on alerts for this device.");
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    try {
      const res = await authedFetch(`/customer/auth/sessions/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Could not sign out that device.");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== id));
      toast.success("Device signed out.");
    } catch {
      toast.error("Couldn't sign out that device right now.");
    }
  };

  const handleRevokeOthers = async () => {
    try {
      const res = await authedFetch("/customer/auth/revoke-other-sessions", {
        method: "POST",
      });
      if (!res.ok) {
        toast.error("Could not sign out other devices.");
        return;
      }
      setSessions((prev) => prev.filter((s) => s.current));
      toast.success("Signed out of all other devices.");
    } catch {
      toast.error("Couldn't sign out other devices right now.");
    }
  };

  const sidebarItems: {
    id: AccountTab;
    label: string;
    Icon: typeof Home;
    badge?: number;
  }[] = [
    { id: "overview", label: "Overview", Icon: Home },
    { id: "orders", label: "Orders", Icon: ShoppingBag },
    { id: "reservations", label: "Reservations", Icon: CalendarDays },
    { id: "addresses", label: "Addresses", Icon: MapPin },
    { id: "notifications", label: "Notifications", Icon: Bell, badge: unreadCount },
    { id: "profile", label: "Profile", Icon: User },
    { id: "security", label: "Security", Icon: Shield },
  ];

  const mobileNavItems: {
    id: AccountTab;
    label: string;
    Icon: typeof Home;
  }[] = [
    { id: "overview", label: "Overview", Icon: Home },
    { id: "orders", label: "Orders", Icon: ShoppingBag },
    { id: "reservations", label: "Reservations", Icon: CalendarDays },
    { id: "addresses", label: "Addresses", Icon: MapPin },
  ];

  const isMoreActive =
    tab === "notifications" || tab === "profile" || tab === "security";

  return (
    <div className="relative min-h-[82vh] overflow-x-clip bg-[#FCF6EA] pb-28 text-[#241309] lg:pb-16">
      {/* Dark Burnt-Orange Hero Banner */}
      <section
        aria-labelledby="account-hero-heading"
        className="relative overflow-hidden bg-[linear-gradient(105deg,#311105_0%,#6E2A0B_54%,#9E3E11_100%)]"
      >
        <Image
          src="/images/menu-hero-bg.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          aria-hidden="true"
          className="pointer-events-none select-none object-cover object-right opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(95deg,rgba(45,16,5,0.92)_0%,rgba(88,33,9,0.74)_52%,rgba(45,16,5,0.28)_100%)]"
        />
        <div className="relative z-10 mx-auto max-w-[1320px] px-5 pb-10 pt-8 sm:px-8 sm:pb-12 sm:pt-10 lg:px-10 lg:py-11">
          <h1
            id="account-hero-heading"
            className="font-serif text-[32px] font-bold leading-tight tracking-tight text-white sm:text-[40px] lg:text-[42px]"
          >
            My Account
          </h1>
          <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-[#F5E6D7] sm:text-[15px]">
            Manage your orders, reservations, addresses and account settings.
          </p>
        </div>
        {/* Curved bottom wave transitioning into warm cream canvas */}
        <svg
          viewBox="0 0 1440 52"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-px h-7 w-full sm:h-9 lg:hidden"
        >
          <path
            d="M0 24C260 54 560 4 920 18C1180 28 1340 16 1440 6V52H0V24Z"
            fill="#F6D5B4"
            opacity="0.7"
          />
          <path
            d="M0 32C280 58 600 10 960 26C1200 36 1360 24 1440 14V52H0V32Z"
            fill="#FCF6EA"
          />
        </svg>
      </section>

      {/* Main Content Grid (Sidebar on Desktop + Workspace) */}
      <div className="relative z-10 mx-auto grid max-w-[1320px] grid-cols-1 gap-6 px-4 pt-5 sm:px-6 sm:pt-6 lg:grid-cols-[236px_minmax(0,1fr)] lg:gap-8 lg:px-10 lg:pt-8">
        {/* Desktop Left Navigation Sidebar */}
        <aside className="hidden lg:block" aria-label="Account sections">
          <nav className="sticky top-24 space-y-1">
            {sidebarItems.map(({ id, label, Icon, badge }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectTab(id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                    active
                      ? "bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] text-white shadow-[0_6px_16px_rgba(194,65,12,0.28)]"
                      : "text-[#3D2E25] hover:bg-[#F5E8D8] hover:text-[#241309]"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
                    <span>{label}</span>
                  </span>
                  {badge && badge > 0 ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                        active ? "bg-white/25 text-white" : "bg-[#FDE4CE] text-[#C2410C]"
                      }`}
                    >
                      {badge}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <div className="my-3 h-px bg-[#E9DAC9]" />

            <button
              type="button"
              onClick={handleSignOut}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-4 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FCECED] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
            >
              <LogOut className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </nav>
        </aside>

        {/* Main Workspace */}
        <div className="min-w-0 space-y-5">
          {!csrfToken && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#F2D6B3] bg-[#FFF4E5] px-4 py-3 text-xs font-medium text-[#9A3412]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                Your session token expired. Please{" "}
                <Link
                  href={buildAuthHref("/login", "/account", { reason: "session-expired" })}
                  className="font-bold underline"
                >
                  sign in again
                </Link>{" "}
                to make changes to your account.
              </p>
            </div>
          )}

          {loadError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3C8CD] bg-[#FCECED] px-4 py-3.5 text-sm text-[#991B1B]"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {loadError}
              </span>
              <button
                type="button"
                onClick={() => void loadData()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E5B4BA] bg-white px-4 text-xs font-bold text-[#991B1B] hover:bg-[#FFF5F5]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {tab === "overview" && (
            <div className="space-y-5">
              {/* Identity Card */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-4 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-5">
                <div className="flex min-w-0 items-center gap-4">
                  <span
                    aria-hidden="true"
                    className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#FBE5CF] text-xl font-bold tracking-wide text-[#5C250B] sm:h-[72px] sm:w-[72px] sm:text-2xl"
                  >
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-bold text-[#241309] sm:text-2xl">
                      {customer.name}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-[#4E433A] sm:text-sm">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-[#7A6B60]" aria-hidden="true" />
                      <span className="truncate">{customer.email}</span>
                    </p>
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold">
                      {customer.emailVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F5EC] px-2.5 py-0.5 text-[#166534]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Verified Email
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF3E3] px-2.5 py-0.5 text-[#9A3412]">
                          Unverified Email
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Desktop Edit Profile pill */}
                <button
                  type="button"
                  onClick={() => selectTab("profile")}
                  className="hidden min-h-[40px] shrink-0 items-center gap-2 rounded-full border border-[#D98249] bg-white px-4 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF1E1] sm:inline-flex"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Profile
                </button>

                {/* Mobile chevron */}
                <button
                  type="button"
                  aria-label="Edit profile"
                  onClick={() => selectTab("profile")}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#C2410C] hover:bg-[#FFF1E1] sm:hidden"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {/* 4 Real Metric Cards (zero fabricated rewards/points) */}
              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                {[
                  {
                    label: "Total Orders",
                    value: busy && orders.length === 0 ? "—" : String(orders.length),
                    Icon: ShoppingBag,
                    target: "orders" as const,
                  },
                  {
                    label: "Reservations",
                    value:
                      busy && reservations.length === 0
                        ? "—"
                        : String(reservations.length),
                    Icon: Calendar,
                    target: "reservations" as const,
                  },
                  {
                    label: "Saved Addresses",
                    value:
                      busy && addresses.length === 0 ? "—" : String(addresses.length),
                    Icon: MapPin,
                    target: "addresses" as const,
                  },
                  {
                    label: unreadCount > 0 ? "Unread Alerts" : "Notifications",
                    value:
                      busy && notifications.length === 0
                        ? "—"
                        : String(unreadCount > 0 ? unreadCount : notifications.length),
                    Icon: Bell,
                    target: "notifications" as const,
                  },
                ].map(({ label, value, Icon, target }) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => selectTab(target)}
                    className="group flex items-center justify-between gap-2 rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-3 text-left shadow-[0_3px_14px_rgba(36,19,9,0.03)] transition hover:border-[#D98249] hover:shadow-[0_6px_18px_rgba(194,65,12,0.09)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:p-4"
                  >
                    <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FBEADC] text-[#D94F04] sm:h-12 sm:w-12">
                        <Icon className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={1.9} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium leading-tight text-[#574E45] sm:truncate sm:text-xs">
                          {label}
                        </p>
                        <p className="mt-0.5 text-xl font-bold leading-none text-[#241309] tabular-nums sm:text-2xl">
                          {value}
                        </p>
                      </div>
                    </div>
                    <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FBEADC]/70 text-[#D94F04] transition group-hover:translate-x-0.5 group-hover:bg-[#EA580C] group-hover:text-white sm:flex">
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>

              {/* Recent Orders + Upcoming Reservation */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Recent Orders */}
                <section
                  aria-labelledby="recent-orders-heading"
                  className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-4 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-5 lg:col-span-7"
                >
                  <div className="flex items-center justify-between gap-2 pb-3.5">
                    <h2
                      id="recent-orders-heading"
                      className="flex items-center gap-2 text-lg font-bold text-[#241309]"
                    >
                      <ShoppingBag className="h-5 w-5 text-[#D94F04]" aria-hidden="true" />
                      Recent Orders
                    </h2>
                    <button
                      type="button"
                      onClick={() => selectTab("orders")}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#C2410C] hover:underline"
                    >
                      View All
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {recentOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#E6D3BF] bg-[#FCF6EA]/60 px-4 py-7 text-center">
                      <ShoppingBag
                        className="mx-auto h-7 w-7 text-[#C2410C]/55"
                        aria-hidden="true"
                      />
                      <p className="mt-2 text-sm font-bold text-[#241309]">
                        No orders yet
                      </p>
                      <p className="mt-1 text-xs text-[#574E45]">
                        Your recent food orders and live statuses will show up here.
                      </p>
                      <Link
                        href="/menu"
                        className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-saffron px-5 text-xs font-bold text-white hover:bg-saffron-deep"
                      >
                        Explore Menu
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : (
                    <ul className="space-y-3">
                      {recentOrders.map((order) => {
                        const pill = formatOrderStatusPill(order.status);
                        const total = order.payableTotalInr ?? order.knownSubtotal;
                        return (
                          <li key={order.id}>
                            <Link
                              href={`/orders/${encodeURIComponent(order.id)}`}
                              className="flex items-center justify-between gap-3 rounded-xl border border-[#EFE1D2] bg-white p-3.5 transition hover:border-[#D98249] hover:shadow-xs"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  aria-hidden="true"
                                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E0] text-[#D94F04]"
                                >
                                  <ShoppingBag className="h-5 w-5" strokeWidth={1.8} />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-bold text-[#241309]">
                                    Order #{order.id}
                                  </p>
                                  <p className="truncate text-xs text-[#4E433A]">
                                    {summarizeOrderLines(order.lines)}
                                  </p>
                                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#6E6055]">
                                    <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    {formatAccountDateTime(order.createdAt)}
                                  </p>
                                </div>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-sm font-bold text-[#241309] tabular-nums sm:text-base">
                                  ₹{total}
                                  {order.hasUnlistedRates ? "+" : ""}
                                </p>
                                <span
                                  className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.className}`}
                                >
                                  {pill.label}
                                </span>
                              </div>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Upcoming Reservation */}
                <section
                  aria-labelledby="upcoming-resv-heading"
                  className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-4 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-5 lg:col-span-5"
                >
                  <div className="flex items-center justify-between gap-2 pb-3.5">
                    <h2
                      id="upcoming-resv-heading"
                      className="flex items-center gap-2 text-lg font-bold text-[#241309]"
                    >
                      <Calendar className="h-5 w-5 text-[#D94F04]" aria-hidden="true" />
                      Upcoming Reservation
                    </h2>
                    <button
                      type="button"
                      onClick={() => selectTab("reservations")}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#C2410C] hover:underline"
                    >
                      View All
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {!upcomingReservation ? (
                    <div className="rounded-xl border border-dashed border-[#E6D3BF] bg-[#FCF6EA]/60 px-4 py-7 text-center">
                      <CalendarDays
                        className="mx-auto h-7 w-7 text-[#C2410C]/55"
                        aria-hidden="true"
                      />
                      <p className="mt-2 text-sm font-bold text-[#241309]">
                        No upcoming reservation
                      </p>
                      <p className="mt-1 text-xs text-[#574E45]">
                        Reserve a table at Thagarapuvalasa or Sangivalasa in seconds.
                      </p>
                      <Link
                        href="/reservations"
                        className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-saffron px-5 text-xs font-bold text-white hover:bg-saffron-deep"
                      >
                        Book a Table
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : (() => {
                    const pill = formatReservationStatusPill(upcomingReservation.status);
                    return (
                      <div className="rounded-xl border border-[#EFE1D2] bg-white p-3.5">
                        <div className="flex items-start gap-3.5">
                          <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl">
                            <Image
                              src="/images/legacy/dining-hero.webp"
                              alt="MFC restaurant dining hall"
                              fill
                              sizes="96px"
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5 text-xs text-[#3D2E25]">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <p className="flex items-center gap-1.5 font-semibold text-[#241309] whitespace-nowrap">
                                <Calendar className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                                {formatAccountDate(upcomingReservation.reservationStart)}
                              </p>
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.className}`}
                              >
                                {pill.label}
                              </span>
                            </div>
                            <p className="flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                              {formatAccountTime(upcomingReservation.reservationStart)}
                            </p>
                            <p className="flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                              {upcomingReservation.guestCount}{" "}
                              {upcomingReservation.guestCount === 1 ? "Guest" : "Guests"}
                            </p>
                            <p className="flex items-center gap-1.5 truncate">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                              <span className="truncate">
                                {formatAccountBranch(upcomingReservation.branchId)}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-[#F3E7DA] pt-2.5 text-[11px]">
                          <span className="font-mono font-bold text-[#6E6055]">
                            Ref: {upcomingReservation.referenceCode}
                          </span>
                          <Link
                            href="/reservations"
                            className="font-bold text-[#C2410C] hover:underline"
                          >
                            Manage →
                          </Link>
                        </div>
                      </div>
                    );
                  })()}
                </section>
              </div>
            </div>
          )}

          {/* ORDERS TAB */}
          {tab === "orders" && (
            <section className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE1D2] pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#241309]">Orders</h2>
                  <p className="text-xs text-[#574E45]">
                    {orders.length} {orders.length === 1 ? "order" : "orders"} in your account
                  </p>
                </div>
                <Link
                  href="/menu"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-saffron px-5 text-xs font-bold text-white hover:bg-saffron-deep"
                >
                  Order Again
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-4 space-y-3">
                {orders.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#574E45]">
                    No orders yet.{" "}
                    <Link href="/menu" className="font-semibold text-saffron underline">
                      Browse menu
                    </Link>
                  </p>
                ) : (
                  orders.map((o) => {
                    const pill = formatOrderStatusPill(o.status);
                    const total = o.payableTotalInr ?? o.knownSubtotal;
                    return (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE1D2] bg-white p-4"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-[#241309]">Order #{o.id}</p>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.className}`}
                            >
                              {pill.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#4E433A]">
                            {summarizeOrderLines(o.lines)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6E6055]">
                            <span className="capitalize">
                              {o.fulfillment.replaceAll("_", " ")}
                            </span>
                            {o.paymentMethod
                              ? ` · ${formatPaymentMethodLabel(o.paymentMethod)}${
                                  o.paymentStatus
                                    ? ` (${formatPaymentStatusLabel(o.paymentStatus)})`
                                    : ""
                                }`
                              : ""}
                            {" · "}
                            {formatAccountDateTime(o.createdAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <span className="text-sm font-bold text-[#241309] tabular-nums">
                              ₹{total}
                              {o.hasUnlistedRates ? "+" : ""}
                            </span>
                            {o.discountAmountInr && o.discountAmountInr > 0 ? (
                              <p className="text-[11px] font-medium text-leaf tabular-nums">
                                {o.couponCode ? `${o.couponCode} · ` : ""}Saved ₹
                                {o.discountAmountInr}
                                {o.originalSubtotalInr && o.originalSubtotalInr > total
                                  ? ` (was ₹${o.originalSubtotalInr})`
                                  : ""}
                              </p>
                            ) : null}
                          </div>
                          <Link
                            href={`/orders/${encodeURIComponent(o.id)}`}
                            className="inline-flex min-h-[38px] items-center rounded-full bg-saffron px-4 text-xs font-bold text-white hover:bg-saffron-deep"
                          >
                            Track
                          </Link>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* RESERVATIONS TAB */}
          {tab === "reservations" && (
            <section className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE1D2] pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#241309]">
                    Reservations
                  </h2>
                  <p className="text-xs text-[#574E45]">
                    {reservations.length}{" "}
                    {reservations.length === 1 ? "reservation" : "reservations"}
                  </p>
                </div>
                <Link
                  href="/reservations"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-saffron px-5 text-xs font-bold text-white hover:bg-saffron-deep"
                >
                  Book a Table
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-4 space-y-3">
                {reservations.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#574E45]">
                    No reservations yet.{" "}
                    <Link
                      href="/reservations"
                      className="font-semibold text-saffron underline"
                    >
                      Book a table
                    </Link>
                  </p>
                ) : (
                  reservations.map((r) => {
                    const pill = formatReservationStatusPill(r.status);
                    return (
                      <article
                        key={r.id}
                        className="rounded-xl border border-[#EFE1D2] bg-white p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 text-xs text-[#4E433A]">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-bold text-[#241309]">
                                {r.referenceCode}
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.className}`}
                              >
                                {pill.label}
                              </span>
                            </div>
                            <p className="font-semibold text-[#241309]">
                              {formatAccountDate(r.reservationStart)} ·{" "}
                              {formatAccountTime(r.reservationStart)}
                            </p>
                            <p>
                              {r.guestCount} {r.guestCount === 1 ? "Guest" : "Guests"} ·{" "}
                              {formatAccountBranch(r.branchId)}
                              {r.tableLabel
                                ? ` · ${r.tableLabel}`
                                : r.tableCode
                                  ? ` · Table ${r.tableCode}`
                                  : ""}
                            </p>
                            {r.notes && <p className="italic text-[#6E6055]">Note: {r.notes}</p>}
                          </div>

                          {canCancelReservation(r.status) && (
                            <button
                              type="button"
                              disabled={cancellingResvId === r.id}
                              onClick={() => void handleCancelReservation(r.id)}
                              className="inline-flex min-h-[36px] items-center rounded-full border border-[#F3C8CD] bg-[#FCECED] px-4 text-xs font-bold text-[#991B1B] hover:bg-[#FAD7DC] disabled:opacity-50"
                            >
                              {cancellingResvId === r.id ? "Cancelling…" : "Cancel"}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* ADDRESSES TAB */}
          {tab === "addresses" && (
            <section className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6">
              <div className="border-b border-[#EFE1D2] pb-4">
                <h2 className="font-serif text-2xl font-bold text-[#241309]">
                  Saved Addresses
                </h2>
                <p className="text-xs text-[#574E45]">
                  Manage delivery addresses for faster checkout.
                </p>
              </div>

              <form onSubmit={handleAddAddress} className="mt-4 grid gap-3 sm:grid-cols-2">
                <select
                  aria-label="Address tag"
                  value={tag}
                  onChange={(e) => setTag(e.target.value as "Home" | "Work" | "Other")}
                  className="min-h-[44px] rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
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
                  className="min-h-[44px] rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
                />
                <input
                  required
                  placeholder="Street / Landmark"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
                />
                <input
                  placeholder="Locality (optional)"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
                />
                <input
                  required
                  pattern="\d{6}"
                  placeholder="6-digit PIN code"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[#DECBB8] bg-white px-3 text-sm outline-none focus:border-saffron"
                />
                <button
                  type="submit"
                  disabled={addressBusy}
                  className="min-h-[44px] rounded-xl bg-saffron px-4 text-sm font-bold text-white hover:bg-saffron-deep disabled:opacity-60"
                >
                  {addressBusy ? "Saving…" : "Save Address"}
                </button>
              </form>

              {addressError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                >
                  {addressError}
                </p>
              )}

              <div className="mt-5 space-y-2.5">
                {addresses.length === 0 ? (
                  <p className="py-4 text-center text-sm text-[#574E45]">
                    No saved addresses yet.
                  </p>
                ) : (
                  addresses.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#EFE1D2] bg-white p-4 text-sm"
                    >
                      <div>
                        <span className="font-bold text-[#241309]">{a.tag}</span>
                        {a.isDefault && (
                          <span className="ml-2 rounded-full bg-[#FFF0E0] px-2 py-0.5 text-[11px] font-bold text-[#C2410C]">
                            Default
                          </span>
                        )}
                        <p className="mt-0.5 text-xs text-[#574E45]">
                          {a.doorNo}, {a.street}
                          {a.locality ? `, ${a.locality}` : ""} — {a.pin}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${a.tag} address`}
                        onClick={() => void handleDeleteAddress(a.id)}
                        className="rounded-lg p-2 text-[#6E6055] hover:bg-[#FCECED] hover:text-[#991B1B]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* NOTIFICATIONS TAB */}
          {tab === "notifications" && (
            <section className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6">
              <div className="border-b border-[#EFE1D2] pb-4">
                <h2 className="font-serif text-2xl font-bold text-[#241309]">
                  Notifications
                </h2>
                <p className="text-xs text-[#574E45]">
                  Choose how MFC updates you about orders.
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#EFE1D2] bg-white p-4 text-xs">
                <div className="flex flex-wrap gap-5">
                  <label className="flex items-center gap-2 font-medium text-[#241309]">
                    <input
                      type="checkbox"
                      disabled={prefsBusy}
                      checked={prefs.emailEnabled}
                      onChange={(e) => void handleTogglePref("emailEnabled", e.target.checked)}
                    />
                    Email notifications (MFC Orders)
                  </label>
                  <label className="flex items-center gap-2 font-medium text-[#241309]">
                    <input
                      type="checkbox"
                      disabled={prefsBusy}
                      checked={prefs.inAppEnabled}
                      onChange={(e) => void handleTogglePref("inAppEnabled", e.target.checked)}
                    />
                    In-app updates
                  </label>
                  <label className="flex items-center gap-2 font-medium text-[#241309]">
                    <input
                      type="checkbox"
                      disabled={prefsBusy}
                      checked={prefs.pushEnabled}
                      onChange={(e) => void handleTogglePref("pushEnabled", e.target.checked)}
                    />
                    Device alerts
                  </label>
                </div>
                <button
                  type="button"
                  disabled={pushBusy || !pushSupported || !pushConfigured}
                  onClick={() => void handleToggleBrowserPush()}
                  className={`min-h-[38px] rounded-full px-4 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    devicePushRegistered
                      ? "border border-[#DECBB8] bg-[#FCF6EA] text-[#241309] hover:bg-white"
                      : "bg-saffron text-white hover:bg-saffron-deep"
                  }`}
                >
                  {pushBusy
                    ? "Updating…"
                    : !pushSupported || !pushConfigured
                      ? "Alerts unavailable"
                      : devicePushRegistered
                        ? "Disable this device"
                        : "Enable on this device"}
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {notifications.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#574E45]">
                    No notifications yet.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl border p-4 ${
                        n.readAt
                          ? "border-[#EFE1D2] bg-white"
                          : "border-saffron/45 bg-[#FFF5E8]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#241309]">
                          {n.subject || n.type.replaceAll("_", " ")}
                        </p>
                        {!n.readAt && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(n.id)}
                            className="text-xs font-bold text-[#C2410C] hover:underline"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-[#4E433A]">{n.body}</p>
                      {n.orderId && (
                        <Link
                          href={`/orders/${encodeURIComponent(n.orderId)}`}
                          className="mt-2 inline-block text-xs font-bold text-[#C2410C] hover:underline"
                        >
                          View order #{n.orderId}
                        </Link>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* PROFILE TAB */}
          {tab === "profile" && (
            <section className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6">
              <div className="border-b border-[#EFE1D2] pb-4">
                <h2 className="font-serif text-2xl font-bold text-[#241309]">Profile</h2>
                <p className="text-xs text-[#574E45]">
                  Update your display name and review your email verification status.
                </p>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-5 max-w-md space-y-4">
                <div>
                  <label
                    htmlFor="account-full-name"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
                  >
                    Full Name
                  </label>
                  <input
                    id="account-full-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={profileName}
                    onChange={(e) => {
                      setProfileName(e.target.value);
                      if (profileError) setProfileError("");
                    }}
                    className="min-h-[46px] w-full rounded-xl border border-[#DECBB8] bg-white px-3.5 text-sm font-medium text-[#241309] outline-none focus:border-saffron"
                  />
                </div>

                <div>
                  <label
                    htmlFor="account-email"
                    className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#4E433A]"
                  >
                    Email Address
                  </label>
                  <input
                    id="account-email"
                    type="email"
                    disabled
                    value={customer.email}
                    className="min-h-[46px] w-full rounded-xl border border-[#E9DAC9] bg-[#F5EFE6] px-3.5 text-sm text-[#574E45]"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                    {customer.emailVerified ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#166534]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Verified
                      </span>
                    ) : (
                      <>
                        <span className="font-semibold text-[#9A3412]">Unverified</span>
                        <button
                          type="button"
                          disabled={resendBusy}
                          onClick={() => void handleResendVerification()}
                          className="font-bold text-[#C2410C] underline disabled:opacity-60"
                        >
                          {resendBusy ? "Sending…" : "Resend verification link"}
                        </button>
                      </>
                    )}
                  </div>
                  {resendError && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-[#991B1B]">
                      {resendError}
                    </p>
                  )}
                </div>

                {profileError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                  >
                    {profileError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={profileBusy}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-saffron px-6 text-sm font-bold text-white hover:bg-saffron-deep disabled:opacity-60"
                  >
                    {profileBusy ? "Saving…" : "Save Changes"}
                  </button>
                  <Link
                    href="/reset-password"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#DECBB8] bg-white px-5 text-xs font-bold text-[#241309] hover:border-saffron hover:text-saffron"
                  >
                    Reset Password
                  </Link>
                </div>
              </form>
            </section>
          )}

          {/* SECURITY TAB */}
          {tab === "security" && (
            <section className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE1D2] pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#241309]">
                    Security &amp; Devices
                  </h2>
                  <p className="text-xs text-[#574E45]">
                    Review devices signed into your MFC account.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRevokeOthers()}
                  className="inline-flex min-h-[38px] items-center rounded-full border border-[#F3C8CD] bg-[#FCECED] px-4 text-xs font-bold text-[#991B1B] hover:bg-[#FAD7DC]"
                >
                  Sign out other devices
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {sessions.length === 0 ? (
                  <p className="py-4 text-center text-sm text-[#574E45]">
                    No active session details available.
                  </p>
                ) : (
                  sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE1D2] bg-white p-4 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-[#241309]">
                          {s.userAgent || "Unknown device"}
                          {s.current && (
                            <span className="ml-2 rounded-full bg-[#E7F5EC] px-2 py-0.5 text-[10.5px] font-bold text-[#166534]">
                              Current
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[#574E45]">
                          Started {formatAccountDateTime(s.createdAt)}
                        </p>
                      </div>
                      {!s.current && (
                        <button
                          type="button"
                          onClick={() => void handleRevokeSession(s.id)}
                          className="font-bold text-[#991B1B] hover:underline"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Subtle Desktop Bottom Wave Accent */}
      <svg
        viewBox="0 0 1440 72"
        fill="none"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-14 w-full lg:block"
      >
        <path
          d="M0 30C220 74 440 0 760 40C1060 76 1260 12 1440 28V72H0V30Z"
          fill="#F5A154"
          opacity="0.42"
        />
        <path
          d="M0 44C260 78 520 12 860 46C1160 76 1320 28 1440 38V72H0V44Z"
          fill="#EA580C"
          opacity="0.92"
        />
      </svg>

      {/* Mobile "More" Bottom Sheet */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-[#1D0F07]/45 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMoreOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="More account options"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-3xl border-t border-[#EEDEC9] bg-[#FFFCF8] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-serif text-lg font-bold text-[#241309]">Account Options</p>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMoreOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#4E433A] hover:bg-[#FBEADC]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-1">
              {[
                { id: "notifications" as const, label: "Notifications", Icon: Bell, badge: unreadCount },
                { id: "profile" as const, label: "Profile", Icon: User },
                { id: "security" as const, label: "Security & Devices", Icon: Shield },
              ].map(({ id, label, Icon, badge }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectTab(id)}
                  className={`flex min-h-[48px] w-full items-center justify-between rounded-xl px-4 text-sm font-semibold ${
                    tab === id
                      ? "bg-[#FFF0E0] text-[#C2410C]"
                      : "text-[#241309] hover:bg-[#FCF6EA]"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    {label}
                  </span>
                  {badge && badge > 0 ? (
                    <span className="rounded-full bg-[#EA580C] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                      {badge}
                    </span>
                  ) : (
                    <ChevronRight className="h-4 w-4 text-[#7A6B60]" aria-hidden="true" />
                  )}
                </button>
              ))}
              <div className="my-2 h-px bg-[#EFE1D2]" />
              <button
                type="button"
                onClick={handleSignOut}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-4 text-sm font-semibold text-[#B91C1C] hover:bg-[#FCECED]"
              >
                <LogOut className="h-5 w-5" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Responsive Mobile Bottom Navigation with Safe-Area Support */}
      <nav
        aria-label="Account navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#EAD9C8] bg-[#FFFCF8]/98 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-6px_24px_rgba(36,19,9,0.08)] backdrop-blur-lg lg:hidden"
      >
        <div className="mx-auto grid max-w-[480px] grid-cols-5 gap-1">
          {mobileNavItems.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[10.5px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                  active
                    ? "bg-[#FCE8D5] text-[#C2410C]"
                    : "text-[#4E433A] hover:bg-[#FCF6EA]"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.3 : 1.9} aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[10.5px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
              isMoreActive || moreOpen
                ? "bg-[#FCE8D5] text-[#C2410C]"
                : "text-[#4E433A] hover:bg-[#FCF6EA]"
            }`}
          >
            <span className="relative">
              <MoreHorizontal className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#EA580C] px-1 text-[9px] font-bold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </span>
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

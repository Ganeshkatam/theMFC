"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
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
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  ShoppingBag,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { useCustomerAuth } from "@/components/CustomerAuthContext";
import { EmptyState } from "@/components/feedback/EmptyState";
import { inferToastTone, useToast } from "@/components/feedback/ToastProvider";
import { getPublicApiBase } from "@/lib/env";
import { buildAuthHref } from "@/lib/safeRedirect";
import {
  ORDER_FILTER_OPTIONS,
  canCancelReservation,
  filterOrdersByKey,
  formatAccountBranch,
  formatAccountDate,
  formatAccountDateTime,
  formatAccountTime,
  formatOrderStatusPill,
  formatPaymentMethodLabel,
  formatPaymentStatusLabel,
  formatReservationStatusPill,
  getAccountInitials,
  getFirstName,
  isOrderDeliveredStatus,
  selectUpcomingReservation,
  summarizeOrderLines,
  type AccountOrderLine,
  type OrderFilterKey,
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

export type AccountTab =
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
  decisionReason?: string | null;
  cancellationReason?: string | null;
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

export function AccountClient({ initialTab = "overview" }: { initialTab?: AccountTab }) {
  const router = useRouter();
  const toast = useToast();
  const { customer, loading, csrfToken, updateProfile, logout, authedFetch } =
    useCustomerAuth();

  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [orderFilter, setOrderFilter] = useState<OrderFilterKey>("all");

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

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
  const [showAddressForm, setShowAddressForm] = useState(false);
  const addressDoorInputRef = useRef<HTMLInputElement | null>(null);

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
    setShowAddressForm(false);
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

  const filteredOrders = useMemo(
    () => filterOrdersByKey(orders, orderFilter),
    [orders, orderFilter]
  );

  const selectTab = (next: AccountTab) => {
    setTab(next);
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
  const firstName = getFirstName(customer.name);

  const handleSignOut = () => {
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
      setShowAddressForm(false);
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
    { id: "security", label: "Security", Icon: Shield },
  ];

  const isAccountHubActive =
    tab === "overview" ||
    tab === "profile" ||
    tab === "security" ||
    tab === "notifications";

  const mobileSettingsRows: {
    id: AccountTab;
    label: string;
    subtitle: string;
    Icon: typeof User;
    badge?: number;
  }[] = [
    {
      id: "profile",
      label: "Profile",
      subtitle: "Update your personal information",
      Icon: User,
    },
    {
      id: "security",
      label: "Security",
      subtitle: "Manage password and security settings",
      Icon: Shield,
    },
    {
      id: "notifications",
      label: "Notifications",
      subtitle: "Manage your notification preferences",
      Icon: Bell,
      badge: unreadCount,
    },
    {
      id: "addresses",
      label: "Addresses",
      subtitle: "Add, edit or remove delivery addresses",
      Icon: MapPin,
    },
  ];

  return (
    <div className="relative min-h-[82vh] scroll-pb-28 overflow-x-clip bg-[#FCF6EA] pb-28 text-[#241309] lg:pb-20">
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
          className="pointer-events-none select-none object-cover object-right opacity-60"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(95deg,rgba(45,16,5,0.92)_0%,rgba(88,33,9,0.72)_52%,rgba(45,16,5,0.22)_100%)]"
        />
        <div className="relative z-10 mx-auto max-w-[1320px] px-5 pb-12 pt-8 sm:px-8 sm:pb-14 sm:pt-10 lg:px-10 lg:pb-16 lg:pt-10">
          <h1
            id="account-hero-heading"
            className="text-balance font-serif text-[32px] font-bold leading-tight tracking-tight text-white sm:text-[40px] lg:text-[44px]"
          >
            My Account
          </h1>
          <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-[#F5E6D7] sm:text-[15px]">
            <span className="lg:hidden">
              Manage your orders, reservations, addresses and account settings.
            </span>
            <span className="hidden lg:inline">
              Manage your orders, reservations, addresses and account settings in one place.
            </span>
          </p>
          <span
            aria-hidden="true"
            className="mt-3 block h-1 w-12 rounded-full bg-[#EA580C] lg:hidden"
          />
        </div>
        {/* Curved bottom transition into warm cream surface */}
        <svg
          viewBox="0 0 1440 52"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-px h-7 w-full sm:h-9 lg:hidden"
        >
          <path
            d="M0 18C260 54 640 8 1020 30C1240 42 1370 28 1440 16V52H0V18Z"
            fill="#F4A261"
            opacity="0.72"
          />
          <path
            d="M0 28C300 58 640 16 1020 36C1240 48 1370 36 1440 24V52H0V28Z"
            fill="#FCF6EA"
          />
        </svg>
      </section>

      {/* Main Content Container (slightly overlapping hero edge on desktop & mobile) */}
      <div className="relative z-10 mx-auto max-w-[1320px] lg:-mt-7 lg:rounded-t-[28px] lg:bg-[#FCF6EA] lg:px-8 lg:pt-7">
        <div className="grid grid-cols-1 gap-6 px-4 pt-0 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-7 lg:px-0">
          {/* Desktop Floating Left Navigation Card */}
          <aside className="hidden lg:block" aria-label="Account sections">
            <div className="sticky top-24 rounded-[24px] border border-[#EEDEC9] bg-[#FFFCF8] p-4 shadow-[0_8px_28px_rgba(36,19,9,0.06)]">
              <div className="flex items-center gap-3.5 border-b border-[#F2E5D6] px-1 pb-4">
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FBE5CF] text-base font-bold tracking-wide text-[#5C250B]"
                >
                  {initials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold text-[#241309]">
                    {customer.name}
                  </p>
                  <button
                    type="button"
                    onClick={() => selectTab("profile")}
                    className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#C2410C] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                  >
                    View &amp; edit profile
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <nav className="mt-3 space-y-1">
                {sidebarItems.map(({ id, label, Icon, badge }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectTab(id)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                        active
                          ? "bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] text-white shadow-[0_6px_16px_rgba(194,65,12,0.28)]"
                          : "text-[#3D2E25] hover:bg-[#F5E8D8] hover:text-[#241309]"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon
                          className="h-[18px] w-[18px]"
                          strokeWidth={active ? 2.2 : 1.8}
                          aria-hidden="true"
                        />
                        <span>{label}</span>
                      </span>
                      {badge && badge > 0 ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            active
                              ? "bg-white/25 text-white"
                              : "bg-[#FDE4CE] text-[#C2410C]"
                          }`}
                        >
                          {badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}

                <div className="my-3 h-px bg-[#EFE1D2]" />

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FCECED] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                >
                  <LogOut className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </nav>
            </div>
          </aside>

          {/* Main Workspace */}
          <div className="min-w-0 space-y-4 sm:space-y-5">
            {tab !== "overview" && (tab === "profile" || tab === "security" || tab === "notifications") && (
              <button
                type="button"
                onClick={() => selectTab("overview")}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#EEDEC9] bg-[#FFFCF8] px-3.5 text-xs font-bold text-[#3D2E25] hover:border-[#D98249] hover:text-[#C2410C] lg:hidden"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Account
              </button>
            )}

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
            <>
              {/* MOBILE ACCOUNT HUB (< lg) matching approved mobile reference */}
              <div className="-mt-4 space-y-3.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => selectTab("profile")}
                  className="flex w-full items-center justify-between gap-3 rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-4 text-left shadow-[0_8px_24px_rgba(36,19,9,0.06)] transition active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      aria-hidden="true"
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#F97316_0%,#D94F04_100%)] text-white shadow-[0_6px_16px_rgba(217,79,4,0.28)]"
                    >
                      <User className="h-7 w-7" strokeWidth={2} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-[17px] font-bold leading-snug text-[#241309] sm:text-[18px]">
                        {firstName ? `Welcome back, ${firstName}!` : "Welcome back!"}
                      </h2>
                      <p className="mt-0.5 text-xs leading-snug text-[#574E45]">
                        Manage your account and preferences
                      </p>
                    </div>
                  </div>
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FBEADC] text-[#D94F04]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </button>

                {/* 3 Compact KPI Tiles in one row (full labels, zero truncation at 360px+) */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {
                      label: "Orders",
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
                      label: "Addresses",
                      value:
                        busy && addresses.length === 0 ? "—" : String(addresses.length),
                      Icon: MapPin,
                      target: "addresses" as const,
                    },
                  ].map(({ label, value, Icon, target }) => (
                    <button
                      key={target}
                      type="button"
                      onClick={() => selectTab(target)}
                      className="flex min-h-[76px] flex-col items-start justify-between gap-2 rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-2.5 text-left shadow-[0_3px_12px_rgba(36,19,9,0.035)] transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron sm:p-3"
                    >
                      <div className="flex w-full items-center justify-between gap-1.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FBEADC] text-[#D94F04]">
                          <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                        </span>
                        <p className="text-[19px] font-bold leading-none text-[#241309] tabular-nums">
                          {value}
                        </p>
                      </div>
                      <div className="flex w-full items-center justify-between gap-1">
                        <p className="text-[11px] font-semibold leading-tight text-[#4E433A]">
                          {label}
                        </p>
                        <ChevronRight
                          className="h-3.5 w-3.5 shrink-0 text-[#D94F04]"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  ))}
                </div>

                {/* Stacked Settings Menu Card */}
                <div className="divide-y divide-[#F3E7DA] overflow-hidden rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] shadow-[0_6px_22px_rgba(36,19,9,0.04)]">
                  {mobileSettingsRows.map(({ id, label, subtitle, Icon, badge }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => selectTab(id)}
                      className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#FCF6EA]/70 active:bg-[#F5E8D8]/60 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-saffron"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span
                          aria-hidden="true"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FBEADC] text-[#D94F04]"
                        >
                          <Icon className="h-5 w-5" strokeWidth={1.9} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[15px] font-bold text-[#241309]">{label}</p>
                          <p className="mt-0.5 truncate text-xs text-[#574E45]">
                            {subtitle}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {badge && badge > 0 ? (
                          <span className="rounded-full bg-[#EA580C] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                            {badge}
                          </span>
                        ) : null}
                        <ChevronRight
                          className="h-4 w-4 text-[#7A6B60]"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  ))}
                </div>

                {/* Standalone Sign Out Card */}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[20px] border border-[#EEDEC9] bg-[#FFFCF8] px-4 py-3 text-left shadow-[0_4px_16px_rgba(36,19,9,0.035)] transition hover:bg-[#FCECED]/60 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                >
                  <span className="flex items-center gap-3.5">
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FCECED] text-[#DC2626]"
                    >
                      <LogOut className="h-[18px] w-[18px]" strokeWidth={2} />
                    </span>
                    <span className="text-[15px] font-bold text-[#B91C1C]">
                      Sign Out
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#7A6B60]" aria-hidden="true" />
                </button>
              </div>

              {/* DESKTOP OVERVIEW (lg+) */}
              <div className="hidden space-y-5 lg:block">
                {/* Identity Card */}
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)]">
                  <div className="flex min-w-0 items-center gap-4">
                    <span
                      aria-hidden="true"
                      className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full bg-[#FBE5CF] text-2xl font-bold tracking-wide text-[#5C250B]"
                    >
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-2xl font-bold text-[#241309]">
                        {customer.name}
                      </h2>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-[#4E433A]">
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

                  <button
                    type="button"
                    onClick={() => selectTab("profile")}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border border-[#D98249] bg-white px-4 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF1E1]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit Profile
                  </button>
                </div>

                {/* 4 Real Metric Cards (zero fabricated rewards/points) */}
                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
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
                      className="group flex items-center justify-between gap-2 rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-4 text-left shadow-[0_3px_14px_rgba(36,19,9,0.03)] transition hover:border-[#D98249] hover:shadow-[0_6px_18px_rgba(194,65,12,0.09)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FBEADC] text-[#D94F04]">
                          <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium leading-tight text-[#574E45]">
                            {label}
                          </p>
                          <p className="mt-0.5 text-2xl font-bold leading-none text-[#241309] tabular-nums">
                            {value}
                          </p>
                        </div>
                      </div>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FBEADC]/70 text-[#D94F04] transition group-hover:translate-x-0.5 group-hover:bg-[#EA580C] group-hover:text-white">
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>

                {/* Recent Orders + Upcoming Reservation */}
                <div className="grid grid-cols-12 gap-5">
                  <section
                    aria-labelledby="recent-orders-heading"
                    className="col-span-7 rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)]"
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
                      <EmptyState
                        variant="orders"
                        compact
                        flat
                        title="No Orders Yet"
                        description="You haven't placed any orders with MFC. Explore our menu and order your favourites."
                        actionLabel="Browse Menu"
                        actionHref="/menu"
                        actionVariant="primary"
                      />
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
                                  <p className="text-base font-bold text-[#241309] tabular-nums">
                                    ₹{total}
                                    {order.hasUnlistedRates ? "+" : ""}
                                  </p>
                                  <span
                                    className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.className}`}
                                  >
                                    {isOrderDeliveredStatus(order.status) && (
                                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    )}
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

                  <section
                    aria-labelledby="upcoming-resv-heading"
                    className="col-span-5 rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)]"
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
                      <EmptyState
                        variant="reservations"
                        compact
                        flat
                        title="No Reservations Yet"
                        description="You don't have any table reservations. Book a table for your next visit."
                        actionLabel="Reserve a Table"
                        actionHref="/reservations"
                        actionVariant="outline"
                      />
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
                                <p className="flex items-center gap-1.5 whitespace-nowrap font-semibold text-[#241309]">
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
            </>
          )}

          {/* ORDERS TAB */}
          {tab === "orders" && (
            <section
              aria-labelledby="account-orders-heading"
              className="rounded-[24px] border border-[#EEDEC9] bg-[#FFFCF8] p-4 shadow-[0_6px_24px_rgba(36,19,9,0.05)] sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBEADC] text-[#D94F04]"
                  >
                    <ShoppingBag className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <div>
                    <h2
                      id="account-orders-heading"
                      className="text-balance font-serif text-2xl font-bold leading-tight text-[#241309] sm:text-[28px]"
                    >
                      Orders
                    </h2>
                    <p className="mt-0.5 text-xs text-[#574E45] sm:text-sm">
                      Track and manage your food orders.
                    </p>
                  </div>
                </div>
                <Link
                  href="/menu"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-5 text-xs font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.22)] transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Order Again
                </Link>
              </div>

              {/* Filter Pills */}
              <div
                role="group"
                aria-label="Filter orders by status"
                className="flex items-center gap-2 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {ORDER_FILTER_OPTIONS.map(({ key, label }) => {
                  const active = orderFilter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOrderFilter(key)}
                      className={`min-h-[38px] shrink-0 rounded-full px-4 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                        active
                          ? "bg-[#FCE8D5] font-bold text-[#C2410C]"
                          : "border border-[#E9DAC9] bg-white text-[#4E433A] hover:border-[#D98249] hover:text-[#241309]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3">
                {orders.length === 0 ? (
                  <EmptyState
                    variant="orders"
                    flat
                    title="No Orders Yet"
                    description="You haven't placed any orders with MFC. Explore our menu and order your favourites."
                    actionLabel="Browse Menu"
                    actionHref="/menu"
                    actionVariant="primary"
                  />
                ) : filteredOrders.length === 0 ? (
                  <EmptyState
                    variant="results"
                    compact
                    flat
                    title={`No ${orderFilter} orders found`}
                    description="Try another filter to see the rest of your order history."
                    actionLabel="Show all orders"
                    onAction={() => setOrderFilter("all")}
                    actionVariant="outline"
                  />
                ) : (
                  filteredOrders.map((o) => {
                    const pill = formatOrderStatusPill(o.status);
                    const total = o.payableTotalInr ?? o.knownSubtotal;
                    const delivered = isOrderDeliveredStatus(o.status);
                    return (
                      <article
                        key={o.id}
                        className="flex flex-col gap-3 rounded-2xl border border-[#EFE1D2] bg-white p-4 transition hover:border-[#DEC2A7] sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <span
                            aria-hidden="true"
                            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#FFF0E0] text-[#D94F04] sm:h-16 sm:w-16"
                          >
                            <ShoppingBag className="h-6 w-6" strokeWidth={1.8} />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-bold text-[#241309]">
                              Order #{o.id}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-[#4E433A]">
                              {summarizeOrderLines(o.lines)}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#6E6055]">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                                {formatAccountDateTime(o.createdAt)}
                              </span>
                              <span className="capitalize">
                                {o.fulfillment.replaceAll("_", " ")}
                              </span>
                              {o.paymentMethod && (
                                <span>
                                  {formatPaymentMethodLabel(o.paymentMethod)}
                                  {o.paymentStatus
                                    ? ` (${formatPaymentStatusLabel(o.paymentStatus)})`
                                    : ""}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 border-t border-[#F4E9DC] pt-3 sm:shrink-0 sm:justify-end sm:border-t-0 sm:pt-0">
                          <div className="text-left sm:text-right">
                            <p className="text-base font-bold text-[#241309] tabular-nums">
                              ₹{total}
                              {o.hasUnlistedRates ? "+" : ""}
                            </p>
                            <span
                              className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pill.className}`}
                            >
                              {delivered && (
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              )}
                              {pill.label}
                            </span>
                            {o.discountAmountInr && o.discountAmountInr > 0 ? (
                              <p className="mt-0.5 text-[11px] font-medium text-leaf tabular-nums">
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
                            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-[#D98249] bg-white px-4 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF1E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                          >
                            View Details
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>

              {/* Browse Menu Callout Banner */}
              <div className="mt-5 flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#F0E1D0] bg-[#FCF4E8] p-4 sm:flex-row sm:items-center sm:px-6 sm:py-5">
                <div className="flex items-center gap-4">
                  <Image
                    src="/images/empty/no-orders.webp"
                    alt=""
                    width={1016}
                    height={854}
                    unoptimized
                    aria-hidden="true"
                    className="h-14 w-16 shrink-0 select-none object-contain sm:h-16 sm:w-[72px]"
                  />
                  <div>
                    <h3 className="font-serif text-lg font-bold text-[#241309] sm:text-xl">
                      Looking for something else?
                    </h3>
                    <p className="mt-0.5 text-xs text-[#574E45] sm:text-sm">
                      Explore our menu and place a new order.
                    </p>
                  </div>
                </div>
                <Link
                  href="/menu"
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-5 text-xs font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.22)] transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                >
                  Browse Menu
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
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
                {busy && reservations.length === 0 ? (
                  <div className="space-y-3" aria-busy="true" aria-label="Loading reservations">
                    {[0, 1].map((i) => (
                      <div
                        key={i}
                        className="h-24 animate-pulse rounded-xl border border-[#EFE1D2] bg-white/80"
                      />
                    ))}
                  </div>
                ) : reservations.length === 0 ? (
                  <EmptyState
                    variant="reservations"
                    flat
                    title="No Reservations Yet"
                    description="You don't have any table reservations. Book a table for your next visit."
                    actionLabel="Reserve a Table"
                    actionHref="/reservations"
                    actionVariant="outline"
                  />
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
                            {r.decisionReason && (
                              <p className="text-[#5A4A40]">Branch note: {r.decisionReason}</p>
                            )}
                            {r.cancellationReason && (
                              <p className="text-[#991B1B]">Cancelled: {r.cancellationReason}</p>
                            )}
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
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE1D2] pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#241309]">
                    Saved Addresses
                  </h2>
                  <p className="text-xs text-[#574E45]">
                    Manage delivery addresses for faster checkout.
                  </p>
                </div>
                {addresses.length > 0 && !showAddressForm && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddressError("");
                      setShowAddressForm(true);
                      requestAnimationFrame(() => addressDoorInputRef.current?.focus());
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-4 text-xs font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.22)] transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Address
                  </button>
                )}
              </div>

              {showAddressForm && (
                <form
                  onSubmit={handleAddAddress}
                  className="mt-4 rounded-2xl border border-[#EFE1D2] bg-white p-4 sm:p-5"
                >
                  <div className="mb-3.5 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#241309]">
                      Add New Address
                    </h3>
                    <button
                      type="button"
                      aria-label="Close address form"
                      onClick={() => {
                        setShowAddressForm(false);
                        setAddressError("");
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#574E45] hover:bg-[#F5E8D8] hover:text-[#241309]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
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
                      ref={addressDoorInputRef}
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
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={addressBusy}
                        className="min-h-[44px] flex-1 rounded-xl bg-saffron px-4 text-sm font-bold text-white hover:bg-saffron-deep disabled:opacity-60"
                      >
                        {addressBusy ? "Saving…" : "Save Address"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddressForm(false);
                          setAddressError("");
                        }}
                        className="min-h-[44px] rounded-xl border border-[#DECBB8] bg-white px-4 text-sm font-semibold text-[#4E433A] hover:bg-[#FCF6EA]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>

                  {addressError && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
                    >
                      {addressError}
                    </p>
                  )}
                </form>
              )}

              <div className="mt-5 space-y-2.5">
                {addresses.length === 0 ? (
                  !showAddressForm && (
                    <EmptyState
                      variant="addresses"
                      flat
                      title="No Saved Addresses"
                      description="You haven't added any delivery address yet. Add an address for a faster checkout."
                      actionLabel="Add Address"
                      onAction={() => {
                        setAddressError("");
                        setShowAddressForm(true);
                        requestAnimationFrame(() => addressDoorInputRef.current?.focus());
                      }}
                      actionVariant="outline"
                    />
                  )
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

          {/* NOTIFICATIONS SETTINGS TAB */}
          {tab === "notifications" && (
            <section
              aria-labelledby="notification-settings-heading"
              className="rounded-2xl border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6"
            >
              <div className="border-b border-[#EFE1D2] pb-4">
                <h2
                  id="notification-settings-heading"
                  className="font-serif text-2xl font-bold text-[#241309]"
                >
                  Notification Settings
                </h2>
                <p className="mt-0.5 text-xs text-[#574E45] sm:text-sm">
                  Choose how MFC sends you order, reservation, and account updates.
                </p>
              </div>

              <div className="mt-5 divide-y divide-[#F2E5D6] overflow-hidden rounded-2xl border border-[#EFE1D2] bg-white">
                {(
                  [
                    {
                      key: "emailEnabled",
                      title: "Email Notifications",
                      description:
                        "Order confirmations, receipts, and status updates sent from MFC Orders.",
                      checked: prefs.emailEnabled,
                    },
                    {
                      key: "inAppEnabled",
                      title: "In-App Updates",
                      description:
                        "Show live order and reservation alerts in the notification bell in your header.",
                      checked: prefs.inAppEnabled,
                    },
                    {
                      key: "pushEnabled",
                      title: "Device Alerts",
                      description:
                        "Allow real-time push alerts on devices where you enable browser notifications.",
                      checked: prefs.pushEnabled,
                    },
                  ] as const
                ).map(({ key, title, description, checked }) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5"
                  >
                    <div className="min-w-0">
                      <p
                        id={`pref-label-${key}`}
                        className="text-sm font-bold text-[#241309]"
                      >
                        {title}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#574E45]">
                        {description}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      aria-labelledby={`pref-label-${key}`}
                      disabled={prefsBusy || !csrfToken}
                      onClick={() => void handleTogglePref(key, !checked)}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${
                        checked ? "bg-[#EA580C]" : "bg-[#D6C5B3]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                          checked ? "translate-x-[22px]" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#EFE1D2] bg-[#FCF4E8]/80 px-4 py-4 sm:px-5">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FBEADC] text-[#D94F04]"
                  >
                    <Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#241309]">This Device</p>
                    <p className="mt-0.5 text-xs text-[#574E45]">
                      {!pushSupported || !pushConfigured
                        ? "Browser alerts aren't available on this browser right now."
                        : devicePushRegistered
                          ? "Browser alerts are enabled on this device."
                          : "Enable browser alerts to get instant updates while away from the tab."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={pushBusy || !pushSupported || !pushConfigured || !csrfToken}
                  onClick={() => void handleToggleBrowserPush()}
                  className={`min-h-[40px] shrink-0 rounded-full px-5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    devicePushRegistered
                      ? "border border-[#DECBB8] bg-white text-[#241309] hover:bg-[#FCF6EA]"
                      : "bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] text-white shadow-[0_4px_12px_rgba(194,65,12,0.2)] hover:opacity-95"
                  }`}
                >
                  {pushBusy
                    ? "Updating…"
                    : !pushSupported || !pushConfigured
                      ? "Alerts unavailable"
                      : devicePushRegistered
                        ? "Disable on this device"
                        : "Enable on this device"}
                </button>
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

      {/* Responsive Mobile Bottom Navigation with Safe-Area Support */}
      <nav
        aria-label="Account navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#EAD9C8] bg-[#FFFCF8]/98 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-0 shadow-[0_-6px_24px_rgba(36,19,9,0.08)] backdrop-blur-lg lg:hidden"
      >
        <div className="mx-auto grid max-w-[480px] grid-cols-5 gap-1">
          <Link
            href="/"
            className="relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 pt-2 text-[10.5px] font-semibold text-[#4E433A] transition hover:text-[#241309] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <Home className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
            <span className="truncate">Home</span>
          </Link>

          {(
            [
              { id: "orders", label: "Orders", Icon: ShoppingBag },
              { id: "reservations", label: "Reservations", Icon: CalendarDays },
              { id: "addresses", label: "Addresses", Icon: MapPin },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 pt-2 text-[10.5px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
                  active ? "text-[#C2410C]" : "text-[#4E433A] hover:text-[#241309]"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-[3px] w-10 rounded-full bg-[#EA580C]"
                  />
                )}
                <Icon
                  className="h-5 w-5"
                  strokeWidth={active ? 2.3 : 1.9}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => selectTab("overview")}
            aria-current={isAccountHubActive ? "page" : undefined}
            className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 pt-2 text-[10.5px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
              isAccountHubActive
                ? "text-[#C2410C]"
                : "text-[#4E433A] hover:text-[#241309]"
            }`}
          >
            {isAccountHubActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 h-[3px] w-10 rounded-full bg-[#EA580C]"
              />
            )}
            <span className="relative">
              <User
                className="h-5 w-5"
                strokeWidth={isAccountHubActive ? 2.3 : 1.9}
                aria-hidden="true"
              />
              {unreadCount > 0 && (
                <span className="absolute -right-2 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#EA580C] px-1 text-[9px] font-bold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </span>
            <span className="truncate">Account</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

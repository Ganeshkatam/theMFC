"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock, LogOut, Plus, RefreshCw, Save, Shield } from "lucide-react";

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "owner" | "manager";
  branchId: string | null;
}

interface MenuItem {
  id: string;
  name: string;
  category: string;
  floor: "ground" | "first";
  dietary: "veg" | "non-veg";
  rate: number | null;
  unit: string;
  available: boolean;
}

interface MenuCategory {
  id: string;
  label: string;
}

interface Branch {
  id: string;
  shortName: string;
  hoursSummary: string;
  isHoursVerified: boolean;
}

interface OrderRecord {
  id: string;
  branchName: string;
  fulfillment: "pickup" | "delivery";
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  lines: { productId: string; name: string; quantity: number; rateLabel: string }[];
  knownSubtotal: number;
  hasUnlistedRates: boolean;
  status: string;
  createdAt: string;
}

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: "owner" | "manager";
  branchId: string | null;
  active: boolean;
  createdAt: string;
}

interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetId: string | null;
  details: string | null;
}

type AdminTab = "orders" | "catalog" | "branches" | "staff" | "audit";

const API_BASE = (
  process.env.NEXT_PUBLIC_MFC_API_URL || "http://localhost:4000"
).replace(/\/+$/, "");

const TOKEN_KEY = "mfc_admin_token";

function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getStoredToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

const STATUS_BADGE: Record<string, string> = {
  ORDER_PLACED: "bg-[#9e5705] text-white",
  CONFIRMED: "bg-[#9e5705] text-white",
  PREPARING: "bg-[#9e5705] text-white",
  READY_FOR_PICKUP: "bg-[#14663b] text-white",
  OUT_FOR_DELIVERY: "bg-[#14663b] text-white",
  DELIVERED: "bg-[#14663b] text-white",
  CANCELLED: "bg-[#b81429] text-white",
};

export function AdminWorkspace() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [setupName, setSetupName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState<AdminTab>("orders");

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  // New menu item state
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("sweets");
  const [newFloor, setNewFloor] = useState<"ground" | "first">("ground");
  const [newDiet, setNewDiet] = useState<"veg" | "non-veg">("veg");
  const [newRate, setNewRate] = useState("");
  const [newUnit, setNewUnit] = useState("per kg");

  // New staff state (owner-only)
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRole, setStaffRole] = useState<"manager" | "owner">("manager");
  const [staffBranchId, setStaffBranchId] = useState("thagarapuvalasa");

  const loadWorkspaceData = useCallback(async (currentUser: AuthUser) => {
    setLoading(true);
    try {
      const requests: Promise<Response>[] = [
        fetch(`${API_BASE}/store`, { cache: "no-store" }),
        fetch(`${API_BASE}/admin/orders`, {
          credentials: "include",
          headers: authHeaders(),
        }),
      ];

      if (currentUser.role === "owner") {
        requests.push(
          fetch(`${API_BASE}/admin/staff`, {
            credentials: "include",
            headers: authHeaders(),
          }),
          fetch(`${API_BASE}/admin/audit-logs`, {
            credentials: "include",
            headers: authHeaders(),
          })
        );
      }

      const [storeRes, ordersRes, staffRes, auditRes] = await Promise.all(requests);

      if (ordersRes.status === 401) {
        setStoredToken(null);
        setUser(null);
        setAuthError("Your session has expired. Please sign in again.");
        return;
      }

      if (storeRes.ok) {
        const store = await storeRes.json();
        setMenu(store.menu ?? []);
        setCategories(store.categories ?? []);
        setBranches(store.branches ?? []);
      }

      if (ordersRes.ok) {
        const ord = await ordersRes.json();
        setOrders(ord.orders ?? []);
      }

      if (staffRes?.ok) {
        const s = await staffRes.json();
        setStaff(s.staff ?? []);
      }

      if (auditRes?.ok) {
        const a = await auditRes.json();
        setAuditLogs(a.logs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const checkSession = async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/me`, {
          credentials: "include",
          headers: authHeaders(),
        });
        if (!cancelled && res.ok) {
          const data = (await res.json()) as { user: AuthUser };
          setUser(data.user);
          await loadWorkspaceData(data.user);
          return;
        }
        setStoredToken(null);
        const setupRes = await fetch(`${API_BASE}/auth/setup-status`);
        if (!cancelled && setupRes.ok) {
          const setup = (await setupRes.json()) as { needsSetup: boolean };
          setNeedsSetup(Boolean(setup.needsSetup));
        }
      } catch {
        // Not signed in or API unreachable
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    };

    void checkSession();
    return () => {
      cancelled = true;
    };
  }, [loadWorkspaceData]);

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/setup-owner`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ name: setupName, email, password }),
      });

      const data = (await res.json()) as {
        user?: AuthUser;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error || "Could not create owner account.");
        return;
      }

      if (data.token) setStoredToken(data.token);
      setNeedsSetup(false);
      setUser(data.user);
      setPassword("");
      await loadWorkspaceData(data.user);
    } catch {
      setAuthError("We couldn't connect to the MFC API.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json()) as {
        user?: AuthUser;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setAuthError(data.error || "Invalid email or password.");
        return;
      }

      if (data.token) setStoredToken(data.token);
      setUser(data.user);
      setPassword("");
      await loadWorkspaceData(data.user);
    } catch {
      setAuthError("We couldn't connect to the MFC API.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch(`${API_BASE}/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: authHeaders(),
    });
    setStoredToken(null);
    setUser(null);
    setOrders([]);
    setStaff([]);
    setAuditLogs([]);
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    setStatusMsg("");
    const res = await fetch(
      `${API_BASE}/admin/orders/${encodeURIComponent(orderId)}/status`,
      {
        method: "PATCH",
        headers: authHeaders({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ status }),
      }
    );
    if (!res.ok) {
      setStatusMsg("Something went wrong. Please try again.");
      return;
    }
    const data = await res.json();
    setOrders((prev) => prev.map((o) => (o.id === orderId ? data.order : o)));
    setConfirmCancelId(null);
    setStatusMsg(`Order ${orderId} updated to ${status.replaceAll("_", " ")}.`);
  };

  const updateItem = async (
    id: string,
    patch: { available?: boolean; rate?: number | null; unit?: string }
  ) => {
    setStatusMsg("");
    const res = await fetch(`${API_BASE}/menu`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({ id, ...patch }),
    });
    if (!res.ok) {
      setStatusMsg("Something went wrong. Please try again.");
      return;
    }
    const data = await res.json();
    setMenu((prev) => prev.map((m) => (m.id === id ? data.item : m)));
    setStatusMsg("Changes saved.");
  };

  const addNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setStatusMsg("");
    const parsedRate = newRate.trim() === "" ? null : Number(newRate);
    const res = await fetch(`${API_BASE}/menu`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({
        name: newName.trim(),
        category: newCategory,
        floor: newFloor,
        dietary: newDiet,
        rate: Number.isFinite(parsedRate) ? parsedRate : null,
        unit: newUnit,
        available: true,
      }),
    });
    if (!res.ok) {
      setStatusMsg("Something went wrong. Please try again.");
      return;
    }
    const data = await res.json();
    setMenu((prev) => [...prev, data.item]);
    setNewName("");
    setNewRate("");
    setStatusMsg(`Added "${data.item.name}".`);
  };

  const toggleBranchVerified = async (branch: Branch) => {
    const res = await fetch(`${API_BASE}/branches`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({
        id: branch.id,
        isHoursVerified: !branch.isHoursVerified,
      }),
    });
    if (!res.ok) {
      setStatusMsg("Access restricted or failed to update branch.");
      return;
    }
    const data = await res.json();
    setBranches((prev) =>
      prev.map((b) => (b.id === branch.id ? data.branch : b))
    );
    setStatusMsg("Changes saved.");
  };

  const createStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg("");
    const res = await fetch(`${API_BASE}/admin/staff`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({
        name: staffName,
        email: staffEmail,
        password: staffPassword,
        role: staffRole,
        branchId: staffRole === "manager" ? staffBranchId : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "Could not create staff account.");
      return;
    }
    setStaff((prev) => [...prev, data.staff]);
    setStaffName("");
    setStaffEmail("");
    setStaffPassword("");
    setStatusMsg(`Created staff account for ${data.staff.email}.`);
  };

  const toggleStaffActive = async (member: StaffMember) => {
    const res = await fetch(`${API_BASE}/admin/staff/${encodeURIComponent(member.id)}`, {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      credentials: "include",
      body: JSON.stringify({ active: !member.active }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "Could not update staff status.");
      return;
    }
    setStaff((prev) => prev.map((s) => (s.id === member.id ? data.staff : s)));
    setStatusMsg(
      data.staff.active ? "Staff reactivated." : "Staff deactivated."
    );
  };

  if (checkingSession) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-[16px] border border-border-warm bg-white p-8 text-center text-sm text-grey">
        Checking session…
      </div>
    );
  }

  if (!user) {
    if (needsSetup) {
      return (
        <form
          onSubmit={handleSetupOwner}
          className="mx-auto mt-10 max-w-md rounded-[16px] border border-border-warm bg-white p-6 shadow-xs sm:p-8"
        >
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-[10px] bg-maroon text-white">
            <Shield className="h-5 w-5" />
          </div>
          <h1 className="font-serif text-2xl font-bold text-charcoal">
            Configure Owner Account
          </h1>
          <p className="mt-1 text-xs text-grey">
            One-time setup · Locks permanently once the first owner account is saved.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="setup-name"
                className="block text-sm font-medium text-charcoal"
              >
                Full Name <span className="text-error">*</span>
              </label>
              <input
                id="setup-name"
                type="text"
                required
                value={setupName}
                onChange={(e) => setSetupName(e.target.value)}
                placeholder="Enter your full name"
                className="mt-1.5 h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3 text-sm focus:outline-2 focus:outline-maroon"
              />
            </div>

            <div>
              <label
                htmlFor="setup-email"
                className="block text-sm font-medium text-charcoal"
              >
                Owner Email <span className="text-error">*</span>
              </label>
              <input
                id="setup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@manikantafoodcourt.in"
                className="mt-1.5 h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3 text-sm focus:outline-2 focus:outline-maroon"
              />
            </div>

            <div>
              <label
                htmlFor="setup-password"
                className="block text-sm font-medium text-charcoal"
              >
                Password (8+ characters) <span className="text-error">*</span>
              </label>
              <input
                id="setup-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="mt-1.5 h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3 text-sm focus:outline-2 focus:outline-maroon"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs font-semibold text-error">
                {authError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-5 min-h-[44px] w-full rounded-[10px] bg-maroon px-5 py-2.5 text-sm font-semibold text-white hover:bg-maroon-deep disabled:opacity-50"
          >
            {loading ? "Configuring…" : "Create Owner Account"}
          </button>
        </form>
      );
    }

    return (
      <form
        onSubmit={handleLogin}
        className="mx-auto mt-10 max-w-md rounded-[16px] border border-border-warm bg-white p-6 shadow-xs sm:p-8"
      >
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-[10px] bg-maroon text-white">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="font-serif text-2xl font-bold text-charcoal">
          Sign In to MFC Admin
        </h1>
        <p className="mt-1 text-xs text-grey">
          Authenticated session · Connected API:{" "}
          <span className="font-medium text-charcoal">{API_BASE}</span>
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="admin-email"
              className="block text-sm font-medium text-charcoal"
            >
              Staff Email <span className="text-error">*</span>
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@manikantafoodcourt.in"
              className="mt-1.5 h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3 text-sm focus:outline-2 focus:outline-maroon"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-sm font-medium text-charcoal"
            >
              Password <span className="text-error">*</span>
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1.5 h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3 text-sm focus:outline-2 focus:outline-maroon"
            />
          </div>

          {authError && (
            <p role="alert" className="text-xs font-semibold text-error">
              {authError}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-5 min-h-[44px] w-full rounded-[10px] bg-maroon px-5 py-2.5 text-sm font-semibold text-white hover:bg-maroon-deep disabled:opacity-50"
        >
          {loading ? "Signing in…" : "Sign In"}
        </button>
      </form>
    );
  }

  const pendingCount = orders.filter((o) => o.status === "ORDER_PLACED").length;
  const preparingCount = orders.filter(
    (o) => o.status === "CONFIRMED" || o.status === "PREPARING"
  ).length;
  const readyCount = orders.filter(
    (o) => o.status === "READY_FOR_PICKUP" || o.status === "OUT_FOR_DELIVERY"
  ).length;
  const availableCount = menu.filter((m) => m.available).length;

  const tabs: { id: AdminTab; label: string }[] = [
    { id: "orders", label: `Orders (${orders.length})` },
    { id: "catalog", label: `Availability & Rates (${menu.length})` },
    { id: "branches", label: `Branches (${branches.length})` },
  ];
  if (user.role === "owner") {
    tabs.push(
      { id: "staff", label: `Staff (${staff.length})` },
      { id: "audit", label: "Audit Log" }
    );
  }

  return (
    <div className="space-y-6">
      {/* Signed-in Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border-warm bg-white px-4 py-3 text-xs">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-maroon" />
          <span className="font-semibold text-charcoal">{user.name}</span>
          <span className="text-grey">({user.email})</span>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold capitalize text-amber-900">
            {user.role}
            {user.branchId ? ` · ${user.branchId}` : ""}
          </span>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1.5 font-semibold text-grey hover:text-error"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      {/* Real-Record Operational Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[12px] border border-border-warm bg-white p-4">
          <p className="text-xs font-medium text-grey">Pending Orders</p>
          <p className="mt-1 text-2xl font-bold text-charcoal tabular-nums">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-[12px] border border-border-warm bg-white p-4">
          <p className="text-xs font-medium text-grey">Preparing</p>
          <p className="mt-1 text-2xl font-bold text-gold tabular-nums">
            {preparingCount}
          </p>
        </div>
        <div className="rounded-[12px] border border-border-warm bg-white p-4">
          <p className="text-xs font-medium text-grey">Ready / Dispatched</p>
          <p className="mt-1 text-2xl font-bold text-success tabular-nums">
            {readyCount}
          </p>
        </div>
        <div className="rounded-[12px] border border-border-warm bg-white p-4">
          <p className="text-xs font-medium text-grey">Available Items</p>
          <p className="mt-1 text-2xl font-bold text-charcoal tabular-nums">
            {availableCount}/{menu.length}
          </p>
        </div>
      </div>

      {/* Horizontal Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-4">
        <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === tab.id
                  ? "bg-maroon text-white"
                  : "border border-border-warm bg-white text-charcoal hover:border-maroon"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => loadWorkspaceData(user)}
          disabled={loading}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-border-warm bg-white px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-maroon"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-[10px] border border-success/35 bg-white px-4 py-2.5 text-xs font-semibold text-success"
        >
          {statusMsg}
        </div>
      )}

      {activeTab === "orders" && (
        <section className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-[14px] border border-border-warm bg-white p-8 text-center text-sm text-grey">
              No orders placed yet.
            </div>
          ) : (
            orders.map((order) => (
              <article
                key={order.id}
                className="rounded-[14px] border border-border-warm bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-warm pb-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold tabular-nums">{order.id}</span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          STATUS_BADGE[order.status] ?? "bg-[#404754] text-white"
                        }`}
                      >
                        {order.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-grey">
                      {order.customerName} · {order.customerPhone} ·{" "}
                      <strong className="capitalize text-charcoal">
                        {order.fulfillment}
                      </strong>{" "}
                      ({order.branchName})
                    </p>
                  </div>
                  <p className="text-sm font-semibold tabular-nums">
                    {order.knownSubtotal > 0
                      ? `₹${order.knownSubtotal}${order.hasUnlistedRates ? " + in-store" : ""}`
                      : "In-store rates"}
                  </p>
                </div>

                <ul className="mt-3 space-y-1 text-xs">
                  {order.lines.map((l) => (
                    <li key={l.productId}>
                      {l.quantity} × {l.name} ({l.rateLabel})
                    </li>
                  ))}
                </ul>

                {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-warm pt-3">
                    {order.status === "ORDER_PLACED" && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(order.id, "CONFIRMED")}
                        className="min-h-[36px] rounded-[10px] bg-maroon px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm Order
                      </button>
                    )}
                    {order.status === "CONFIRMED" && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(order.id, "PREPARING")}
                        className="min-h-[36px] rounded-[10px] bg-maroon px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Mark Preparing
                      </button>
                    )}
                    {order.status === "PREPARING" && (
                      <button
                        type="button"
                        onClick={() =>
                          updateOrderStatus(
                            order.id,
                            order.fulfillment === "delivery"
                              ? "OUT_FOR_DELIVERY"
                              : "READY_FOR_PICKUP"
                          )
                        }
                        className="min-h-[36px] rounded-[10px] bg-maroon px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        {order.fulfillment === "delivery"
                          ? "Out for Delivery"
                          : "Mark as Ready"}
                      </button>
                    )}
                    {(order.status === "READY_FOR_PICKUP" ||
                      order.status === "OUT_FOR_DELIVERY") && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(order.id, "DELIVERED")}
                        className="min-h-[36px] rounded-[10px] bg-maroon px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Mark Delivered
                      </button>
                    )}

                    {confirmCancelId === order.id ? (
                      <div className="ml-auto flex items-center gap-2">
                        <span className="text-xs font-medium text-error">
                          Cancel this order?
                        </span>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="min-h-[36px] rounded-[10px] border border-border-warm px-3 py-1.5 text-xs font-semibold"
                        >
                          Keep Order
                        </button>
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(order.id, "CANCELLED")}
                          className="min-h-[36px] rounded-[10px] bg-error px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Cancel Order
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(order.id)}
                        className="ml-auto text-xs font-semibold text-error hover:underline"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      )}

      {activeTab === "catalog" && (
        <div className="space-y-6">
          <form
            onSubmit={addNewItem}
            className="rounded-[14px] border border-border-warm bg-white p-5 sm:p-6"
          >
            <h2 className="font-serif text-xl font-semibold">
              Add Confirmed Menu Item
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Item name"
                className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm lg:col-span-2"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={newFloor}
                onChange={(e) => setNewFloor(e.target.value as "ground" | "first")}
                className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm"
              >
                <option value="ground">Ground Floor</option>
                <option value="first">First Floor</option>
              </select>
              <select
                value={newDiet}
                onChange={(e) => setNewDiet(e.target.value as "veg" | "non-veg")}
                className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm"
              >
                <option value="veg">Veg</option>
                <option value="non-veg">Non-Veg</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  value={newRate}
                  onChange={(e) => setNewRate(e.target.value)}
                  placeholder="₹ Rate"
                  className="h-[44px] w-24 rounded-[10px] border border-border-warm bg-gray-50 px-2.5 text-sm"
                />
                <input
                  type="text"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  placeholder="per kg"
                  className="h-[44px] w-full rounded-[10px] border border-border-warm bg-gray-50 px-2.5 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-maroon px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Save Changes
            </button>
          </form>

          <section className="rounded-[14px] border border-border-warm bg-white p-5 sm:p-6">
            <div className="divide-y divide-border-warm">
              {menu.map((item) => (
                <AdminItemRow key={item.id} item={item} onSave={updateItem} />
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === "branches" && (
        <section className="grid gap-3 sm:grid-cols-3">
          {branches.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between gap-3 rounded-[12px] border border-border-warm bg-white p-4"
            >
              <div>
                <p className="text-sm font-semibold">{b.shortName}</p>
                <p className="text-xs text-grey">{b.hoursSummary}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleBranchVerified(b)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  b.isHoursVerified
                    ? "bg-success text-white"
                    : "border border-maroon text-maroon"
                }`}
              >
                {b.isHoursVerified ? "Verified" : "Unverified"}
              </button>
            </div>
          ))}
        </section>
      )}

      {activeTab === "staff" && user.role === "owner" && (
        <div className="space-y-6">
          <form
            onSubmit={createStaff}
            className="rounded-[14px] border border-border-warm bg-white p-5 sm:p-6"
          >
            <h2 className="font-serif text-xl font-semibold">
              Add Staff Access
            </h2>
            <p className="mt-1 text-xs text-grey">
              Only signed-in Owners can create accounts for branch managers or co-owners.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Full name"
                className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm"
              />
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="Staff email"
                className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                placeholder="Password (8+ chars)"
                className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm"
              />
              <select
                value={staffRole}
                onChange={(e) =>
                  setStaffRole(e.target.value as "manager" | "owner")
                }
                className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm"
              >
                <option value="manager">Branch Manager</option>
                <option value="owner">Owner</option>
              </select>
              {staffRole === "manager" && (
                <select
                  value={staffBranchId}
                  onChange={(e) => setStaffBranchId(e.target.value)}
                  className="h-[44px] rounded-[10px] border border-border-warm bg-gray-50 px-3 text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.shortName}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <button
              type="submit"
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-maroon px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Create Staff Account
            </button>
          </form>

          <section className="rounded-[14px] border border-border-warm bg-white p-5 sm:p-6">
            <div className="divide-y divide-border-warm">
              {staff.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {member.name}{" "}
                      <span className="text-xs font-normal text-grey">
                        ({member.email})
                      </span>
                    </p>
                    <p className="text-xs capitalize text-grey">
                      {member.role}
                      {member.branchId ? ` · ${member.branchId}` : " · All branches"}
                    </p>
                  </div>
                  {member.id !== user.id && (
                    <button
                      type="button"
                      onClick={() => toggleStaffActive(member)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                        member.active
                          ? "border border-error/40 text-error hover:bg-error hover:text-white"
                          : "bg-success text-white"
                      }`}
                    >
                      {member.active ? "Deactivate Staff" : "Reactivate"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === "audit" && user.role === "owner" && (
        <section className="rounded-[14px] border border-border-warm bg-white p-5 sm:p-6">
          <h2 className="mb-4 font-serif text-xl font-semibold">Audit Log</h2>
          <div className="divide-y divide-border-warm text-xs">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <span className="font-semibold text-charcoal">
                    {log.action}
                  </span>{" "}
                  <span className="text-grey">by {log.actorEmail}</span>
                  {log.targetId && (
                    <span className="text-grey"> · {log.targetId}</span>
                  )}
                  {log.details && (
                    <span className="text-grey"> ({log.details})</span>
                  )}
                </div>
                <span className="text-grey tabular-nums">
                  {new Date(log.timestamp).toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function AdminItemRow({
  item,
  onSave,
}: {
  item: MenuItem;
  onSave: (
    id: string,
    patch: { available?: boolean; rate?: number | null; unit?: string }
  ) => Promise<void>;
}) {
  const [rateVal, setRateVal] = useState(item.rate === null ? "" : String(item.rate));
  const [unitVal, setUnitVal] = useState(item.unit);

  return (
    <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-semibold">{item.name}</p>
        <p className="text-xs text-grey">
          {item.category} · {item.dietary}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          min="0"
          value={rateVal}
          onChange={(e) => setRateVal(e.target.value)}
          placeholder="In-store"
          className="h-[36px] w-24 rounded-[8px] border border-border-warm bg-gray-50 px-2.5 text-xs tabular-nums"
        />
        <input
          type="text"
          value={unitVal}
          onChange={(e) => setUnitVal(e.target.value)}
          className="h-[36px] w-24 rounded-[8px] border border-border-warm bg-gray-50 px-2.5 text-xs"
        />
        <button
          type="button"
          onClick={() =>
            onSave(item.id, {
              rate: rateVal.trim() === "" ? null : Number(rateVal),
              unit: unitVal,
            })
          }
          className="inline-flex h-[36px] items-center gap-1 rounded-[8px] border border-border-warm bg-gray-50 px-3 text-xs font-semibold hover:border-maroon"
        >
          <Save className="h-3.5 w-3.5" />
          Save Changes
        </button>
        <button
          type="button"
          onClick={() => onSave(item.id, { available: !item.available })}
          className={`h-[36px] rounded-full px-3 text-xs font-semibold ${
            item.available ? "bg-success text-white" : "bg-gray-200 text-charcoal"
          }`}
        >
          {item.available ? "Available" : "Sold Out"}
        </button>
      </div>
    </div>
  );
}

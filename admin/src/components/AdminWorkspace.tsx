"use client";

import React, { useState } from "react";
import { Lock, Plus, RefreshCw, Save } from "lucide-react";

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

type AdminTab = "orders" | "catalog" | "branches";

const API_BASE = (
  process.env.NEXT_PUBLIC_MFC_API_URL || "http://localhost:4000"
).replace(/\/+$/, "");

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
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState<AdminTab>("orders");

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("sweets");
  const [newFloor, setNewFloor] = useState<"ground" | "first">("ground");
  const [newDiet, setNewDiet] = useState<"veg" | "non-veg">("veg");
  const [newRate, setNewRate] = useState("");
  const [newUnit, setNewUnit] = useState("per kg");

  const fetchAll = async (managerPin: string) => {
    setLoading(true);
    try {
      const [storeRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE}/store`, { cache: "no-store" }),
        fetch(`${API_BASE}/admin/orders`, {
          headers: { "x-manager-pin": managerPin },
        }),
      ]);

      if (ordersRes.status === 401) {
        setAuthError("Incorrect manager passcode.");
        return false;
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
      return true;
    } catch {
      setAuthError("We couldn't connect to the MFC API.");
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const ok = await fetchAll(pin);
    if (ok) setUnlocked(true);
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    setStatusMsg("");
    const res = await fetch(
      `${API_BASE}/admin/orders/${encodeURIComponent(orderId)}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-manager-pin": pin,
        },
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
      headers: {
        "Content-Type": "application/json",
        "x-manager-pin": pin,
      },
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
      headers: {
        "Content-Type": "application/json",
        "x-manager-pin": pin,
      },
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
      headers: {
        "Content-Type": "application/json",
        "x-manager-pin": pin,
      },
      body: JSON.stringify({
        id: branch.id,
        isHoursVerified: !branch.isHoursVerified,
      }),
    });
    if (!res.ok) return;
    const data = await res.json();
    setBranches((prev) =>
      prev.map((b) => (b.id === branch.id ? data.branch : b))
    );
    setStatusMsg("Changes saved.");
  };

  if (!unlocked) {
    return (
      <form
        onSubmit={handleUnlock}
        className="mx-auto mt-10 max-w-md rounded-[16px] border border-border-warm bg-white p-6 shadow-xs sm:p-8"
      >
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-[10px] bg-maroon text-white">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="font-serif text-2xl font-bold text-charcoal">
          Sign In to MFC Admin
        </h1>
        <p className="mt-1 text-xs text-grey">
          Connected API: <span className="font-medium text-charcoal">{API_BASE}</span>
        </p>

        <div className="mt-5">
          <label
            htmlFor="admin-pin"
            className="block text-sm font-medium text-charcoal"
          >
            Manager PIN <span className="text-error">*</span>
          </label>
          <input
            id="admin-pin"
            type="password"
            required
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter manager PIN"
            className="mt-1.5 h-[44px] w-full rounded-[10px] border border-border-warm bg-white px-3 text-sm focus:outline-2 focus:outline-maroon"
          />
          {authError && (
            <p className="mt-2 text-xs font-semibold text-error">{authError}</p>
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

  return (
    <div className="space-y-6">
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-4">
        <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-2">
          {(
            [
              { id: "orders", label: `Orders (${orders.length})` },
              { id: "catalog", label: `Availability & Rates (${menu.length})` },
              { id: "branches", label: `Branches (${branches.length})` },
            ] as const
          ).map((tab) => (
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
          onClick={() => fetchAll(pin)}
          disabled={loading}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-border-warm bg-surface px-3 py-1.5 text-xs font-semibold text-charcoal hover:border-maroon"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-[10px] border border-success/35 bg-surface px-4 py-2.5 text-xs font-semibold text-success"
        >
          {statusMsg}
        </div>
      )}

      {activeTab === "orders" && (
        <section className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-[14px] border border-border-warm bg-surface p-8 text-center text-sm text-grey">
              No orders placed yet.
            </div>
          ) : (
            orders.map((order) => (
              <article
                key={order.id}
                className="rounded-[14px] border border-border-warm bg-surface p-5"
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
                        className="min-h-[36px] rounded-[10px] bg-maroon px-3.5 py-1.5 text-xs font-semibold text-cream"
                      >
                        Confirm Order
                      </button>
                    )}
                    {order.status === "CONFIRMED" && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(order.id, "PREPARING")}
                        className="min-h-[36px] rounded-[10px] bg-maroon px-3.5 py-1.5 text-xs font-semibold text-cream"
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
                        className="min-h-[36px] rounded-[10px] bg-maroon px-3.5 py-1.5 text-xs font-semibold text-cream"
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
                        className="min-h-[36px] rounded-[10px] bg-maroon px-3.5 py-1.5 text-xs font-semibold text-cream"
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
            className="rounded-[14px] border border-border-warm bg-surface p-5 sm:p-6"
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
                className="h-[44px] rounded-[10px] border border-border-warm bg-cream px-3 text-sm lg:col-span-2"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="h-[44px] rounded-[10px] border border-border-warm bg-cream px-3 text-sm"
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
                className="h-[44px] rounded-[10px] border border-border-warm bg-cream px-3 text-sm"
              >
                <option value="ground">Ground Floor</option>
                <option value="first">First Floor</option>
              </select>
              <select
                value={newDiet}
                onChange={(e) => setNewDiet(e.target.value as "veg" | "non-veg")}
                className="h-[44px] rounded-[10px] border border-border-warm bg-cream px-3 text-sm"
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
                  className="h-[44px] w-24 rounded-[10px] border border-border-warm bg-cream px-2.5 text-sm"
                />
                <input
                  type="text"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  placeholder="per kg"
                  className="h-[44px] w-full rounded-[10px] border border-border-warm bg-cream px-2.5 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-maroon px-4 py-2 text-xs font-semibold text-cream"
            >
              <Plus className="h-4 w-4" />
              Save Changes
            </button>
          </form>

          <section className="rounded-[14px] border border-border-warm bg-surface p-5 sm:p-6">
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
              className="flex items-center justify-between gap-3 rounded-[12px] border border-border-warm bg-surface p-4"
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
          className="h-[36px] w-24 rounded-[8px] border border-border-warm bg-cream px-2.5 text-xs tabular-nums"
        />
        <input
          type="text"
          value={unitVal}
          onChange={(e) => setUnitVal(e.target.value)}
          className="h-[36px] w-24 rounded-[8px] border border-border-warm bg-cream px-2.5 text-xs"
        />
        <button
          type="button"
          onClick={() =>
            onSave(item.id, {
              rate: rateVal.trim() === "" ? null : Number(rateVal),
              unit: unitVal,
            })
          }
          className="inline-flex h-[36px] items-center gap-1 rounded-[8px] border border-border-warm bg-cream px-3 text-xs font-semibold hover:border-maroon"
        >
          <Save className="h-3.5 w-3.5" />
          Save Changes
        </button>
        <button
          type="button"
          onClick={() => onSave(item.id, { available: !item.available })}
          className={`h-[36px] rounded-full px-3 text-xs font-semibold ${
            item.available ? "bg-success text-white" : "bg-grey/20 text-charcoal"
          }`}
        >
          {item.available ? "Available" : "Sold Out"}
        </button>
      </div>
    </div>
  );
}

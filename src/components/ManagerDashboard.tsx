"use client";

import React, { useState } from "react";
import { Lock, Plus, RefreshCw, Save } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBadge, type BadgeStatus } from "@/components/ui/StatusBadge";
import { TextInput } from "@/components/ui/TextInput";
import type { OrderRecord } from "@/lib/api/schemas";
import { getPublicApiBase } from "@/lib/env";
import type {
  Branch,
  DietaryType,
  FloorType,
  MenuCategory,
  MenuCategoryId,
  MenuItem,
} from "@/lib/types";

const API_BASE = getPublicApiBase();
const menuEndpoint = `${API_BASE}/menu`;
const branchesEndpoint = `${API_BASE}/branches`;
const adminOrdersEndpoint = `${API_BASE}/admin/orders`;

type AdminTab = "orders" | "catalog" | "branches";

const ORDER_STATUS_BADGE: Record<string, BadgeStatus> = {
  ORDER_PLACED: "Warning",
  CONFIRMED: "Warning",
  PREPARING: "Warning",
  READY_FOR_PICKUP: "Success",
  OUT_FOR_DELIVERY: "Success",
  DELIVERED: "Success",
  CANCELLED: "Error",
};

export function ManagerDashboard({
  initialMenu,
  categories,
  initialBranches,
}: {
  initialMenu: MenuItem[];
  categories: MenuCategory[];
  initialBranches: Branch[];
}) {
  const [pin, setPin] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState<AdminTab>("orders");

  const [menu, setMenu] = useState<MenuItem[]>(initialMenu);
  const [branches, setBranches] = useState<Branch[]>(initialBranches);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");

  // New item form
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<MenuCategoryId>("sweets");
  const [newFloor, setNewFloor] = useState<FloorType>("ground");
  const [newDiet, setNewDiet] = useState<DietaryType>("veg");
  const [newRate, setNewRate] = useState("");
  const [newUnit, setNewUnit] = useState("per kg");

  const loadOrders = async (managerPin: string) => {
    setOrdersLoading(true);
    try {
      const res = await fetch(adminOrdersEndpoint, {
        headers: { "x-manager-pin": managerPin },
      });
      if (res.ok) {
        const data = (await res.json()) as { orders: OrderRecord[] };
        setOrders(data.orders ?? []);
      }
    } finally {
      setOrdersLoading(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const res = await fetch(adminOrdersEndpoint, {
      headers: { "x-manager-pin": pin },
    });
    if (res.status === 401) {
      setAuthError("Incorrect manager passcode.");
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as { orders: OrderRecord[] };
      setOrders(data.orders ?? []);
    }
    setUnlocked(true);
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    setStatusMsg("");
    const res = await fetch(
      `${adminOrdersEndpoint}/${encodeURIComponent(orderId)}/status`,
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
    const data = (await res.json()) as { order: OrderRecord };
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? data.order : o))
    );
    setConfirmCancelId(null);
    setStatusMsg(`Order ${orderId} updated to ${status.replaceAll("_", " ")}.`);
  };

  const updateItem = async (
    id: string,
    patch: { available?: boolean; rate?: number | null; unit?: string }
  ) => {
    setStatusMsg("");
    const res = await fetch(menuEndpoint, {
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
    const data = (await res.json()) as { item: MenuItem };
    setMenu((prev) => prev.map((m) => (m.id === id ? data.item : m)));
    setStatusMsg("Changes saved.");
  };

  const addNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setStatusMsg("");
    const parsedRate = newRate.trim() === "" ? null : Number(newRate);

    const res = await fetch(menuEndpoint, {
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
    const data = (await res.json()) as { item: MenuItem };
    setMenu((prev) => [...prev, data.item]);
    setNewName("");
    setNewRate("");
    setStatusMsg(`Added "${data.item.name}".`);
  };

  const toggleBranchVerified = async (branch: Branch) => {
    const res = await fetch(branchesEndpoint, {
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
    const data = (await res.json()) as { branch: Branch };
    setBranches((prev) =>
      prev.map((b) => (b.id === branch.id ? data.branch : b))
    );
    setStatusMsg("Changes saved.");
  };

  if (!unlocked) {
    return (
      <form
        onSubmit={handleUnlock}
        className="mfc-card-shadow mx-auto max-w-md rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8"
      >
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-[10px] bg-maroon text-cream">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="font-serif text-2xl font-semibold text-charcoal">
          Sign In to Manager View
        </h2>
        <p className="mt-1 text-xs text-grey">
          Enter the branch manager PIN to manage orders, availability, and confirmed in-store rates.
        </p>

        <div className="mt-5">
          <TextInput
            label="Manager PIN"
            type="password"
            required
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter manager PIN"
            errorText={authError || undefined}
          />
        </div>

        <Button type="submit" variant="Primary" size="Medium" className="mt-5 w-full">
          Sign In
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      {/* Horizontal Primary Navigation Tabs (per Admin UI Rules) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-4">
        <div role="tablist" aria-label="Manager sections" className="flex flex-wrap gap-2">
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
              className={`min-h-[44px] rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === tab.id
                  ? "bg-maroon text-cream"
                  : "border border-border-warm bg-surface text-charcoal hover:border-maroon"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "orders" && (
          <Button
            variant="Secondary"
            size="Small"
            onClick={() => loadOrders(pin)}
            disabled={ordersLoading}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {ordersLoading ? "Loading…" : "Refresh Orders"}
          </Button>
        )}
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-[10px] border border-success/35 bg-surface px-4 py-2.5 text-xs font-semibold text-success"
        >
          {statusMsg}
        </div>
      )}

      {/* Orders Tab */}
      {activeTab === "orders" && (
        <section className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-[14px] border border-border-warm bg-surface p-8 text-center text-sm text-grey">
              No orders placed yet. Orders submitted through /checkout will appear here for confirmation and preparation tracking.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <article
                  key={order.id}
                  className="mfc-card-shadow rounded-[14px] border border-border-warm bg-surface p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-warm pb-3">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-semibold text-charcoal tabular-nums">
                          {order.id}
                        </span>
                        <StatusBadge
                          status={ORDER_STATUS_BADGE[order.status] ?? "Neutral"}
                          label={order.status.replaceAll("_", " ")}
                        />
                      </div>
                      <p className="mt-1 text-xs text-grey">
                        {order.customerName} · {order.customerPhone} ·{" "}
                        <strong className="capitalize text-charcoal">
                          {order.fulfillment}
                        </strong>{" "}
                        ({order.branchName})
                      </p>
                      {order.deliveryAddress && (
                        <p className="mt-1 text-xs text-grey">
                          Address: {order.deliveryAddress}
                        </p>
                      )}
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-semibold text-charcoal tabular-nums">
                        {order.knownSubtotal > 0
                          ? `₹${order.knownSubtotal}${order.hasUnlistedRates ? " + in-store" : ""}`
                          : "In-store rates"}
                      </p>
                      <p className="text-[11px] text-grey">
                        {new Date(order.createdAt).toLocaleString("en-IN")}
                      </p>
                    </div>
                  </div>

                  <ul className="mt-3 space-y-1 text-xs text-charcoal">
                    {order.lines.map((l) => (
                      <li key={l.productId}>
                        {l.quantity} × {l.name} ({l.rateLabel})
                      </li>
                    ))}
                  </ul>

                  {/* Operational Actions */}
                  {order.status !== "DELIVERED" && order.status !== "CANCELLED" && (
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border-warm pt-3">
                      {order.status === "ORDER_PLACED" && (
                        <Button
                          size="Small"
                          variant="Primary"
                          onClick={() => updateOrderStatus(order.id, "CONFIRMED")}
                        >
                          Confirm Order
                        </Button>
                      )}
                      {order.status === "CONFIRMED" && (
                        <Button
                          size="Small"
                          variant="Primary"
                          onClick={() => updateOrderStatus(order.id, "PREPARING")}
                        >
                          Mark Preparing
                        </Button>
                      )}
                      {order.status === "PREPARING" && (
                        <Button
                          size="Small"
                          variant="Primary"
                          onClick={() =>
                            updateOrderStatus(
                              order.id,
                              order.fulfillment === "delivery"
                                ? "OUT_FOR_DELIVERY"
                                : "READY_FOR_PICKUP"
                            )
                          }
                        >
                          {order.fulfillment === "delivery"
                            ? "Out for Delivery"
                            : "Mark as Ready"}
                        </Button>
                      )}
                      {(order.status === "READY_FOR_PICKUP" ||
                        order.status === "OUT_FOR_DELIVERY") && (
                        <Button
                          size="Small"
                          variant="Primary"
                          onClick={() => updateOrderStatus(order.id, "DELIVERED")}
                        >
                          Mark Delivered
                        </Button>
                      )}

                      {confirmCancelId === order.id ? (
                        <div className="ml-auto flex items-center gap-2">
                          <span className="text-xs font-medium text-error">
                            Cancel this order?
                          </span>
                          <Button
                            size="Small"
                            variant="Tertiary"
                            onClick={() => setConfirmCancelId(null)}
                          >
                            Keep Order
                          </Button>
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
              ))}
            </div>
          )}
        </section>
      )}

      {/* Catalog & Availability Tab */}
      {activeTab === "catalog" && (
        <div className="space-y-6">
          <form
            onSubmit={addNewItem}
            className="rounded-[14px] border border-border-warm bg-surface p-5 sm:p-6"
          >
            <h2 className="font-serif text-2xl font-semibold text-charcoal">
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
                onChange={(e) => setNewCategory(e.target.value as MenuCategoryId)}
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
                onChange={(e) => setNewFloor(e.target.value as FloorType)}
                className="h-[44px] rounded-[10px] border border-border-warm bg-cream px-3 text-sm"
              >
                <option value="ground">Ground Floor</option>
                <option value="first">First Floor</option>
              </select>
              <select
                value={newDiet}
                onChange={(e) => setNewDiet(e.target.value as DietaryType)}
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
            <Button type="submit" size="Small" variant="Primary" className="mt-4">
              <Plus className="h-4 w-4" />
              Save Changes
            </Button>
          </form>

          <section className="rounded-[14px] border border-border-warm bg-surface p-5 sm:p-6">
            <h2 className="mb-4 font-serif text-2xl font-semibold text-charcoal">
              Availability &amp; Rates
            </h2>
            <div className="divide-y divide-border-warm">
              {menu.map((item) => (
                <ManagerItemRow key={item.id} item={item} onSave={updateItem} />
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Branches Tab */}
      {activeTab === "branches" && (
        <section className="rounded-[14px] border border-border-warm bg-surface p-5 sm:p-6">
          <h2 className="font-serif text-2xl font-semibold text-charcoal">
            Branch Hours Verification
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {branches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-[12px] border border-border-warm bg-cream p-4"
              >
                <div>
                  <p className="text-sm font-semibold text-charcoal">
                    {b.shortName}
                  </p>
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
          </div>
        </section>
      )}
    </div>
  );
}

function ManagerItemRow({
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
        <p className="text-sm font-semibold text-charcoal">{item.name}</p>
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
          aria-label={`Rate for ${item.name}`}
          className="h-[36px] w-24 rounded-[8px] border border-border-warm bg-cream px-2.5 text-xs tabular-nums"
        />
        <input
          type="text"
          value={unitVal}
          onChange={(e) => setUnitVal(e.target.value)}
          aria-label={`Unit for ${item.name}`}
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
          className="inline-flex h-[36px] items-center gap-1 rounded-[8px] border border-border-warm bg-cream px-3 text-xs font-semibold text-charcoal hover:border-maroon hover:text-maroon"
        >
          <Save className="h-3.5 w-3.5" />
          Save Changes
        </button>
        <button
          type="button"
          onClick={() => onSave(item.id, { available: !item.available })}
          className={`h-[36px] rounded-full px-3 text-xs font-semibold ${
            item.available
              ? "bg-success text-white"
              : "bg-grey/20 text-charcoal"
          }`}
        >
          {item.available ? "Available" : "Sold Out"}
        </button>
      </div>
    </div>
  );
}

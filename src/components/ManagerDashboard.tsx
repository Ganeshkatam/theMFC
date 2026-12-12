"use client";

import React, { useState } from "react";
import { Lock, Plus, Save } from "lucide-react";
import type {
  Branch,
  DietaryType,
  FloorType,
  MenuCategory,
  MenuCategoryId,
  MenuItem,
} from "@/lib/types";

const API_BASE = (
  process.env.NEXT_PUBLIC_MFC_API_URL || "http://localhost:4000"
).replace(/\/+$/, "");
const menuEndpoint = `${API_BASE}/menu`;
const branchesEndpoint = `${API_BASE}/branches`;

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
  const [menu, setMenu] = useState<MenuItem[]>(initialMenu);
  const [branches, setBranches] = useState<Branch[]>(initialBranches);
  const [statusMsg, setStatusMsg] = useState("");

  // New item form
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<MenuCategoryId>("sweets");
  const [newFloor, setNewFloor] = useState<FloorType>("ground");
  const [newDiet, setNewDiet] = useState<DietaryType>("veg");
  const [newRate, setNewRate] = useState("");
  const [newUnit, setNewUnit] = useState("per kg");

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    // Verify against PATCH with a no-op or check first item? Better: test with a harmless check or first item
    const res = await fetch(menuEndpoint, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-manager-pin": pin,
      },
      body: JSON.stringify({ id: menu[0]?.id ?? "none" }),
    });
    if (res.status === 401) {
      setAuthError("Incorrect manager passcode.");
      return;
    }
    setUnlocked(true);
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
      setStatusMsg("Failed to save change.");
      return;
    }
    const data = (await res.json()) as { item: MenuItem };
    setMenu((prev) => prev.map((m) => (m.id === id ? data.item : m)));
    setStatusMsg(`Updated "${data.item.name}".`);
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
      setStatusMsg("Could not add item.");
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
    setStatusMsg(`Updated hours verification for ${branch.shortName}.`);
  };

  if (!unlocked) {
    return (
      <form
        onSubmit={handleUnlock}
        className="mx-auto max-w-md rounded-2xl border border-espresso/15 bg-parchment/70 p-6 sm:p-8"
      >
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-maroon text-ivory">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="font-serif text-2xl font-semibold text-espresso">
          Manager Passcode
        </h2>
        <p className="mt-1 text-xs text-cocoa">
          Enter the branch manager PIN to update item availability and verified in-store rates. (Default demo PIN: 1996, override via MFC_MANAGER_PIN env var.)
        </p>

        <input
          type="password"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="Enter PIN"
          aria-label="Manager PIN"
          className="mt-4 w-full rounded-lg border border-espresso/20 bg-ivory px-3.5 py-2.5 text-sm text-espresso focus:border-maroon focus:outline-none"
        />
        {authError && (
          <p className="mt-2 text-xs font-semibold text-maroon">{authError}</p>
        )}
        <button
          type="submit"
          className="mt-4 w-full rounded-full bg-maroon px-5 py-2.5 text-sm font-semibold text-ivory hover:bg-maroon-deep"
        >
          Unlock Manager View
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-10">
      {statusMsg && (
        <div
          role="status"
          className="rounded-xl border border-leaf/40 bg-parchment px-4 py-2.5 text-xs font-semibold text-leaf"
        >
          {statusMsg}
        </div>
      )}

      {/* Add Menu Item */}
      <form
        onSubmit={addNewItem}
        className="rounded-2xl border border-espresso/15 bg-parchment/60 p-5 sm:p-6"
      >
        <h2 className="font-serif text-2xl font-semibold text-espresso">
          Add Confirmed Menu Item
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Item name"
            className="rounded-lg border border-espresso/20 bg-ivory px-3 py-2 text-sm lg:col-span-2"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as MenuCategoryId)}
            className="rounded-lg border border-espresso/20 bg-ivory px-3 py-2 text-sm"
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
            className="rounded-lg border border-espresso/20 bg-ivory px-3 py-2 text-sm"
          >
            <option value="ground">Ground Floor</option>
            <option value="first">First Floor</option>
          </select>
          <select
            value={newDiet}
            onChange={(e) => setNewDiet(e.target.value as DietaryType)}
            className="rounded-lg border border-espresso/20 bg-ivory px-3 py-2 text-sm"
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
              className="w-24 rounded-lg border border-espresso/20 bg-ivory px-2.5 py-2 text-sm"
            />
            <input
              type="text"
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              placeholder="per kg"
              className="w-full rounded-lg border border-espresso/20 bg-ivory px-2.5 py-2 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-maroon px-5 py-2 text-xs font-semibold text-ivory hover:bg-maroon-deep"
        >
          <Plus className="h-4 w-4" />
          Add Item to Store
        </button>
      </form>

      {/* Branch Verification Quick Toggle */}
      <section className="rounded-2xl border border-espresso/15 bg-parchment/45 p-5 sm:p-6">
        <h2 className="font-serif text-2xl font-semibold text-espresso">
          Branch Hours Verification
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {branches.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between rounded-xl border border-espresso/15 bg-ivory p-4"
            >
              <div>
                <p className="text-sm font-semibold text-espresso">{b.shortName}</p>
                <p className="text-xs text-cocoa">{b.hoursSummary}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleBranchVerified(b)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  b.isHoursVerified
                    ? "bg-leaf text-ivory"
                    : "border border-maroon text-maroon"
                }`}
              >
                {b.isHoursVerified ? "Verified" : "Unverified"}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Menu Rate & Availability Table */}
      <section className="rounded-2xl border border-espresso/15 bg-parchment/45 p-5 sm:p-6">
        <h2 className="mb-4 font-serif text-2xl font-semibold text-espresso">
          Menu Rates &amp; Availability ({menu.length} items)
        </h2>
        <div className="divide-y divide-espresso/10">
          {menu.map((item) => (
            <ManagerItemRow key={item.id} item={item} onSave={updateItem} />
          ))}
        </div>
      </section>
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
        <p className="text-sm font-semibold text-espresso">{item.name}</p>
        <p className="text-xs text-cocoa">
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
          className="w-24 rounded-lg border border-espresso/20 bg-ivory px-2.5 py-1.5 text-xs tabular-nums"
        />
        <input
          type="text"
          value={unitVal}
          onChange={(e) => setUnitVal(e.target.value)}
          aria-label={`Unit for ${item.name}`}
          className="w-24 rounded-lg border border-espresso/20 bg-ivory px-2.5 py-1.5 text-xs"
        />
        <button
          type="button"
          onClick={() =>
            onSave(item.id, {
              rate: rateVal.trim() === "" ? null : Number(rateVal),
              unit: unitVal,
            })
          }
          className="inline-flex items-center gap-1 rounded-full border border-espresso/20 bg-ivory px-3 py-1.5 text-xs font-semibold text-espresso hover:border-maroon hover:text-maroon"
        >
          <Save className="h-3.5 w-3.5" />
          Save
        </button>
        <button
          type="button"
          onClick={() => onSave(item.id, { available: !item.available })}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
            item.available
              ? "bg-leaf text-ivory"
              : "bg-espresso/15 text-cocoa"
          }`}
        >
          {item.available ? "Available" : "Sold Out"}
        </button>
      </div>
    </div>
  );
}

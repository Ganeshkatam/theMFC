"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiFetch, type Branch } from "@/lib/api";
import { getBranchLabel } from "@/lib/branchScope";
import type { DiningTable } from "./tableTypes";

interface TableFormModalProps {
  open: boolean;
  onClose: () => void;
  editingTable: DiningTable | null;
  branches: Branch[];
  targetBranchIds: string[];
  singleBranchId: string;
  onSaved: (table: DiningTable, isEdit: boolean) => void;
  onNotify: (msg: string) => void;
}

export function TableFormModal({
  open,
  onClose,
  editingTable,
  branches,
  targetBranchIds,
  singleBranchId,
  onSaved,
  onNotify,
}: TableFormModalProps) {
  const [branchId, setBranchId] = useState("");
  const [tableCode, setTableCode] = useState("");
  const [label, setLabel] = useState("");
  const [capacity, setCapacity] = useState("4");
  const [section, setSection] = useState("Main Floor");
  const [floorOrder, setFloorOrder] = useState("0");
  const [available, setAvailable] = useState(true);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (editingTable) {
      setBranchId(editingTable.branchId);
      setTableCode(editingTable.tableCode);
      setLabel(editingTable.label);
      setCapacity(String(editingTable.capacity));
      setSection(editingTable.section || "Main Floor");
      setFloorOrder(String(editingTable.floorOrder ?? 0));
      setAvailable(editingTable.available);
      setActive(editingTable.active);
    } else {
      setBranchId(singleBranchId || "");
      setTableCode("");
      setLabel("");
      setCapacity("4");
      setSection("Main Floor");
      setFloorOrder("0");
      setAvailable(true);
      setActive(true);
    }
  }, [open, editingTable, singleBranchId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const targetBranch = editingTable ? editingTable.branchId : singleBranchId || branchId;
    if (!targetBranch) {
      setError("Please select a branch.");
      return;
    }
    const parsedCap = Number(capacity);
    if (!Number.isInteger(parsedCap) || parsedCap < 1 || parsedCap > 50) {
      setError("Capacity must be a whole number between 1 and 50.");
      return;
    }
    const parsedOrder = Number(floorOrder);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 9999) {
      setError("Floor order must be a whole number between 0 and 9999.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        tableCode: tableCode.trim(),
        label: label.trim() || tableCode.trim(),
        capacity: parsedCap,
        section: section.trim() || "Main Floor",
        floorOrder: parsedOrder,
        available,
        active,
      };
      if (editingTable) {
        const res = await apiFetch<{ table: DiningTable }>(
          `/admin/v1/branches/${encodeURIComponent(targetBranch)}/tables/${encodeURIComponent(editingTable.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        onNotify(`Updated table ${res.table.tableCode}.`);
        onSaved({ ...res.table, branchId: res.table.branchId || targetBranch }, true);
      } else {
        const res = await apiFetch<{ table: DiningTable }>(
          `/admin/v1/branches/${encodeURIComponent(targetBranch)}/tables`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        onNotify(`Added table ${res.table.tableCode}.`);
        onSaved({ ...res.table, branchId: res.table.branchId || targetBranch }, false);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save dining table.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-form-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="fixed inset-0 bg-black/45 backdrop-blur-xs" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 id="table-form-title" className="text-lg font-bold text-ink">
              {editingTable ? `Edit Table ${editingTable.tableCode}` : "Add Dining Table"}
            </h2>
            <p className="text-xs text-muted">
              {editingTable
                ? `Branch: ${getBranchLabel(branches, editingTable.branchId)}`
                : singleBranchId
                ? `Branch: ${getBranchLabel(branches, singleBranchId)}`
                : "Configure table code, capacity, and floor placement."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#F3C8CD] bg-[#FCECED] px-3 py-2 text-xs font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="mt-4 space-y-3 text-xs">
          {!editingTable && !singleBranchId && (
            <label className="block">
              <span className="font-semibold text-ink">Branch *</span>
              <select
                required
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="">Select branch…</option>
                {targetBranchIds.map((bId) => (
                  <option key={bId} value={bId}>
                    {getBranchLabel(branches, bId)}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-ink">Table Code *</span>
              <input
                required
                maxLength={32}
                placeholder="e.g. T1"
                value={tableCode}
                onChange={(e) => setTableCode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-ink">Seats (Capacity) *</span>
              <input
                required
                type="number"
                min={1}
                max={50}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm tabular-nums text-ink outline-none focus:border-brand"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-semibold text-ink">Label</span>
            <input
              maxLength={80}
              placeholder="e.g. Window Booth 1"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-ink">Floor Section</span>
              <input
                maxLength={60}
                placeholder="Main Floor"
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-ink">Display Order</span>
              <input
                type="number"
                min={0}
                max={9999}
                value={floorOrder}
                onChange={(e) => setFloorOrder(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-page px-3.5 py-2.5 text-sm tabular-nums text-ink outline-none focus:border-brand"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-page px-3 py-2 font-medium text-ink">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              In Service
            </label>

            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-page px-3 py-2 font-medium text-ink">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              Active
            </label>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-border pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-white px-5 py-2 text-xs font-semibold text-ink hover:bg-subtle"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {saving ? "Saving…" : editingTable ? "Save Changes" : "Add Table"}
          </button>
        </div>
      </form>
    </div>
  );
}

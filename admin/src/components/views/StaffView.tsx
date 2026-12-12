"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, ShieldAlert, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch, formatDisplayName, StaffMember } from "@/lib/api";

export function StaffView() {
  const { user, branches, setStatusMsg } = useAdmin();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"manager" | "owner">("manager");
  const [branchId, setBranchId] = useState("thagarapuvalasa");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fieldsUnlocked, setFieldsUnlocked] = useState(false);

  const loadStaff = useCallback(async () => {
    if (user.role !== "owner") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{ staff: StaffMember[] }>("/admin/staff");
      setStaff(data.staff || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load staff.");
    } finally {
      setLoading(false);
    }
  }, [user.role]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  if (user.role !== "owner") {
    return (
      <SurfaceCard>
        <div className="flex flex-col items-center py-10 text-center">
          <ShieldAlert className="h-7 w-7 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Owner Permission Required</h1>
          <p className="mt-1 text-xs text-muted">
            Only owner accounts can create or manage staff access.
          </p>
        </div>
      </SurfaceCard>
    );
  }

  const createStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data = await apiFetch<{ staff: StaffMember }>("/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          branchId: role === "manager" ? branchId : null,
        }),
      });
      setStaff((prev) => [...prev, data.staff]);
      setName("");
      setEmail("");
      setPassword("");
      setDrawerOpen(false);
      setFieldsUnlocked(false);
      setStatusMsg(`Created account for ${data.staff.email}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not create staff.");
    }
  };

  const toggleActive = async (member: StaffMember) => {
    try {
      const data = await apiFetch<{ staff: StaffMember }>(
        `/admin/staff/${encodeURIComponent(member.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: !member.active }),
        }
      );
      setStaff((prev) => prev.map((s) => (s.id === member.id ? data.staff : s)));
      setStatusMsg(
        `${data.staff.email} ${data.staff.active ? "activated" : "deactivated"}.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update staff.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">Staff & Access</h1>
          <p className="text-sm text-muted">
            Manage branch manager and owner accounts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFieldsUnlocked(false);
            setDrawerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Staff
        </button>
      </div>

      <SurfaceCard>
        <WidgetHeader title="Staff Directory" subtitle={`${staff.length} account(s)`} />
        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadStaff()} />
        ) : staff.length === 0 ? (
          <DashboardEmptyState
            title="No staff accounts"
            description="Create a branch manager account above."
          />
        ) : (
          <div className="divide-y divide-border">
            {staff.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {formatDisplayName(m.name)}{" "}
                    <span className="ml-1 rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold uppercase text-brand">
                      {m.role}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {m.email} · {m.branchId || "All branches"}
                  </p>
                </div>

                {m.id !== user.id && (
                  <button
                    type="button"
                    onClick={() => void toggleActive(m)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      m.active
                        ? "bg-[#EAF6EE] text-success"
                        : "bg-[#FCECED] text-error"
                    }`}
                  >
                    {m.active ? "Active (Deactivate)" : "Inactive (Activate)"}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Side Drawer: Create Staff Account */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[1px]"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Create Staff Account"
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col justify-between border-l border-border bg-card p-6 shadow-2xl"
          >
            <div>
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-lg font-bold text-ink">Create Staff Account</h2>
                  <p className="text-xs text-muted">
                    Assign role and branch access for a team member.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                id="create-staff-form"
                onSubmit={createStaff}
                autoComplete="off"
                className="mt-5 space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Full Name
                  </label>
                  <input
                    type="text"
                    name="mfc_staff_name"
                    autoComplete="off"
                    required
                    placeholder="Enter full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Email Address
                  </label>
                  <input
                    type="email"
                    name="mfc_staff_email"
                    autoComplete="off"
                    readOnly={!fieldsUnlocked}
                    onFocus={() => setFieldsUnlocked(true)}
                    onPointerDown={() => setFieldsUnlocked(true)}
                    required
                    placeholder="staff@mfc.in"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Temporary Password
                  </label>
                  <input
                    type="password"
                    name="mfc_staff_secret"
                    autoComplete="new-password"
                    readOnly={!fieldsUnlocked}
                    onFocus={() => setFieldsUnlocked(true)}
                    onPointerDown={() => setFieldsUnlocked(true)}
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as "manager" | "owner")}
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                  >
                    <option value="manager">Branch Manager</option>
                    <option value="owner">Owner</option>
                  </select>
                </div>

                {role === "manager" && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Assigned Branch
                    </label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </form>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="create-staff-form"
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

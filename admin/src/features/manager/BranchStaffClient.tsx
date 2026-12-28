"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, UserPlus } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
} from "@/components/ui/SurfaceCard";
import { apiFetch } from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";

interface BranchMembershipRow {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  role: string;
  status: string;
  createdAt?: string;
}

export function BranchStaffClient() {
  const { user, branches, selectedBranchId, setStatusMsg } = useAdmin();
  const access = useMemo(() => resolveAdminAccess(user), [user]);
  const branchId = useMemo(() => {
    if (
      selectedBranchId &&
      (access.allowedBranchIds === null || access.allowedBranchIds.includes(selectedBranchId))
    ) {
      return selectedBranchId;
    }
    return access.defaultBranchId || branches[0]?.id || "";
  }, [selectedBranchId, access.allowedBranchIds, access.defaultBranchId, branches]);

  const [memberships, setMemberships] = useState<BranchMembershipRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"order_handover_staff" | "kitchen_staff">(
    "order_handover_staff"
  );
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!branchId) {
      setMemberships([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ memberships: BranchMembershipRow[] }>(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/staff-memberships`
      );
      setMemberships(res.memberships || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load branch staff.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) return;
    setSubmitting(true);
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(branchId)}/staff-invitations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            role,
          }),
        }
      );
      setStatusMsg(`Invitation sent to ${email.trim()} as ${role.replaceAll("_", " ")}.`);
      setName("");
      setEmail("");
      setShowInvite(false);
      void load();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not invite staff member.");
    } finally {
      setSubmitting(false);
    }
  };

  const branchName = branches.find((b) => b.id === branchId)?.shortName || branchId;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
            Branch Team
          </p>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Staff · {branchName}
          </h1>
          <p className="text-xs text-muted">
            Invite and review operational Order &amp; Kitchen staff for your branch.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {access.canManageBranchStaff && (
            <button
              type="button"
              onClick={() => setShowInvite((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Invite Staff
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {showInvite && (
        <form
          onSubmit={(e) => void handleInvite(e)}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-white p-4 sm:grid-cols-4 sm:items-end"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Staff name"
              className="h-9 w-full rounded-xl border border-border px-3 text-xs outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@mfc.grkone.in"
              className="h-9 w-full rounded-xl border border-border px-3 text-xs outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink">Role</label>
            <CustomSelect
              ariaLabel="Branch staff role"
              value={role}
              onChange={(v) =>
                setRole(v as "order_handover_staff" | "kitchen_staff")
              }
              options={[
                { value: "order_handover_staff", label: "Order & Handover Staff" },
                { value: "kitchen_staff", label: "Kitchen Staff" },
              ]}
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="h-9 rounded-xl bg-brand px-4 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
          >
            {submitting ? "Sending…" : "Send Invite"}
          </button>
        </form>
      )}

      <div className="rounded-2xl border border-border bg-white">
        {loading ? (
          <div className="p-5">
            <DashboardSkeleton lines={4} />
          </div>
        ) : error ? (
          <div className="p-5">
            <DashboardErrorState message={error} onRetry={() => void load()} />
          </div>
        ) : memberships.length === 0 ? (
          <div className="p-5">
            <DashboardEmptyState
              title="No staff assigned to this branch yet"
              description="Invite Order & Handover or Kitchen staff to get started."
            />
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <ul className="divide-y divide-border md:hidden">
              {memberships.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-3 p-4 text-xs">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{m.userName || m.userId}</p>
                    {m.userEmail && (
                      <p className="truncate text-[11px] text-muted">{m.userEmail}</p>
                    )}
                    <p className="mt-1 capitalize text-ink/80">
                      {m.role.replaceAll("_", " ")}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                      m.status === "active"
                        ? "bg-[#EAF6EE] text-[#14663b]"
                        : m.status === "invited"
                        ? "bg-[#FDF3E7] text-[#9E5705]"
                        : "bg-subtle text-muted"
                    }`}
                  >
                    {m.status}
                  </span>
                </li>
              ))}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="border-b border-border bg-page text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                  <tr>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {memberships.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{m.userName || m.userId}</p>
                        {m.userEmail && (
                          <p className="text-[11px] text-muted">{m.userEmail}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 capitalize text-ink">
                        {m.role.replaceAll("_", " ")}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                            m.status === "active"
                              ? "bg-[#EAF6EE] text-[#14663b]"
                              : m.status === "invited"
                              ? "bg-[#FDF3E7] text-[#9E5705]"
                              : "bg-subtle text-muted"
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

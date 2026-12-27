"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { apiFetch, formatDisplayName, StaffMember } from "@/lib/api";

const PAGE_SIZE = 10;

interface BranchMembership {
  id: string;
  userId: string;
  branchId: string;
  role: "branch_manager" | "order_handover_staff" | "kitchen_staff";
  status: "invited" | "active" | "suspended" | "revoked";
  userName?: string;
  userEmail?: string;
}

export function StaffView() {
  const { user, branches, selectedBranchId, searchQuery, setStatusMsg } = useAdmin();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [memberships, setMemberships] = useState<BranchMembership[]>([]);
  const [memLoading, setMemLoading] = useState(false);
  const [memError, setMemError] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"branch_manager" | "order_handover_staff" | "kitchen_staff">("order_handover_staff");
  const [inviteTokenPreview, setInviteTokenPreview] = useState("");
  const activeBranchId = selectedBranchId || branches[0]?.id || "";

  const [localSearch, setLocalSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "owner" | "manager">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("active");
  const [page, setPage] = useState(1);

  const isOwner = user.role === "owner";
  const hasLoadedStaffRef = React.useRef(false);
  const hasLoadedMemRef = React.useRef(false);

  useEffect(() => {
    hasLoadedMemRef.current = false;
  }, [activeBranchId]);

  const loadStaff = useCallback(async () => {
    if (!hasLoadedStaffRef.current) {
      setLoading(true);
      setError("");
    }
    try {
      const data = await apiFetch<{ staff: StaffMember[] }>("/admin/staff");
      setStaff(data.staff || []);
      setError("");
      hasLoadedStaffRef.current = true;
    } catch (err) {
      if (!hasLoadedStaffRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load staff.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const loadMemberships = useCallback(async () => {
    if (!isOwner || !activeBranchId) {
      setMemberships([]);
      return;
    }
    if (!hasLoadedMemRef.current) {
      setMemLoading(true);
      setMemError("");
    }
    try {
      const res = await apiFetch<{ memberships: BranchMembership[] }>(
        `/admin/v1/branches/${encodeURIComponent(activeBranchId)}/staff-memberships`
      );
      setMemberships(res.memberships || []);
      setMemError("");
      hasLoadedMemRef.current = true;
    } catch (err) {
      if (!hasLoadedMemRef.current) {
        setMemberships([]);
        setMemError(err instanceof Error ? err.message : "Could not load branch memberships.");
      }
    } finally {
      setMemLoading(false);
    }
  }, [isOwner, activeBranchId]);

  useEffect(() => {
    void loadMemberships();
  }, [loadMemberships]);

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !activeBranchId) return;
    setInviteTokenPreview("");
    try {
      const res = await apiFetch<{ invitationId: string; invitationToken?: string }>(
        `/admin/v1/branches/${encodeURIComponent(activeBranchId)}/staff-invitations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: inviteName.trim(),
            email: inviteEmail.trim(),
            role: inviteRole,
          }),
        }
      );
      setInviteName("");
      setInviteEmail("");
      if (res.invitationToken) {
        setInviteTokenPreview(res.invitationToken);
      }
      setStatusMsg("Staff invitation created.");
      await loadMemberships();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not send invitation.");
    }
  };

  const handleMembershipStatus = async (
    m: BranchMembership,
    status: "active" | "suspended" | "revoked"
  ) => {
    if (!isOwner || !activeBranchId) return;
    try {
      await apiFetch(
        `/admin/v1/branches/${encodeURIComponent(activeBranchId)}/staff-memberships/${encodeURIComponent(m.userId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      setMemberships((prev) =>
        prev.map((row) =>
          row.userId === m.userId ? { ...row, status } : row
        )
      );
      setStatusMsg(`Updated ${m.userEmail || m.userId} to ${status}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update membership.");
    }
  };

  const filtered = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return staff.filter((m) => {
      if (roleFilter !== "all" && m.role !== roleFilter) return false;
      if (statusFilter === "active" && !m.active) return false;
      if (statusFilter === "inactive" && m.active) return false;
      if (selectedBranchId && m.role === "manager" && m.branchId !== selectedBranchId) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.branchId || "").toLowerCase().includes(q)
      );
    });
  }, [staff, localSearch, searchQuery, roleFilter, statusFilter, selectedBranchId]);

  useEffect(() => {
    setPage(1);
  }, [localSearch, searchQuery, roleFilter, statusFilter, selectedBranchId]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagedStaff = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const toggleActive = async (member: StaffMember) => {
    if (!isOwner) return;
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
            {isOwner
              ? "Manage branch manager and owner accounts."
              : "View staff directory and branch assignments (read-only)."}
          </p>
        </div>

        {isOwner && (
          <Link
            href="/staff/new"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Staff
          </Link>
        )}
      </div>

      <SurfaceCard>
        <WidgetHeader
          title="Staff Directory"
          subtitle={`${filtered.length} matching account(s)`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-full border border-border bg-subtle px-3 py-1.5">
                <Search className="mr-1.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Filter by name or email…"
                  aria-label="Filter staff"
                  className="w-40 bg-transparent text-xs text-ink outline-none"
                />
              </div>
              <CustomSelect
                ariaLabel="Filter by role"
                value={roleFilter}
                onChange={(val) => setRoleFilter(val as "all" | "owner" | "manager")}
                options={[
                  { value: "all", label: "All roles" },
                  { value: "owner", label: "Owner" },
                  { value: "manager", label: "Manager" },
                ]}
              />
              <CustomSelect
                ariaLabel="Filter by status"
                value={statusFilter}
                onChange={(val) => setStatusFilter(val as "all" | "active" | "inactive")}
                options={[
                  { value: "active", label: "Active only" },
                  { value: "inactive", label: "Inactive only" },
                  { value: "all", label: "All statuses" },
                ]}
              />
            </div>
          }
        />

        {loading ? (
          <DashboardSkeleton lines={4} />
        ) : error ? (
          <DashboardErrorState message={error} onRetry={() => void loadStaff()} />
        ) : pagedStaff.length === 0 ? (
          <DashboardEmptyState
            title={
              staff.length === 0
                ? "No staff accounts yet"
                : "No matching staff accounts"
            }
            description={
              staff.length === 0
                ? "Create a branch manager account to get started."
                : "Try another search term, role, or status filter."
            }
            action={
              isOwner ? (
                <Link
                  href="/staff/new"
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Staff
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="divide-y divide-border">
              {pagedStaff.map((m) => {
                const branchLabel = m.branchId
                  ? branches.find((b) => b.id === m.branchId)?.shortName || m.branchId
                  : "All branches";
                return (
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
                        {m.email} · {branchLabel}
                      </p>
                    </div>

                    {isOwner && m.id !== user.id ? (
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
                    ) : (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          m.active
                            ? "bg-[#EAF6EE] text-success"
                            : "bg-[#FCECED] text-error"
                        }`}
                      >
                        {m.active ? "Active" : "Inactive"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-full border border-border bg-card px-3 py-1 font-semibold text-ink disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-full border border-border bg-card px-3 py-1 font-semibold text-ink disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </SurfaceCard>

      {isOwner && activeBranchId && (
        <SurfaceCard>
          <WidgetHeader
            title={`Branch Operational Roles (${memberships.length})`}
            subtitle={`Invite & manage branch_manager, order_handover_staff, and kitchen_staff for ${
              branches.find((b) => b.id === activeBranchId)?.shortName || activeBranchId
            }`}
          />
          <form onSubmit={handleInviteMember} className="mb-5 grid gap-3 sm:grid-cols-4">
            <input
              required
              placeholder="Staff name"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
            />
            <input
              required
              type="email"
              placeholder="staff@mfc.grkone.in"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
            />
            <select
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(
                  e.target.value as "branch_manager" | "order_handover_staff" | "kitchen_staff"
                )
              }
              className="rounded-lg border border-border bg-page px-3 py-2 text-xs"
            >
              <option value="branch_manager">Branch Manager</option>
              <option value="order_handover_staff">Order &amp; Handover Staff</option>
              <option value="kitchen_staff">Kitchen Staff</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              Invite to Branch
            </button>
          </form>

          {inviteTokenPreview && (
            <div className="mb-4 rounded-lg border border-border bg-subtle p-3 text-xs text-ink">
              <p className="font-semibold">Local Invite Token (dev mode only):</p>
              <p className="mt-1 break-all font-mono text-[11px]">
                /accept-invite?token={inviteTokenPreview}
              </p>
            </div>
          )}

          {memLoading ? (
            <DashboardSkeleton lines={3} />
          ) : memError ? (
            <DashboardErrorState message={memError} onRetry={() => void loadMemberships()} />
          ) : memberships.length === 0 ? (
            <DashboardEmptyState
              title="No branch role memberships yet"
              description="Invite operational staff above to assign scoped Kitchen, Handover, or Manager access."
            />
          ) : (
            <div className="divide-y divide-border">
              {memberships.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 text-xs"
                >
                  <div>
                    <p className="font-semibold text-ink">
                      {m.userName ? formatDisplayName(m.userName) : m.userId}{" "}
                      <span className="ml-1 rounded-full bg-subtle px-2 py-0.5 text-[10px] font-semibold uppercase text-brand">
                        {m.role}
                      </span>
                      <span className="ml-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium uppercase text-muted">
                        {m.status}
                      </span>
                    </p>
                    <p className="text-muted">{m.userEmail || m.userId}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {m.status !== "active" && m.status !== "revoked" && (
                      <button
                        type="button"
                        onClick={() => void handleMembershipStatus(m, "active")}
                        className="rounded-full bg-[#EAF6EE] px-3 py-1 font-semibold text-success"
                      >
                        Activate
                      </button>
                    )}
                    {m.status === "active" && (
                      <button
                        type="button"
                        onClick={() => void handleMembershipStatus(m, "suspended")}
                        className="rounded-full bg-[#FDF3E7] px-3 py-1 font-semibold text-[#B36A16]"
                      >
                        Suspend
                      </button>
                    )}
                    {m.status !== "revoked" && (
                      <button
                        type="button"
                        onClick={() => void handleMembershipStatus(m, "revoked")}
                        className="rounded-full bg-[#FCECED] px-3 py-1 font-semibold text-error"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}
    </div>
  );
}

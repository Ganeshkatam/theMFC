"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  History,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Users,
  XCircle,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
} from "@/components/ui/SurfaceCard";
import { apiFetch, type OperationalRole } from "@/lib/api";
import { AddOrInviteStaffModal } from "@/features/staff/AddOrInviteStaffModal";
import { ConfirmActionModal } from "@/features/staff/ConfirmActionModal";
import { EditStaffModal } from "@/features/staff/EditStaffModal";
import {
  OPERATIONAL_ROLE_META,
  STATUS_BADGE_CLASS,
  formatAuditAction,
  formatDateTimeShort,
  formatStaffDisplayName,
  getStaffInitials,
  type AuthzAuditLogEntry,
  type StaffDirectoryMember,
  type StaffInvitationRecord,
  type StaffMembershipSummary,
} from "@/features/staff/staffTypes";

type StaffTab = "directory" | "roles" | "invitations" | "audit";

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  tone: "danger" | "warning";
  action: () => Promise<void>;
}

const VALID_TABS = new Set<StaffTab>(["directory", "roles", "invitations", "audit"]);

export function StaffView() {
  const { user, branches, selectedBranchId, searchQuery, setStatusMsg } = useAdmin();
  const isOwner = user.role === "owner";

  const [activeTab, setActiveTab] = useState<StaffTab>("directory");
  const [branchFilter, setBranchFilter] = useState<string>("all");

  // Data collections
  const [staff, setStaff] = useState<StaffDirectoryMember[]>([]);
  const [memberships, setMemberships] = useState<StaffMembershipSummary[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuthzAuditLogEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tabLoading, setTabLoading] = useState(false);

  // Directory filters
  const [localSearch, setLocalSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "owner" | "manager">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [inviteStatusFilter, setInviteStatusFilter] = useState<
    "all" | "pending" | "accepted" | "expired" | "revoked"
  >("all");

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffDirectoryMember | null>(null);
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());

  // Sync URL ?tab=... without requiring Suspense around useSearchParams
  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get("tab") as StaffTab | null;
    if (raw && VALID_TABS.has(raw)) setActiveTab(raw);
    if (!isOwner && selectedBranchId) setBranchFilter(selectedBranchId);
  }, [isOwner, selectedBranchId]);

  const changeTab = (tab: StaffTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "directory") url.searchParams.delete("tab");
      else url.searchParams.set("tab", tab);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const loadDirectory = useCallback(async () => {
    if (!isOwner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [staffRes, memRes, invRes] = await Promise.all([
        apiFetch<{ staff: StaffDirectoryMember[] }>("/admin/staff"),
        apiFetch<{ memberships: StaffMembershipSummary[] }>("/admin/v1/staff-memberships"),
        apiFetch<{ invitations: StaffInvitationRecord[] }>("/admin/v1/staff-invitations"),
      ]);
      setStaff(staffRes.staff || []);
      setMemberships(memRes.memberships || []);
      setInvitations(invRes.invitations || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load staff directory.");
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  const loadAuditLogs = useCallback(async () => {
    if (!isOwner) return;
    setTabLoading(true);
    try {
      const qs =
        branchFilter !== "all" ? `?branchId=${encodeURIComponent(branchFilter)}&limit=120` : "?limit=120";
      const res = await apiFetch<{ logs: AuthzAuditLogEntry[] }>(
        `/admin/v1/authz-audit-logs${qs}`
      );
      setAuditLogs(res.logs || []);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not load access log.");
    } finally {
      setTabLoading(false);
    }
  }, [isOwner, branchFilter, setStatusMsg]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (activeTab === "audit") void loadAuditLogs();
  }, [activeTab, loadAuditLogs]);

  const branchName = useCallback(
    (id?: string | null) => {
      if (!id) return "All branches";
      return branches.find((b) => b.id === id)?.shortName || id;
    },
    [branches]
  );

  // KPI metrics derived strictly from live database state
  const metrics = useMemo(() => {
    const activeAccounts = staff.filter((s) => s.active).length;
    const scopedMemberships =
      branchFilter === "all"
        ? memberships
        : memberships.filter((m) => m.branchId === branchFilter);
    const activeRoles = scopedMemberships.filter((m) => m.status === "active").length;
    const scopedInvites =
      branchFilter === "all"
        ? invitations
        : invitations.filter((i) => i.branchId === branchFilter);
    const pendingInvites = scopedInvites.filter((i) => i.status === "pending").length;
    return {
      totalStaff: staff.length,
      activeAccounts,
      activeRoles,
      pendingInvites,
    };
  }, [staff, memberships, invitations, branchFilter]);

  const filteredStaff = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return staff.filter((s) => {
      if (roleFilter !== "all" && s.role !== roleFilter) return false;
      if (statusFilter === "active" && !s.active) return false;
      if (statusFilter === "inactive" && s.active) return false;
      if (branchFilter !== "all" && s.role !== "owner") {
        const matchesPrimary = s.branchId === branchFilter;
        const matchesMem = (s.memberships || []).some(
          (m) => m.branchId === branchFilter && m.status !== "revoked"
        );
        if (!matchesPrimary && !matchesMem) return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q)
      );
    });
  }, [staff, localSearch, searchQuery, roleFilter, statusFilter, branchFilter]);

  const filteredMemberships = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return memberships.filter((m) => {
      if (branchFilter !== "all" && m.branchId !== branchFilter) return false;
      if (!q) return true;
      return (
        (m.userName || "").toLowerCase().includes(q) ||
        (m.userEmail || "").toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      );
    });
  }, [memberships, branchFilter, localSearch, searchQuery]);

  const filteredInvitations = useMemo(() => {
    const q = (localSearch || searchQuery).trim().toLowerCase();
    return invitations.filter((inv) => {
      if (branchFilter !== "all" && inv.branchId !== branchFilter) return false;
      if (inviteStatusFilter !== "all" && inv.status !== inviteStatusFilter) return false;
      if (!q) return true;
      return (
        inv.userName.toLowerCase().includes(q) ||
        inv.userEmail.toLowerCase().includes(q) ||
        inv.role.toLowerCase().includes(q)
      );
    });
  }, [invitations, branchFilter, inviteStatusFilter, localSearch, searchQuery]);

  const runConfirmedAction = async () => {
    if (!confirmState || confirmBusy) return;
    setConfirmBusy(true);
    try {
      await confirmState.action();
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const withBusy = async (id: string, fn: () => Promise<void>) => {
    setBusyIds((prev) => new Set(prev).add(id));
    try {
      await fn();
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const requestToggleActive = (member: StaffDirectoryMember) => {
    if (member.id === user.id) return;
    const nextActive = !member.active;
    const execute = async () => {
      await withBusy(member.id, async () => {
        const res = await apiFetch<{ staff: StaffDirectoryMember; sessionsInvalidated?: boolean }>(
          `/admin/staff/${encodeURIComponent(member.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ active: nextActive }),
          }
        );
        setStaff((prev) =>
          prev.map((s) =>
            s.id === member.id
              ? {
                  ...s,
                  ...res.staff,
                  activeSessionCount: nextActive ? s.activeSessionCount : 0,
                }
              : s
          )
        );
        setStatusMsg(
          `${res.staff.email} ${res.staff.active ? "activated" : "deactivated"}.`
        );
      });
    };

    if (!nextActive) {
      setConfirmState({
        title: `Deactivate ${formatStaffDisplayName(member.name)}?`,
        description:
          "They will be signed out across all devices immediately and blocked from accessing MFC Admin until reactivated.",
        confirmLabel: "Deactivate Account",
        tone: "danger",
        action: execute,
      });
    } else {
      void execute();
    }
  };

  const requestForceSignOut = (member: StaffDirectoryMember) => {
    setConfirmState({
      title: `Force sign-out ${formatStaffDisplayName(member.name)}?`,
      description: `All ${member.activeSessionCount ?? 0} active session(s) for ${member.email} will be terminated immediately.`,
      confirmLabel: "Sign Out All Devices",
      tone: "warning",
      action: async () => {
        const res = await apiFetch<{ revokedSessions: number }>(
          `/admin/staff/${encodeURIComponent(member.id)}/revoke-sessions`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }
        );
        setStaff((prev) =>
          prev.map((s) => (s.id === member.id ? { ...s, activeSessionCount: 0 } : s))
        );
        setEditingMember((prev) =>
          prev && prev.id === member.id ? { ...prev, activeSessionCount: 0 } : prev
        );
        setStatusMsg(`Signed out ${res.revokedSessions} session(s) for ${member.email}.`);
      },
    });
  };

  const handleMembershipPatch = (
    m: StaffMembershipSummary,
    patch: { role?: OperationalRole; status?: "active" | "suspended" | "revoked" },
    needsConfirm = false
  ) => {
    const execute = async () => {
      await withBusy(m.id, async () => {
        const res = await apiFetch<{ membership: StaffMembershipSummary }>(
          `/admin/v1/branches/${encodeURIComponent(m.branchId)}/staff-memberships/${encodeURIComponent(m.userId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(patch),
          }
        );
        const updated: StaffMembershipSummary = {
          ...m,
          ...res.membership,
          branchName: m.branchName || branchName(m.branchId),
        };
        setMemberships((prev) => prev.map((x) => (x.id === m.id ? updated : x)));
        setStaff((prev) =>
          prev.map((s) =>
            s.id === m.userId
              ? {
                  ...s,
                  activeSessionCount: 0,
                  memberships: (s.memberships || []).map((x) => (x.id === m.id ? updated : x)),
                }
              : s
          )
        );
        setStatusMsg(
          `Updated ${m.userEmail || m.userId} at ${m.branchName || branchName(m.branchId)}.`
        );
      });
    };

    if (needsConfirm) {
      const label = patch.status === "revoked" ? "Revoke Access" : "Suspend Access";
      setConfirmState({
        title: `${label} for ${m.userName ? formatStaffDisplayName(m.userName) : m.userEmail}?`,
        description: `Their ${OPERATIONAL_ROLE_META[m.role].label} access at ${m.branchName || branchName(m.branchId)} will be ${patch.status} and active sessions will be cleared.`,
        confirmLabel: label,
        tone: patch.status === "revoked" ? "danger" : "warning",
        action: execute,
      });
    } else {
      void execute();
    }
  };

  const handleResendInvite = async (inv: StaffInvitationRecord) => {
    await withBusy(inv.id, async () => {
      try {
        const res = await apiFetch<{
          invitationId: string;
          expiresAt: string;
          membership: StaffMembershipSummary;
          invitationToken?: string;
        }>(
          `/admin/v1/branches/${encodeURIComponent(inv.branchId)}/staff-invitations`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: inv.userName,
              email: inv.userEmail,
              role: inv.role,
            }),
          }
        );
        const nowIso = new Date().toISOString();
        setInvitations((prev) => [
          {
            ...inv,
            id: res.invitationId,
            status: "pending",
            expiresAt: res.expiresAt,
            createdAt: nowIso,
            acceptedAt: null,
            revokedAt: null,
          },
          ...prev.map((x) =>
            x.userId === inv.userId && x.branchId === inv.branchId && x.status === "pending"
              ? { ...x, status: "revoked" as const, revokedAt: nowIso }
              : x
          ),
        ]);
        setStatusMsg(
          res.invitationToken
            ? `New invite created: /accept-invite?token=${res.invitationToken}`
            : `Fresh 48-hour invitation issued for ${inv.userEmail}.`
        );
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : "Could not resend invitation.");
      }
    });
  };

  const requestRevokeInvite = (inv: StaffInvitationRecord) => {
    setConfirmState({
      title: `Cancel invitation for ${inv.userEmail}?`,
      description: `The invitation link for ${OPERATIONAL_ROLE_META[inv.role].label} at ${inv.branchName} will stop working immediately.`,
      confirmLabel: "Cancel Invite",
      tone: "danger",
      action: async () => {
        const res = await apiFetch<{ revokedAt: string }>(
          `/admin/v1/branches/${encodeURIComponent(inv.branchId)}/staff-invitations/${encodeURIComponent(inv.id)}`,
          { method: "DELETE" }
        );
        setInvitations((prev) =>
          prev.map((x) =>
            x.id === inv.id ? { ...x, status: "revoked", revokedAt: res.revokedAt } : x
          )
        );
        setStatusMsg(`Cancelled invitation for ${inv.userEmail}.`);
      },
    });
  };

  if (!isOwner) {
    return (
      <SurfaceCard>
        <div className="flex flex-col items-center py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <Shield className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-lg font-bold text-ink">Owner Access Required</h1>
          <p className="mt-1 max-w-sm text-xs text-muted">
            Staff accounts, invitations, branch roles, and access logs are managed by the MFC owner.
          </p>
        </div>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-[20px] border border-[#F0DEC9] bg-[linear-gradient(125deg,#FFF4E8_0%,#FFF8F1_55%,#FDECE0_100%)] p-4 shadow-[0_4px_20px_rgba(32,28,29,0.04)] sm:p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="h-10 w-1 shrink-0 rounded-full bg-brand sm:h-12 sm:w-1.5" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand sm:text-[11px]">
                Team &amp; Permissions
              </p>
              <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.025em] text-ink sm:text-[30px]">
                Staff &amp; Access
              </h1>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">
                Manage accounts, branch operational roles, invitations, sessions, and audit logs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDirectory()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-semibold text-ink shadow-xs hover:bg-subtle"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#FF7A18_0%,#F05A0A_100%)] px-4 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(240,90,10,0.28)] transition hover:brightness-105"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add / Invite Staff
            </button>
          </div>
        </div>
      </section>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3.5">
        {[
          { label: "Total Staff", value: metrics.totalStaff, icon: Users, tone: "bg-brand-soft text-brand" },
          { label: "Active Accounts", value: metrics.activeAccounts, icon: Shield, tone: "bg-[#EAF6EE] text-[#14663B]" },
          { label: "Branch Roles", value: metrics.activeRoles, icon: MapPin, tone: "bg-[#EFF6FF] text-[#1D4ED8]" },
          { label: "Pending Invites", value: metrics.pendingInvites, icon: Mail, tone: "bg-[#FFF4E5] text-[#9A4D00]" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex items-center gap-3 rounded-2xl border border-border bg-white p-3.5 shadow-xs"
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.tone}`}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-extrabold leading-none tabular-nums text-ink">
                  {loading ? "—" : card.value}
                </p>
                <p className="mt-1 truncate text-[11px] font-medium text-muted">{card.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Local Branch Switcher + Tabs */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="tablist"
          aria-label="Staff management sections"
          className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full border border-border bg-white p-1 shadow-xs"
        >
          {(
            [
              { id: "directory", label: `All Staff (${staff.length})` },
              { id: "roles", label: `Branch Roles (${filteredMemberships.length})` },
              { id: "invitations", label: `Invitations (${filteredInvitations.length})` },
              { id: "audit", label: "Access Log" },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => changeTab(t.id)}
                className={`inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-brand text-white shadow-xs"
                    : "text-muted hover:bg-subtle hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div
          role="tablist"
          aria-label="Filter staff by branch"
          className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-white p-1 shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={branchFilter === "all"}
            onClick={() => setBranchFilter("all")}
            className={`inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              branchFilter === "all" ? "bg-ink text-white" : "text-muted hover:text-ink"
            }`}
          >
            All Branches
          </button>
          {branches.map((b) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={branchFilter === b.id}
              onClick={() => setBranchFilter(b.id)}
              className={`inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                branchFilter === b.id ? "bg-ink text-white" : "text-muted hover:text-ink"
              }`}
            >
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {b.shortName || b.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Workspace */}
      {loading ? (
        <SurfaceCard>
          <DashboardSkeleton lines={6} />
        </SurfaceCard>
      ) : error ? (
        <SurfaceCard>
          <DashboardErrorState message={error} onRetry={() => void loadDirectory()} />
        </SurfaceCard>
      ) : activeTab === "directory" ? (
        <SurfaceCard>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex h-9 min-w-[200px] flex-1 items-center rounded-full border border-border bg-white px-3 focus-within:border-brand/60 sm:flex-initial">
              <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search name or email…"
                aria-label="Search staff"
                className="w-full bg-transparent text-xs text-ink outline-none sm:w-52"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <CustomSelect
                ariaLabel="Filter by account role"
                value={roleFilter}
                onChange={(v) => setRoleFilter(v as "all" | "owner" | "manager")}
                options={[
                  { value: "all", label: "All roles" },
                  { value: "owner", label: "Owner" },
                  { value: "manager", label: "Manager" },
                ]}
              />
              <CustomSelect
                ariaLabel="Filter by account status"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as "all" | "active" | "inactive")}
                options={[
                  { value: "all", label: "All statuses" },
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ]}
              />
            </div>
          </div>

          {filteredStaff.length === 0 ? (
            <DashboardEmptyState
              title="No matching staff accounts"
              description="Try another filter or invite a new team member."
            />
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="divide-y divide-border md:hidden">
                {filteredStaff.map((s) => {
                  const isSelf = s.id === user.id;
                  const activeMems = (s.memberships || []).filter((m) => m.status !== "revoked");
                  return (
                    <div key={s.id} className="space-y-3 py-3.5 first:pt-0 last:pb-0 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
                            {getStaffInitials(s.name, s.email)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              {formatStaffDisplayName(s.name)}
                              {isSelf && (
                                <span className="ml-1.5 rounded-full bg-subtle px-1.5 py-0.5 text-[9px] font-bold uppercase text-muted">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="truncate text-[11px] text-muted">{s.email}</p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full border border-[#F4CFB3] bg-[#FFF4EB] px-2 py-0.5 text-[10px] font-bold uppercase text-brand">
                          {s.role}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {s.role === "owner" ? (
                          <span className="rounded-full border border-border bg-subtle px-2 py-0.5 text-[10px] font-semibold text-ink">
                            All branches
                          </span>
                        ) : activeMems.length > 0 ? (
                          activeMems.map((m) => (
                            <span
                              key={m.id}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                OPERATIONAL_ROLE_META[m.role]?.badgeClass || ""
                              }`}
                            >
                              {m.branchName || branchName(m.branchId)} ·{" "}
                              {OPERATIONAL_ROLE_META[m.role]?.short || m.role}
                            </span>
                          ))
                        ) : (
                          <span className="rounded-full border border-border bg-subtle px-2 py-0.5 text-[10px] font-medium text-muted">
                            {branchName(s.branchId)}
                          </span>
                        )}
                        <span className="text-[11px] tabular-nums text-muted">
                          · {s.activeSessionCount ?? 0} session(s)
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-ink">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={s.active}
                            aria-label={`Toggle active status for ${s.email}`}
                            disabled={isSelf || busyIds.has(s.id)}
                            onClick={() => requestToggleActive(s)}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                              s.active ? "bg-[#16A34A]" : "bg-border-strong"
                            }`}
                          >
                            <span
                              className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                                s.active ? "translate-x-4.5" : "translate-x-0.5"
                              }`}
                            />
                          </button>
                          <span>{s.active ? "Active" : "Inactive"}</span>
                        </label>

                        <div className="flex items-center gap-1.5">
                          {(s.activeSessionCount ?? 0) > 0 && !isSelf && (
                            <button
                              type="button"
                              aria-label={`Force sign-out ${s.email}`}
                              onClick={() => requestForceSignOut(s)}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-muted hover:border-[#F3C8CD] hover:bg-[#FCECED] hover:text-[#991B1B]"
                            >
                              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingMember(s)}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Edit
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <tr>
                    <th className="py-2.5 pr-4">Staff Member</th>
                    <th className="py-2.5 pr-4">Role &amp; Access</th>
                    <th className="py-2.5 pr-4">Branches</th>
                    <th className="py-2.5 pr-4">Sessions</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredStaff.map((s) => {
                    const isSelf = s.id === user.id;
                    const activeMems = (s.memberships || []).filter((m) => m.status !== "revoked");
                    return (
                      <tr key={s.id} className="transition-colors hover:bg-subtle/30">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
                              {getStaffInitials(s.name, s.email)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-ink">
                                {formatStaffDisplayName(s.name)}
                                {isSelf && (
                                  <span className="ml-1.5 rounded-full bg-subtle px-1.5 py-0.5 text-[9px] font-bold uppercase text-muted">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-[11px] text-muted">{s.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <span className="inline-flex rounded-full border border-[#F4CFB3] bg-[#FFF4EB] px-2.5 py-0.5 text-[10px] font-bold uppercase text-brand">
                            {s.role}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          {s.role === "owner" ? (
                            <span className="text-xs font-medium text-ink">All branches</span>
                          ) : activeMems.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {activeMems.map((m) => (
                                <span
                                  key={m.id}
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                    OPERATIONAL_ROLE_META[m.role]?.badgeClass || ""
                                  }`}
                                >
                                  {m.branchName || branchName(m.branchId)} ·{" "}
                                  {OPERATIONAL_ROLE_META[m.role]?.short || m.role}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-muted">{branchName(s.branchId)}</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 tabular-nums">
                          <span className="font-semibold text-ink">
                            {s.activeSessionCount ?? 0} active
                          </span>
                          <p className="text-[10px] text-muted">
                            {formatDateTimeShort(s.lastLoginAt)}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={s.active}
                            aria-label={`Toggle active status for ${s.email}`}
                            disabled={isSelf || busyIds.has(s.id)}
                            onClick={() => requestToggleActive(s)}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                              s.active ? "bg-[#16A34A]" : "bg-border-strong"
                            }`}
                          >
                            <span
                              className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                                s.active ? "translate-x-4.5" : "translate-x-0.5"
                              }`}
                            />
                          </button>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {(s.activeSessionCount ?? 0) > 0 && !isSelf && (
                              <button
                                type="button"
                                title="Force sign-out all devices"
                                onClick={() => requestForceSignOut(s)}
                                className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-muted hover:border-[#F3C8CD] hover:bg-[#FCECED] hover:text-[#991B1B]"
                              >
                                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingMember(s)}
                              className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand/50 hover:bg-brand-soft/45 hover:text-brand"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </SurfaceCard>
      ) : activeTab === "roles" ? (
        <SurfaceCard>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              Scoped branch memberships control exact operational screens per branch.
            </p>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand hover:brightness-95"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Invite to Branch
            </button>
          </div>

          {filteredMemberships.length === 0 ? (
            <DashboardEmptyState
              title="No branch role memberships"
              description="Use Add / Invite Staff to assign scoped Kitchen, Handover, or Branch Manager roles."
            />
          ) : (
            <div className="divide-y divide-border">
              {filteredMemberships.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {formatStaffDisplayName(m.userName || m.userEmail)}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          OPERATIONAL_ROLE_META[m.role]?.badgeClass || ""
                        }`}
                      >
                        {OPERATIONAL_ROLE_META[m.role]?.label || m.role}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          STATUS_BADGE_CLASS[m.status] || STATUS_BADGE_CLASS.expired
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {m.userEmail} · {m.branchName || branchName(m.branchId)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {m.status !== "revoked" && (
                      <div className="w-44">
                        <CustomSelect
                          ariaLabel={`Change role for ${m.userEmail}`}
                          value={m.role}
                          disabled={busyIds.has(m.id)}
                          onChange={(v) =>
                            handleMembershipPatch(m, { role: v as OperationalRole })
                          }
                          options={[
                            { value: "branch_manager", label: "Branch Manager" },
                            { value: "order_handover_staff", label: "Handover Staff" },
                            { value: "kitchen_staff", label: "Kitchen Staff" },
                          ]}
                        />
                      </div>
                    )}
                    {m.status === "suspended" && (
                      <button
                        type="button"
                        disabled={busyIds.has(m.id)}
                        onClick={() => handleMembershipPatch(m, { status: "active" })}
                        className="rounded-full bg-[#EAF6EE] px-3 py-1.5 text-xs font-semibold text-[#14663B]"
                      >
                        Reactivate
                      </button>
                    )}
                    {m.status === "active" && (
                      <button
                        type="button"
                        disabled={busyIds.has(m.id)}
                        onClick={() => handleMembershipPatch(m, { status: "suspended" }, true)}
                        className="rounded-full bg-[#FFF4E5] px-3 py-1.5 text-xs font-semibold text-[#9A4D00]"
                      >
                        Suspend
                      </button>
                    )}
                    {m.status !== "revoked" && (
                      <button
                        type="button"
                        disabled={busyIds.has(m.id)}
                        onClick={() => handleMembershipPatch(m, { status: "revoked" }, true)}
                        className="rounded-full bg-[#FCECED] px-3 py-1.5 text-xs font-semibold text-[#991B1B]"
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
      ) : activeTab === "invitations" ? (
        <SurfaceCard>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <CustomSelect
              ariaLabel="Filter invitations by status"
              value={inviteStatusFilter}
              onChange={(v) =>
                setInviteStatusFilter(
                  v as "all" | "pending" | "accepted" | "expired" | "revoked"
                )
              }
              options={[
                { value: "all", label: "All invitations" },
                { value: "pending", label: "Pending" },
                { value: "accepted", label: "Accepted" },
                { value: "expired", label: "Expired" },
                { value: "revoked", label: "Revoked" },
              ]}
            />
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              New Invite
            </button>
          </div>

          {filteredInvitations.length === 0 ? (
            <DashboardEmptyState
              title="No invitations found"
              description="Send a branch staff invitation to see its status and expiry here."
            />
          ) : (
            <div className="divide-y divide-border">
              {filteredInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col justify-between gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {formatStaffDisplayName(inv.userName)}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          OPERATIONAL_ROLE_META[inv.role]?.badgeClass || ""
                        }`}
                      >
                        {OPERATIONAL_ROLE_META[inv.role]?.short || inv.role}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          STATUS_BADGE_CLASS[inv.status] || STATUS_BADGE_CLASS.expired
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {inv.userEmail} · {inv.branchName} · Expires{" "}
                      {formatDateTimeShort(inv.expiresAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {(inv.status === "pending" || inv.status === "expired") && (
                      <button
                        type="button"
                        disabled={busyIds.has(inv.id)}
                        onClick={() => void handleResendInvite(inv)}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        Resend
                      </button>
                    )}
                    {inv.status === "pending" && (
                      <button
                        type="button"
                        disabled={busyIds.has(inv.id)}
                        onClick={() => requestRevokeInvite(inv)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#FCECED] px-3 py-1.5 text-xs font-semibold text-[#991B1B] disabled:opacity-50"
                      >
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      ) : (
        <SurfaceCard>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-brand" aria-hidden="true" />
              <p className="text-xs font-semibold text-ink">
                Immutable Authorization Audit Log
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAuditLogs()}
              className="rounded-full border border-border bg-white px-3 py-1 text-xs font-semibold text-ink hover:bg-subtle"
            >
              Refresh Log
            </button>
          </div>

          {tabLoading ? (
            <DashboardSkeleton lines={5} />
          ) : auditLogs.length === 0 ? (
            <DashboardEmptyState
              title="No access audit entries yet"
              description="Staff creation, invites, role updates, suspensions, and force sign-outs are recorded here."
            />
          ) : (
            <div className="divide-y divide-border">
              {auditLogs.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-col justify-between gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-border bg-subtle px-2 py-0.5 text-[10px] font-bold uppercase text-ink">
                        {formatAuditAction(l.action)}
                      </span>
                      <span className="text-xs font-semibold text-ink">
                        {l.targetEmail || l.targetUserId || "Account"}
                      </span>
                      <span className="text-[11px] text-muted">· {l.branchName}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      By {l.actorEmail}
                      {l.reason ? ` · ${l.reason}` : ""}
                    </p>
                  </div>
                  <p className="shrink-0 text-[11px] tabular-nums text-muted">
                    {formatDateTimeShort(l.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      )}

      {/* Modals */}
      {addModalOpen && (
        <AddOrInviteStaffModal
          branches={branches}
          defaultBranchId={branchFilter !== "all" ? branchFilter : branches[0]?.id || ""}
          onClose={() => setAddModalOpen(false)}
          onInvited={(res) => {
            setMemberships((prev) => {
              const filtered = prev.filter(
                (m) => !(m.userId === res.membership.userId && m.branchId === res.branchId)
              );
              return [res.membership, ...filtered];
            });
            setInvitations((prev) => [
              {
                id: res.invitationId,
                userId: res.membership.userId,
                userName: res.name,
                userEmail: res.email,
                branchId: res.branchId,
                branchName: branchName(res.branchId),
                role: res.role,
                status: "pending",
                invitedByEmail: user.email,
                expiresAt: res.expiresAt,
                acceptedAt: null,
                revokedAt: null,
                createdAt: new Date().toISOString(),
              },
              ...prev.map((x) =>
                x.userEmail === res.email && x.branchId === res.branchId && x.status === "pending"
                  ? { ...x, status: "revoked" as const }
                  : x
              ),
            ]);
            setStatusMsg(`Invitation created for ${res.email}.`);
          }}
          onCreatedDirect={(created) => {
            setStaff((prev) => [...prev, created]);
            setStatusMsg(`Created account for ${created.email}.`);
          }}
        />
      )}

      {editingMember && (
        <EditStaffModal
          member={editingMember}
          currentUserId={user.id}
          branches={branches}
          onClose={() => setEditingMember(null)}
          onUpdated={(updated, msg) => {
            setStaff((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            setStatusMsg(msg);
          }}
          onMembershipChanged={(userId, updatedMem, msg) => {
            setMemberships((prev) => {
              const exists = prev.some(
                (m) => m.userId === userId && m.branchId === updatedMem.branchId
              );
              return exists
                ? prev.map((m) =>
                    m.userId === userId && m.branchId === updatedMem.branchId ? updatedMem : m
                  )
                : [updatedMem, ...prev];
            });
            setStaff((prev) =>
              prev.map((s) => {
                if (s.id !== userId) return s;
                const cur = s.memberships || [];
                const exists = cur.some((m) => m.branchId === updatedMem.branchId);
                return {
                  ...s,
                  memberships: exists
                    ? cur.map((m) => (m.branchId === updatedMem.branchId ? updatedMem : m))
                    : [...cur, updatedMem],
                };
              })
            );
            setEditingMember((prev) => {
              if (!prev || prev.id !== userId) return prev;
              const cur = prev.memberships || [];
              const exists = cur.some((m) => m.branchId === updatedMem.branchId);
              return {
                ...prev,
                memberships: exists
                  ? cur.map((m) => (m.branchId === updatedMem.branchId ? updatedMem : m))
                  : [...cur, updatedMem],
              };
            });
            setStatusMsg(msg);
          }}
          onRequestForceSignOut={requestForceSignOut}
        />
      )}

      {confirmState && (
        <ConfirmActionModal
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          tone={confirmState.tone}
          busy={confirmBusy}
          onConfirm={() => void runConfirmedAction()}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}

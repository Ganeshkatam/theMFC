"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { PauseCircle, PlayCircle, RefreshCw, Trash2, UserPlus, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { ConfirmActionModal } from "@/features/staff/ConfirmActionModal";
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

interface SessionCreatedInvite {
  invitationId: string;
  email: string;
  name: string;
  role: string;
  expiresAt?: string;
}

type PendingAction =
  | { kind: "suspend"; row: BranchMembershipRow }
  | { kind: "reactivate"; row: BranchMembershipRow }
  | { kind: "revoke_membership"; row: BranchMembershipRow }
  | { kind: "revoke_invite"; invite: SessionCreatedInvite };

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
  const [recentInvites, setRecentInvites] = useState<SessionCreatedInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Invite modal state (no always-open form)
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"order_handover_staff" | "kitchen_staff">(
    "order_handover_staff"
  );
  const [inviteError, setInviteError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Confirmation modal for suspend/reactivate/revoke
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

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
    setRecentInvites([]);
    void load();
  }, [load]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) return;
    setInviteError("");
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        invitationId: string;
        expiresAt?: string;
        membership?: BranchMembershipRow;
      }>(`/admin/v1/branches/${encodeURIComponent(branchId)}/staff-invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role,
        }),
      });
      setRecentInvites((prev) => [
        {
          invitationId: res.invitationId,
          email: email.trim().toLowerCase(),
          name: name.trim(),
          role,
          expiresAt: res.expiresAt,
        },
        ...prev,
      ]);
      if (res.membership) {
        setMemberships((prev) => {
          const exists = prev.some((m) => m.id === res.membership!.id);
          return exists
            ? prev.map((m) => (m.id === res.membership!.id ? { ...m, ...res.membership! } : m))
            : [res.membership!, ...prev];
        });
      } else {
        void load();
      }
      setStatusMsg(`Invitation sent to ${email.trim()} as ${role.replaceAll("_", " ")}.`);
      setName("");
      setEmail("");
      setInviteOpen(false);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : "Could not invite staff member.");
    } finally {
      setSubmitting(false);
    }
  };

  const executePendingAction = async () => {
    if (!pendingAction || !branchId) return;
    setBusyKey(
      pendingAction.kind === "revoke_invite"
        ? pendingAction.invite.invitationId
        : pendingAction.row.userId
    );
    try {
      if (pendingAction.kind === "revoke_invite") {
        await apiFetch(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/staff-invitations/${encodeURIComponent(pendingAction.invite.invitationId)}`,
          { method: "DELETE" }
        );
        setRecentInvites((prev) =>
          prev.filter((i) => i.invitationId !== pendingAction.invite.invitationId)
        );
        setStatusMsg(`Revoked invitation for ${pendingAction.invite.email}.`);
      } else if (pendingAction.kind === "revoke_membership") {
        await apiFetch(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/staff-memberships/${encodeURIComponent(pendingAction.row.userId)}`,
          { method: "DELETE" }
        );
        setMemberships((prev) =>
          prev.map((m) =>
            m.userId === pendingAction.row.userId ? { ...m, status: "revoked" } : m
          )
        );
        setStatusMsg(
          `Revoked branch membership for ${pendingAction.row.userName || pendingAction.row.userEmail || pendingAction.row.userId}.`
        );
      } else {
        const nextStatus = pendingAction.kind === "suspend" ? "suspended" : "active";
        await apiFetch(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/staff-memberships/${encodeURIComponent(pendingAction.row.userId)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: nextStatus }),
          }
        );
        setMemberships((prev) =>
          prev.map((m) =>
            m.userId === pendingAction.row.userId ? { ...m, status: nextStatus } : m
          )
        );
        setStatusMsg(
          `${pendingAction.row.userName || pendingAction.row.userEmail || pendingAction.row.userId} marked ${nextStatus}.`
        );
      }
      setPendingAction(null);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Action could not be completed.");
      setPendingAction(null);
    } finally {
      setBusyKey(null);
    }
  };

  const canModifyRow = (row: BranchMembershipRow): boolean => {
    if (!access.canManageBranchStaff) return false;
    if (row.userId === user.id) return false;
    if (!access.isOwner && row.role === "branch_manager") return false;
    return true;
  };

  const statusBadgeClass = (status: string) => {
    if (status === "active") return "bg-[#EAF6EE] text-[#14663b]";
    if (status === "invited") return "bg-[#FDF3E7] text-[#9E5705]";
    if (status === "suspended") return "bg-[#FCECED] text-error";
    return "bg-subtle text-muted";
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
            Invite, suspend, reactivate, or revoke operational staff scoped to {branchName}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {access.canManageBranchStaff && (
            <button
              type="button"
              onClick={() => {
                setInviteError("");
                setInviteOpen(true);
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Invite Staff
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Invitations created in this session (with immediate revoke) */}
      {recentInvites.length > 0 && (
        <section className="rounded-2xl border border-[#F3D9B1] bg-[#FDF8F0] p-4">
          <h2 className="text-xs font-bold uppercase tracking-[0.1em] text-[#9E5705]">
            Sent Invitations ({recentInvites.length})
          </h2>
          <ul className="mt-2.5 divide-y divide-[#F3D9B1]/60">
            {recentInvites.map((inv) => (
              <li
                key={inv.invitationId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{inv.name}</p>
                  <p className="truncate text-[11px] text-muted">
                    {inv.email} · {inv.role.replaceAll("_", " ")}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyKey === inv.invitationId}
                  onClick={() => setPendingAction({ kind: "revoke_invite", invite: inv })}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[#F3C8CD] bg-white px-3 text-xs font-semibold text-error hover:bg-[#FCECED] disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Revoke Invite
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!access.isOwner && (
        <p className="text-[11px] text-muted">
          Invited staff appear below with status <strong>Invited</strong>. Full historical invitation
          management is available in the Owner Console.
        </p>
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
              {memberships.map((m) => {
                const editable = canModifyRow(m);
                const busy = busyKey === m.userId;
                return (
                  <li key={m.id} className="space-y-3 p-4 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {m.userName || m.userId}
                        </p>
                        {m.userEmail && (
                          <p className="truncate text-[11px] text-muted">{m.userEmail}</p>
                        )}
                        <p className="mt-1 capitalize text-ink/80">
                          {m.role.replaceAll("_", " ")}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusBadgeClass(m.status)}`}
                      >
                        {m.status}
                      </span>
                    </div>
                    {editable && m.status !== "revoked" && (
                      <div className="flex flex-wrap items-center gap-2">
                        {m.status === "active" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setPendingAction({ kind: "suspend", row: m })}
                            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-white px-3 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                          >
                            <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Suspend
                          </button>
                        )}
                        {m.status === "suspended" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setPendingAction({ kind: "reactivate", row: m })}
                            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[#CBE7D4] bg-[#F2FBF4] px-3 text-xs font-semibold text-[#14663b] hover:opacity-90 disabled:opacity-50"
                          >
                            <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Reactivate
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingAction({ kind: "revoke_membership", row: m })}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-[#F3C8CD] bg-white px-3 text-xs font-semibold text-error hover:bg-[#FCECED] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Revoke
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-border bg-page text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
                  <tr>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {memberships.map((m) => {
                    const editable = canModifyRow(m);
                    const busy = busyKey === m.userId;
                    return (
                      <tr key={m.id} className="hover:bg-page/60">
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
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusBadgeClass(m.status)}`}
                          >
                            {m.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {editable && m.status !== "revoked" ? (
                            <div className="inline-flex items-center gap-1.5">
                              {m.status === "active" && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setPendingAction({ kind: "suspend", row: m })}
                                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-border bg-white px-2.5 text-[11px] font-semibold text-ink hover:bg-subtle disabled:opacity-50"
                                >
                                  <PauseCircle className="h-3 w-3" aria-hidden="true" />
                                  Suspend
                                </button>
                              )}
                              {m.status === "suspended" && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setPendingAction({ kind: "reactivate", row: m })}
                                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#CBE7D4] bg-[#F2FBF4] px-2.5 text-[11px] font-semibold text-[#14663b] hover:opacity-90 disabled:opacity-50"
                                >
                                  <PlayCircle className="h-3 w-3" aria-hidden="true" />
                                  Reactivate
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setPendingAction({ kind: "revoke_membership", row: m })
                                }
                                className="inline-flex min-h-8 items-center gap-1 rounded-full border border-[#F3C8CD] bg-white px-2.5 text-[11px] font-semibold text-error hover:bg-[#FCECED] disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                Revoke
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Invite Modal */}
      {inviteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="branch-invite-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={() => !submitting && setInviteOpen(false)}
          />
          <form
            onSubmit={(e) => void handleInvite(e)}
            className="relative z-10 w-full max-w-md space-y-4 rounded-2xl border border-border bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 id="branch-invite-title" className="text-base font-bold text-ink">
                  Invite Branch Staff
                </h2>
                <p className="text-xs text-muted">Assign a scoped role for {branchName}.</p>
              </div>
              <button
                type="button"
                aria-label="Close invite dialog"
                onClick={() => !submitting && setInviteOpen(false)}
                className="rounded-full p-1.5 text-muted hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="branch-invite-name" className="mb-1 block font-semibold text-ink">
                  Full Name
                </label>
                <input
                  id="branch-invite-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Staff full name"
                  className="h-10 w-full rounded-xl border border-border px-3 text-xs outline-none focus:border-brand"
                />
              </div>
              <div>
                <label htmlFor="branch-invite-email" className="mb-1 block font-semibold text-ink">
                  Email Address
                </label>
                <input
                  id="branch-invite-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@mfc.grkone.in"
                  className="h-10 w-full rounded-xl border border-border px-3 text-xs outline-none focus:border-brand"
                />
              </div>
              <div>
                <span className="mb-1 block font-semibold text-ink">Operational Role</span>
                <CustomSelect
                  variant="field"
                  ariaLabel="Branch staff role"
                  value={role}
                  onChange={(v) => setRole(v as "order_handover_staff" | "kitchen_staff")}
                  options={[
                    { value: "order_handover_staff", label: "Order & Handover Staff" },
                    { value: "kitchen_staff", label: "Kitchen Staff" },
                  ]}
                />
              </div>
            </div>

            {inviteError && (
              <p className="rounded-xl bg-[#FCECED] px-3 py-2 text-xs font-medium text-error">
                {inviteError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setInviteOpen(false)}
                className="min-h-10 rounded-xl border border-border bg-white px-4 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-10 rounded-xl bg-brand px-5 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-50"
              >
                {submitting ? "Sending…" : "Send Invitation"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Destructive / Lifecycle Action Confirmation */}
      {pendingAction && (
        <ConfirmActionModal
          busy={busyKey !== null}
          tone={
            pendingAction.kind === "revoke_invite" ||
            pendingAction.kind === "revoke_membership"
              ? "danger"
              : "warning"
          }
          title={
            pendingAction.kind === "revoke_invite"
              ? "Revoke pending invitation?"
              : pendingAction.kind === "revoke_membership"
              ? "Revoke branch access?"
              : pendingAction.kind === "suspend"
              ? "Suspend branch access?"
              : "Reactivate branch access?"
          }
          description={
            pendingAction.kind === "revoke_invite"
              ? `The invitation for ${pendingAction.invite.email} will stop working immediately.`
              : pendingAction.kind === "revoke_membership"
              ? `${pendingAction.row.userName || pendingAction.row.userEmail || pendingAction.row.userId} will lose access to ${branchName} immediately.`
              : pendingAction.kind === "suspend"
              ? `${pendingAction.row.userName || pendingAction.row.userEmail || pendingAction.row.userId} will be temporarily blocked from ${branchName}.`
              : `${pendingAction.row.userName || pendingAction.row.userEmail || pendingAction.row.userId} will regain ${pendingAction.row.role.replaceAll("_", " ")} access to ${branchName}.`
          }
          confirmLabel={
            pendingAction.kind === "revoke_invite"
              ? "Revoke Invite"
              : pendingAction.kind === "revoke_membership"
              ? "Revoke Access"
              : pendingAction.kind === "suspend"
              ? "Suspend"
              : "Reactivate"
          }
          onCancel={() => busyKey === null && setPendingAction(null)}
          onConfirm={() => void executePendingAction()}
        />
      )}
    </div>
  );
}

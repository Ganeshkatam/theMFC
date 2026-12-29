"use client";

import React, { useEffect, useState } from "react";
import { LogOut, MapPin, Plus, Save, Shield, X } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { apiFetch, GENDER_OPTIONS, type Branch, type GenderValue, type OperationalRole } from "@/lib/api";
import {
  OPERATIONAL_ROLE_META,
  STATUS_BADGE_CLASS,
  formatDateTimeShort,
  formatStaffDisplayName,
  type StaffDirectoryMember,
  type StaffMembershipSummary,
} from "./staffTypes";

interface EditStaffModalProps {
  member: StaffDirectoryMember;
  currentUserId: string;
  branches: Branch[];
  onClose: () => void;
  onUpdated: (updated: StaffDirectoryMember, msg: string) => void;
  onMembershipChanged: (userId: string, membership: StaffMembershipSummary, msg: string) => void;
  onRequestForceSignOut: (member: StaffDirectoryMember) => void;
}

export function EditStaffModal({
  member,
  currentUserId,
  branches,
  onClose,
  onUpdated,
  onMembershipChanged,
  onRequestForceSignOut,
}: EditStaffModalProps) {
  const isSelf = member.id === currentUserId;
  const [name, setName] = useState(member.name);
  const [gender, setGender] = useState<"" | GenderValue>(member.gender || "");
  const [role, setRole] = useState<"owner" | "manager">(member.role);
  const [branchId, setBranchId] = useState(member.branchId || branches[0]?.id || "");
  const [active, setActive] = useState(member.active);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Add branch role inline (hidden until clicked)
  const [addingBranch, setAddingBranch] = useState(false);
  const [addBranchId, setAddBranchId] = useState(branches[0]?.id || "");
  const [addRole, setAddRole] = useState<OperationalRole>("order_handover_staff");
  const [addingBusy, setAddingBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving && !addingBusy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving, addingBusy, onClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (name.trim().length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{
        staff: StaffDirectoryMember;
        sessionsInvalidated?: boolean;
      }>(`/admin/staff/${encodeURIComponent(member.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          role,
          branchId: role === "manager" ? branchId || null : null,
          gender: gender || null,
          active,
        }),
      });
      onUpdated(
        {
          ...member,
          ...res.staff,
          activeSessionCount: res.sessionsInvalidated ? 0 : member.activeSessionCount,
        },
        `Updated ${res.staff.email}${res.sessionsInvalidated ? " (active sessions signed out)" : ""}.`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update staff account.");
    } finally {
      setSaving(false);
    }
  };

  const handleAssignBranch = async () => {
    if (!addBranchId) return;
    setError("");
    setAddingBusy(true);
    try {
      const res = await apiFetch<{
        membership: StaffMembershipSummary;
      }>(`/admin/v1/branches/${encodeURIComponent(addBranchId)}/staff-invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: member.name,
          email: member.email,
          role: addRole,
        }),
      });
      onMembershipChanged(
        member.id,
        {
          ...res.membership,
          userName: member.name,
          userEmail: member.email,
          branchName: branches.find((b) => b.id === addBranchId)?.shortName || addBranchId,
        },
        `Assigned ${OPERATIONAL_ROLE_META[addRole].label} at ${branches.find((b) => b.id === addBranchId)?.shortName || addBranchId}.`
      );
      setAddingBranch(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign branch role.");
    } finally {
      setAddingBusy(false);
    }
  };

  const handleUpdateMembershipRole = async (m: StaffMembershipSummary, nextRole: OperationalRole) => {
    setError("");
    setAddingBusy(true);
    try {
      const res = await apiFetch<{ membership: StaffMembershipSummary }>(
        `/admin/v1/branches/${encodeURIComponent(m.branchId)}/staff-memberships/${encodeURIComponent(member.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: nextRole }),
        }
      );
      onMembershipChanged(
        member.id,
        {
          ...res.membership,
          userName: member.name,
          userEmail: member.email,
          branchName: m.branchName || m.branchId,
        },
        `Updated role at ${m.branchName || m.branchId} to ${OPERATIONAL_ROLE_META[nextRole].label}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update branch role.");
    } finally {
      setAddingBusy(false);
    }
  };

  const memberships = member.memberships || [];
  const availableToAdd = branches.filter(
    (b) => !memberships.some((m) => m.branchId === b.id && m.status !== "revoked")
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-staff-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 id="edit-staff-modal-title" className="text-lg font-bold text-ink">
              {formatStaffDisplayName(member.name)}
            </h2>
            <p className="text-xs text-muted">{member.email}</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          <form id="edit-staff-form" onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">Full Name</label>
              <input
                required
                minLength={2}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">Gender</label>
              <CustomSelect
                variant="field"
                ariaLabel="Gender"
                value={gender}
                onChange={(v) => setGender(v as "" | GenderValue)}
                options={GENDER_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">Account Role</label>
                <CustomSelect
                  variant="field"
                  ariaLabel="Account Role"
                  value={role}
                  disabled={isSelf}
                  onChange={(v) => setRole(v as "owner" | "manager")}
                  options={[
                    { value: "manager", label: "Manager" },
                    { value: "owner", label: "Owner" },
                  ]}
                />
              </div>

              {role === "manager" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Primary Branch
                  </label>
                  <CustomSelect
                    variant="field"
                    ariaLabel="Primary Branch"
                    value={branchId}
                    onChange={setBranchId}
                    options={branches.map((b) => ({
                      value: b.id,
                      label: b.shortName || b.name,
                    }))}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border bg-subtle/40 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-ink">Account Active</p>
                <p className="text-[11px] text-muted">
                  {isSelf
                    ? "You cannot deactivate your own owner account."
                    : "Deactivating immediately signs out all active sessions."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={active}
                disabled={isSelf}
                onClick={() => setActive((v) => !v)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                  active ? "bg-[#16A34A]" : "bg-border-strong"
                }`}
              >
                <span
                  className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    active ? "translate-x-4.5" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>

            {/* Branch operational memberships */}
            {member.role !== "owner" && (
              <div className="rounded-xl border border-border bg-subtle/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    Branch Operational Roles
                  </span>
                  {availableToAdd.length > 0 && !addingBranch && (
                    <button
                      type="button"
                      onClick={() => {
                        setAddBranchId(availableToAdd[0].id);
                        setAddingBranch(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-brand shadow-xs hover:bg-brand-soft"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Assign branch
                    </button>
                  )}
                </div>

                {addingBranch && (
                  <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-lg border border-border bg-white p-2.5 sm:grid-cols-2">
                    <CustomSelect
                      variant="field"
                      ariaLabel="Select branch to assign"
                      value={addBranchId}
                      onChange={setAddBranchId}
                      options={availableToAdd.map((b) => ({
                        value: b.id,
                        label: b.shortName || b.name,
                      }))}
                    />
                    <CustomSelect
                      variant="field"
                      ariaLabel="Select role to assign"
                      value={addRole}
                      onChange={(v) => setAddRole(v as OperationalRole)}
                      options={[
                        { value: "branch_manager", label: "Branch Manager" },
                        { value: "order_handover_staff", label: "Handover Staff" },
                        { value: "kitchen_staff", label: "Kitchen Staff" },
                      ]}
                    />
                    <div className="flex justify-end gap-2 sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => setAddingBranch(false)}
                        className="rounded-full border border-border px-3 py-1 text-[11px] font-semibold text-ink"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={addingBusy}
                        onClick={() => void handleAssignBranch()}
                        className="rounded-full bg-brand px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                      >
                        Assign
                      </button>
                    </div>
                  </div>
                )}

                {memberships.length === 0 ? (
                  <p className="mt-2 text-[11px] text-muted">
                    No scoped branch operational memberships assigned.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {memberships.map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">{m.branchName || m.branchId}</p>
                          <span
                            className={`mt-0.5 inline-block rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              STATUS_BADGE_CLASS[m.status] || STATUS_BADGE_CLASS.expired
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                        <div className="w-40">
                          <CustomSelect
                            variant="field"
                            ariaLabel={`Role at ${m.branchName || m.branchId}`}
                            value={m.role}
                            disabled={addingBusy || m.status === "revoked"}
                            onChange={(v) =>
                              void handleUpdateMembershipRole(m, v as OperationalRole)
                            }
                            options={[
                              { value: "branch_manager", label: "Branch Manager" },
                              { value: "order_handover_staff", label: "Handover Staff" },
                              { value: "kitchen_staff", label: "Kitchen Staff" },
                            ]}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Security / Active Sessions */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-white px-3.5 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-ink">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-ink tabular-nums">
                    {member.activeSessionCount ?? 0} active session(s)
                  </p>
                  <p className="text-[11px] text-muted">
                    Last sign-in: {formatDateTimeShort(member.lastLoginAt)}
                  </p>
                </div>
              </div>
              {(member.activeSessionCount ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onRequestForceSignOut(member)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#F3C8CD] bg-[#FCECED] px-3 py-1.5 text-[11px] font-semibold text-[#991B1B] hover:brightness-95"
                >
                  <LogOut className="h-3 w-3" aria-hidden="true" />
                  Force Sign-Out
                </button>
              )}
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#991B1B]">
                {error}
              </p>
            )}
          </form>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border bg-card px-6 py-4">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="edit-staff-form"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-55"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

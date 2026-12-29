"use client";

import React, { useEffect, useState } from "react";
import { Copy, Check, Mail, UserPlus, X } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { apiFetch, GENDER_OPTIONS, type Branch, type GenderValue, type OperationalRole } from "@/lib/api";
import {
  OPERATIONAL_ROLE_META,
  type StaffDirectoryMember,
  type StaffMembershipSummary,
} from "./staffTypes";

interface AddOrInviteStaffModalProps {
  branches: Branch[];
  defaultBranchId: string;
  onClose: () => void;
  onInvited: (result: {
    branchId: string;
    invitationId: string;
    expiresAt: string;
    membership: StaffMembershipSummary;
    name: string;
    email: string;
    role: OperationalRole;
    invitationToken?: string;
  }) => void;
  onCreatedDirect: (staff: StaffDirectoryMember) => void;
}

export function AddOrInviteStaffModal({
  branches,
  defaultBranchId,
  onClose,
  onInvited,
  onCreatedDirect,
}: AddOrInviteStaffModalProps) {
  const [mode, setMode] = useState<"invite" | "direct">("invite");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<"" | GenderValue>("");
  const [branchId, setBranchId] = useState(defaultBranchId || branches[0]?.id || "");
  const [opRole, setOpRole] = useState<OperationalRole>("order_handover_staff");
  const [globalRole, setGlobalRole] = useState<"manager" | "owner">("manager");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [createdToken, setCreatedToken] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submitting, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim().includes("@")) {
      setError("Enter a valid name and email address.");
      return;
    }

    if (mode === "invite") {
      if (!branchId) {
        setError("Select a branch for this invitation.");
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiFetch<{
          invitationId: string;
          expiresAt: string;
          membership: StaffMembershipSummary;
          invitationToken?: string;
        }>(`/admin/v1/branches/${encodeURIComponent(branchId)}/staff-invitations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            role: opRole,
            ...(gender ? { gender } : {}),
          }),
        });
        onInvited({
          branchId,
          invitationId: res.invitationId,
          expiresAt: res.expiresAt,
          membership: {
            ...res.membership,
            userName: name.trim(),
            userEmail: email.trim().toLowerCase(),
            branchName: branches.find((b) => b.id === branchId)?.shortName || branchId,
          },
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role: opRole,
          invitationToken: res.invitationToken,
        });
        if (res.invitationToken) {
          setCreatedToken(res.invitationToken);
        } else {
          onClose();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not send invitation.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ staff: StaffDirectoryMember }>("/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role: globalRole,
          branchId: globalRole === "manager" ? branchId || null : null,
          ...(gender ? { gender } : {}),
        }),
      });
      onCreatedDirect({
        ...res.staff,
        activeSessionCount: 0,
        lastLoginAt: null,
        memberships: [],
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create staff account.");
    } finally {
      setSubmitting(false);
    }
  };

  const invitePath = createdToken ? `/accept-invite?token=${createdToken}` : "";

  const handleCopy = () => {
    if (!invitePath || typeof navigator === "undefined") return;
    const url = `${window.location.origin}${invitePath}`;
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onClick={() => !submitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-staff-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 id="add-staff-modal-title" className="text-lg font-bold text-ink">
              {createdToken ? "Invitation Created" : "Add or Invite Staff"}
            </h2>
            <p className="text-xs text-muted">
              {createdToken
                ? "Share this link so the staff member can set their password."
                : "Invite branch operational staff or create a direct admin account."}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-muted hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          {createdToken ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#C9E7D4] bg-[#EAF6EE] p-4 text-xs text-[#14663B]">
                <p className="font-semibold">Dev-mode invite link (expires in 48 hours):</p>
                <p className="mt-1.5 break-all rounded-lg border border-[#C9E7D4] bg-white px-3 py-2 font-mono text-[11px] text-ink">
                  {invitePath}
                </p>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-ink shadow-xs hover:bg-subtle"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#14663B]" aria-hidden="true" />
                      Copied link
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy invite URL
                    </>
                  )}
                </button>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form id="add-or-invite-staff-form" onSubmit={handleSubmit} className="space-y-4">
              <div
                role="tablist"
                aria-label="Creation mode"
                className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-subtle/60 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "invite"}
                  onClick={() => {
                    setMode("invite");
                    setError("");
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    mode === "invite"
                      ? "bg-white text-ink shadow-xs"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  Branch Invite
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "direct"}
                  onClick={() => {
                    setMode("direct");
                    setError("");
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    mode === "direct"
                      ? "bg-white text-ink shadow-xs"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Direct Account
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Full Name
                  </label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ravi Kumar"
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-ink">
                    Email Address
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@mfc.grkone.in"
                    className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  Gender (optional)
                </label>
                <CustomSelect
                  variant="field"
                  ariaLabel="Gender"
                  value={gender}
                  onChange={(v) => setGender(v as "" | GenderValue)}
                  options={GENDER_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                />
              </div>

              {mode === "invite" ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-ink">
                        Branch
                      </label>
                      <CustomSelect
                        variant="field"
                        ariaLabel="Branch"
                        value={branchId}
                        onChange={setBranchId}
                        options={branches.map((b) => ({
                          value: b.id,
                          label: b.shortName || b.name,
                        }))}
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-ink">
                        Operational Role
                      </label>
                      <CustomSelect
                        variant="field"
                        ariaLabel="Operational Role"
                        value={opRole}
                        onChange={(v) => setOpRole(v as OperationalRole)}
                        options={[
                          { value: "branch_manager", label: "Branch Manager" },
                          { value: "order_handover_staff", label: "Order & Handover Staff" },
                          { value: "kitchen_staff", label: "Kitchen Staff" },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-subtle/50 p-3 text-xs">
                    <p className="font-semibold text-ink">
                      {OPERATIONAL_ROLE_META[opRole].label} access:
                    </p>
                    <p className="mt-0.5 text-muted">{OPERATIONAL_ROLE_META[opRole].access}</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-ink">
                        Account Role
                      </label>
                      <CustomSelect
                        variant="field"
                        ariaLabel="Account Role"
                        value={globalRole}
                        onChange={(v) => setGlobalRole(v as "manager" | "owner")}
                        options={[
                          { value: "manager", label: "Manager (with analytics)" },
                          { value: "owner", label: "Owner (full access)" },
                        ]}
                      />
                    </div>
                    {globalRole === "manager" && (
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
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Initial Password (8+ characters)
                    </label>
                    <input
                      required
                      minLength={8}
                      type="password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Set a strong initial password"
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                    />
                  </div>
                </>
              )}

              {error && (
                <p role="alert" className="text-xs font-medium text-[#991B1B]">
                  {error}
                </p>
              )}
            </form>
          )}
        </div>

        {!createdToken && (
          <div className="flex items-center justify-end gap-2 border-t border-border bg-card px-6 py-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-or-invite-staff-form"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-55"
            >
              {submitting
                ? mode === "invite"
                  ? "Sending…"
                  : "Creating…"
                : mode === "invite"
                  ? "Send Branch Invite"
                  : "Create Account"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

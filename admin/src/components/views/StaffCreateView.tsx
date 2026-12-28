"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, Mail, Plus, ShieldAlert, UserPlus } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { SurfaceCard, WidgetHeader } from "@/components/ui/SurfaceCard";
import { apiFetch, type OperationalRole, type StaffMember } from "@/lib/api";
import { OPERATIONAL_ROLE_META } from "@/features/staff/staffTypes";

export function StaffCreateView() {
  const { user, branches, setStatusMsg } = useAdmin();
  const router = useRouter();

  const [mode, setMode] = useState<"invite" | "direct">("invite");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"manager" | "owner">("manager");
  const [opRole, setOpRole] = useState<OperationalRole>("order_handover_staff");
  const [branchId, setBranchId] = useState(branches[0]?.id || "thagarapuvalasa");
  const [fieldsUnlocked, setFieldsUnlocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [inviteToken, setInviteToken] = useState("");
  const [copied, setCopied] = useState(false);

  if (user.role !== "owner") {
    return (
      <SurfaceCard>
        <div className="flex flex-col items-center py-10 text-center">
          <ShieldAlert className="h-7 w-7 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Owner Permission Required</h1>
          <p className="mt-1 text-xs text-muted">
            Only owner accounts can create or invite staff accounts.
          </p>
        </div>
      </SurfaceCard>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "invite") {
        const res = await apiFetch<{ invitationToken?: string }>(
          `/admin/v1/branches/${encodeURIComponent(branchId)}/staff-invitations`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: name.trim(),
              email: email.trim().toLowerCase(),
              role: opRole,
            }),
          }
        );
        setStatusMsg(`Invitation created for ${email.trim().toLowerCase()}.`);
        if (res.invitationToken) {
          setInviteToken(res.invitationToken);
        } else {
          router.push("/staff?tab=invitations");
        }
        return;
      }

      const data = await apiFetch<{ staff: StaffMember }>("/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
          branchId: role === "manager" ? branchId : null,
        }),
      });
      setStatusMsg(`Created account for ${data.staff.email}.`);
      router.push("/staff");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete request.");
    } finally {
      setSubmitting(false);
    }
  };

  const invitePath = inviteToken ? `/accept-invite?token=${inviteToken}` : "";

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/staff"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Staff &amp; Access
        </Link>
        <h1 className="mt-2 text-[26px] font-bold tracking-tight text-ink">
          Add or Invite Staff
        </h1>
        <p className="text-sm text-muted">
          Invite branch operational staff by email or create a direct admin account.
        </p>
      </div>

      <SurfaceCard className="max-w-2xl">
        <WidgetHeader
          title={inviteToken ? "Invitation Created" : "Staff Details"}
          subtitle={
            inviteToken
              ? "Share this link so the staff member can set their password."
              : "Choose Branch Invite (recommended) or Direct Account creation."
          }
        />

        {inviteToken ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#C9E7D4] bg-[#EAF6EE] p-4 text-xs text-[#14663B]">
              <p className="font-semibold">Dev-mode invite link (expires in 48 hours):</p>
              <p className="mt-1.5 break-all rounded-lg border border-[#C9E7D4] bg-white px-3 py-2 font-mono text-[11px] text-ink">
                {invitePath}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator === "undefined") return;
                  void navigator.clipboard.writeText(`${window.location.origin}${invitePath}`).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  });
                }}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-ink shadow-xs hover:bg-subtle"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#14663B]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied link" : "Copy invite URL"}
              </button>
            </div>
            <Link
              href="/staff?tab=invitations"
              className="inline-flex rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              View Invitations
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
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
                  mode === "invite" ? "bg-white text-ink shadow-xs" : "text-muted hover:text-ink"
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
                  mode === "direct" ? "bg-white text-ink shadow-xs" : "text-muted hover:text-ink"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Direct Account
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-ink">Full Name</label>
                <input
                  type="text"
                  name="mfc_staff_name"
                  autoComplete="off"
                  required
                  minLength={2}
                  placeholder="Enter full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={submitting}
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">Email Address</label>
                <input
                  type="email"
                  name="mfc_staff_email"
                  autoComplete="off"
                  readOnly={!fieldsUnlocked}
                  onFocus={() => setFieldsUnlocked(true)}
                  onPointerDown={() => setFieldsUnlocked(true)}
                  required
                  placeholder="staff@mfc.grkone.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </div>

              {mode === "invite" ? (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">Branch</label>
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
                  <div className="sm:col-span-2">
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
                    <p className="mt-1.5 text-[11px] text-muted">
                      {OPERATIONAL_ROLE_META[opRole].access}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Initial Password (8+ chars)
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={submitting}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">Role</label>
                    <CustomSelect
                      variant="field"
                      ariaLabel="Account Role"
                      value={role}
                      onChange={(v) => setRole(v as "manager" | "owner")}
                      options={[
                        { value: "manager", label: "Manager (with analytics)" },
                        { value: "owner", label: "Owner (full access)" },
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
                </>
              )}
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#991B1B]">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Link
                href="/staff"
                className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-55"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {submitting
                  ? mode === "invite"
                    ? "Sending…"
                    : "Creating…"
                  : mode === "invite"
                    ? "Send Branch Invite"
                    : "Create Account"}
              </button>
            </div>
          </form>
        )}
      </SurfaceCard>
    </div>
  );
}

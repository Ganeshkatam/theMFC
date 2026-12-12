"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, ShieldAlert } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { SurfaceCard, WidgetHeader } from "@/components/ui/SurfaceCard";
import { apiFetch, StaffMember } from "@/lib/api";

export function StaffCreateView() {
  const { user, branches, setStatusMsg } = useAdmin();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"manager" | "owner">("manager");
  const [branchId, setBranchId] = useState("thagarapuvalasa");
  const [fieldsUnlocked, setFieldsUnlocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (user.role !== "owner") {
    return (
      <SurfaceCard>
        <div className="flex flex-col items-center py-10 text-center">
          <ShieldAlert className="h-7 w-7 text-error" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-ink">Owner Permission Required</h1>
          <p className="mt-1 text-xs text-muted">
            Only owner accounts can create staff accounts.
          </p>
        </div>
      </SurfaceCard>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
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
      setStatusMsg(`Created account for ${data.staff.email}.`);
      router.push("/staff");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create staff account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/staff"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Staff Directory
          </Link>
          <h1 className="mt-2 text-[26px] font-bold tracking-tight text-ink">
            Create Staff Account
          </h1>
          <p className="text-sm text-muted">
            Assign a role and branch scope for a new team member.
          </p>
        </div>
      </div>

      <SurfaceCard className="max-w-2xl">
        <WidgetHeader
          title="Account Details"
          subtitle="Credentials are created server-side; staff can change their password after signing in."
        />

        <form onSubmit={handleCreate} autoComplete="off" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Full Name
              </label>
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
                disabled={submitting}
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
                disabled={submitting}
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
                disabled={submitting}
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
                  disabled={submitting}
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
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-[#FCECED] px-3.5 py-2.5 text-xs font-medium text-error">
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
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {submitting ? "Creating…" : "Create Account"}
            </button>
          </div>
        </form>
      </SurfaceCard>
    </div>
  );
}

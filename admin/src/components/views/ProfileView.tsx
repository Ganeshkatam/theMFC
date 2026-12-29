"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Pencil, Save, Shield, UserCheck, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardEmptyState,
  DashboardErrorState,
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import {
  apiFetch,
  AuditLogEntry,
  AuthUser,
  formatDisplayName,
  formatGenderLabel,
  GENDER_OPTIONS,
  GenderValue,
  getInitials,
  UserSession,
} from "@/lib/api";

export function ProfileView() {
  const { user, setUser, branches, setStatusMsg } = useAdmin();
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(user.name);
  const [gender, setGender] = useState<"" | GenderValue>(user.gender || "");
  const [savingName, setSavingName] = useState(false);

  const [activity, setActivity] = useState<AuditLogEntry[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");

  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);

  useEffect(() => {
    setName(user.name);
    setGender(user.gender || "");
  }, [user.name, user.gender]);

  const loadData = useCallback(async () => {
    setActivityLoading(true);
    setSessionsLoading(true);
    setActivityError("");
    try {
      const [actRes, sesRes] = await Promise.all([
        apiFetch<{ logs: AuditLogEntry[] }>("/auth/activity"),
        apiFetch<{ sessions: UserSession[] }>("/auth/sessions"),
      ]);
      setActivity(actRes.logs || []);
      setSessions(sesRes.sessions || []);
    } catch (err) {
      setActivityError(
        err instanceof Error ? err.message : "Could not load account activity."
      );
    } finally {
      setActivityLoading(false);
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setStatusMsg("Display name must be at least 2 characters.");
      return;
    }
    setSavingName(true);
    try {
      const data = await apiFetch<{ user: AuthUser }>("/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          gender: gender || null,
        }),
      });
      setUser(data.user);
      setEditingName(false);
      setStatusMsg("Profile updated.");
      void loadData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSavingName(false);
    }
  };

  const displayName = formatDisplayName(user.name);
  const initials = getInitials(user.name);

  const assignedBranch =
    user.role === "owner"
      ? "All MFC Branches"
      : branches.find((b) => b.id === user.branchId)?.name ||
        user.branchId ||
        "Unassigned";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink">My Profile</h1>
          <p className="text-sm text-muted">
            Personal identity, branch authorization, recent activity, and active sessions.
          </p>
        </div>
        <Link
          href="/settings?tab=account"
          className="rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle"
        >
          Open Settings
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* 1. Identity */}
        <SurfaceCard className="lg:col-span-2">
          <WidgetHeader
            title="Identity"
            subtitle="Your display name and login email"
            action={
              !editingName ? (
                <button
                  type="button"
                  onClick={() => {
                    setName(user.name);
                    setGender(user.gender || "");
                    setEditingName(true);
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit Profile
                </button>
              ) : null
            }
          />
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand text-lg font-bold text-white">
                {initials}
              </span>
              <div>
                <p className="text-sm font-bold text-ink">{displayName}</p>
                <p className="text-xs text-muted">{user.email}</p>
              </div>
            </div>

            {!editingName ? (
              <dl className="grid grid-cols-1 gap-4 rounded-2xl border border-border bg-subtle/40 p-4 sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Display Name
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{displayName}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Email Address
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{user.email}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Gender
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-ink">
                    {formatGenderLabel(user.gender)}
                  </dd>
                </div>
              </dl>
            ) : (
              <form onSubmit={saveProfile} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Display Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      autoFocus
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-ink">
                      Gender
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as "" | GenderValue)}
                      className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
                    >
                      {GENDER_OPTIONS.map((opt) => (
                        <option key={opt.value || "none"} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-ink">Email Address</p>
                    <p className="rounded-xl border border-border bg-subtle px-3.5 py-2 text-sm text-muted">
                      {user.email}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingName}
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {savingName ? "Saving…" : "Save Identity"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setName(user.name);
                      setGender(user.gender || "");
                      setEditingName(false);
                    }}
                    disabled={savingName}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </SurfaceCard>

        {/* 2. Account & 3. Branch Access */}
        <div className="space-y-5">
          <SurfaceCard>
            <WidgetHeader title="Account" subtitle="Role & status" />
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-muted">Account ID</dt>
                <dd className="font-mono font-medium text-ink">{user.id}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Role</dt>
                <dd className="rounded-full bg-subtle px-2.5 py-0.5 font-semibold uppercase text-brand">
                  {user.role}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted">Status</dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-success">
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Active
                </dd>
              </div>
            </dl>
          </SurfaceCard>

          <SurfaceCard>
            <WidgetHeader title="Branch Access" subtitle="Server-enforced scope" />
            <div className="flex items-start gap-2.5 rounded-2xl bg-subtle p-3.5 text-xs">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              <div>
                <p className="font-semibold text-ink">{assignedBranch}</p>
                <p className="mt-0.5 text-muted">
                  {user.role === "owner"
                    ? "Full multi-branch read & write access."
                    : "Restricted to your assigned branch. Contact an owner to change scope."}
                </p>
              </div>
            </div>
          </SurfaceCard>
        </div>
      </div>

      {/* 4. Activity & 5. Security */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <SurfaceCard className="lg:col-span-2">
          <WidgetHeader
            title="Recent Account Activity"
            subtitle="Latest actions recorded under your account"
          />
          {activityLoading ? (
            <DashboardSkeleton lines={4} />
          ) : activityError ? (
            <DashboardErrorState message={activityError} onRetry={() => void loadData()} />
          ) : activity.length === 0 ? (
            <DashboardEmptyState
              title="No activity recorded yet"
              description="Actions performed under your account will appear here."
            />
          ) : (
            <div className="max-h-[320px] divide-y divide-border overflow-y-auto pr-1">
              {activity.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-xs"
                >
                  <div>
                    <p className="font-semibold text-ink">{item.action}</p>
                    {item.details && <p className="text-muted">{item.details}</p>}
                  </div>
                  <span className="tabular-nums text-muted">
                    {new Date(item.timestamp).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard>
          <WidgetHeader title="Security" subtitle="Password & active sessions" />
          {sessionsLoading ? (
            <DashboardSkeleton lines={3} />
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-subtle p-3.5 text-xs">
                <p className="font-semibold text-ink">
                  {sessions.length} active session(s)
                </p>
                <p className="mt-0.5 text-muted">
                  Manage your password or revoke other signed-in browsers.
                </p>
              </div>
              <Link
                href="/settings?tab=security"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                Manage Password & Sessions
              </Link>
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}

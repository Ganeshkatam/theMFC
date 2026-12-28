"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, LogOut, Pencil, Save, X } from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import {
  DashboardSkeleton,
  SurfaceCard,
  WidgetHeader,
} from "@/components/ui/SurfaceCard";
import { BranchesView } from "@/components/views/BranchesView";
import { StaffView } from "@/components/views/StaffView";
import { apiFetch, AuthUser, BrandSettings, UserSession } from "@/lib/api";

type SettingsTab =
  | "account"
  | "business"
  | "branches"
  | "notifications"
  | "security"
  | "team"
  | "appearance";

const TABS: { id: SettingsTab; label: string; ownerOnly?: boolean }[] = [
  { id: "account", label: "Account" },
  { id: "business", label: "Business" },
  { id: "branches", label: "Branches" },
  { id: "notifications", label: "Notifications" },
  { id: "security", label: "Security" },
  { id: "team", label: "Team & Permissions" },
  { id: "appearance", label: "Appearance" },
];

export function SettingsView() {
  const { user, setUser, setStatusMsg } = useAdmin();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawTab = (searchParams.get("tab") || "account") as SettingsTab;
  const visibleTabs = TABS.filter(
    (t) => !t.ownerOnly || user.role === "owner"
  );
  const activeTab = visibleTabs.some((t) => t.id === rawTab)
    ? rawTab
    : "account";

  const selectTab = (tab: SettingsTab) => {
    router.replace(`/settings?tab=${tab}`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-ink">Settings</h1>
        <p className="text-sm text-muted">
          Account preferences, business profile, branch operations, security, and team access.
        </p>
      </div>

      {/* Horizontal secondary pill tabs (no sidebar) */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
      >
        {visibleTabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(t.id)}
              className={`inline-flex min-h-9 shrink-0 items-center rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-brand text-white"
                  : "border border-border bg-card text-ink hover:bg-subtle"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === "account" && (
        <AccountSettingsTab user={user} setUser={setUser} setStatusMsg={setStatusMsg} />
      )}
      {activeTab === "business" && (
        <BusinessSettingsTab isOwner={user.role === "owner"} setStatusMsg={setStatusMsg} />
      )}
      {activeTab === "branches" && <BranchesView />}
      {activeTab === "notifications" && <NotificationsSettingsTab setStatusMsg={setStatusMsg} />}
      {activeTab === "security" && <SecuritySettingsTab setStatusMsg={setStatusMsg} />}
      {activeTab === "team" && <StaffView />}
      {activeTab === "appearance" && <AppearanceSettingsTab setStatusMsg={setStatusMsg} />}
    </div>
  );
}

function AccountSettingsTab({
  user,
  setUser,
  setStatusMsg,
}: {
  user: AuthUser;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  setStatusMsg: (msg: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setName(user.name);
    setEditing(true);
  };

  const cancelEdit = () => {
    setName(user.name);
    setEditing(false);
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = await apiFetch<{ user: AuthUser }>("/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      setUser(data.user);
      setEditing(false);
      setStatusMsg("Account display name saved.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not save account.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceCard>
      <WidgetHeader
        title="Account"
        subtitle="Personal display name and identity"
        action={
          !editing ? (
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </button>
          ) : null
        }
      />
      {!editing ? (
        <dl className="grid max-w-lg grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Display Name
            </dt>
            <dd className="mt-1 text-sm font-medium text-ink">{user.name}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Email Address
            </dt>
            <dd className="mt-1 text-sm font-medium text-ink">{user.email}</dd>
          </div>
        </dl>
      ) : (
        <form onSubmit={onSave} className="max-w-lg space-y-4">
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
            <p className="mb-1 text-xs font-semibold text-ink">Email Address</p>
            <p className="rounded-xl border border-border bg-subtle px-3.5 py-2 text-sm text-muted">
              {user.email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? "Saving…" : "Save Changes"}
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </button>
          </div>
        </form>
      )}
    </SurfaceCard>
  );
}

function BusinessSettingsTab({
  isOwner,
  setStatusMsg,
}: {
  isOwner: boolean;
  setStatusMsg: (msg: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedBrand, setSavedBrand] = useState<BrandSettings>({
    shortName: "",
    headerSubtitle: "",
    email: "",
    fssai: "",
    gstin: "",
  });
  const [form, setForm] = useState<BrandSettings>({
    shortName: "",
    headerSubtitle: "",
    email: "",
    fssai: "",
    gstin: "",
  });

  useEffect(() => {
    apiFetch<{ brand: BrandSettings }>("/admin/settings")
      .then((data) => {
        const next: BrandSettings = {
          shortName: data.brand?.shortName || "",
          headerSubtitle: data.brand?.headerSubtitle || "",
          email: data.brand?.email || "",
          fssai: data.brand?.fssai || "",
          gstin: data.brand?.gstin || "",
        };
        setSavedBrand(next);
        setForm(next);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const startEdit = () => {
    setForm(savedBrand);
    setEditing(true);
  };

  const cancelEdit = () => {
    setForm(savedBrand);
    setEditing(false);
  };

  const saveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSaving(true);
    try {
      await apiFetch("/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setSavedBrand(form);
      setEditing(false);
      setStatusMsg("Business settings saved to brand_settings.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not save business settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceCard>
      <WidgetHeader
        title="Business"
        subtitle="Persisted in brand_settings · Reporting timezone: Asia/Kolkata (INR)"
        action={
          !loading && isOwner && !editing ? (
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Business
            </button>
          ) : null
        }
      />
      {loading ? (
        <DashboardSkeleton lines={4} />
      ) : !editing ? (
        <div className="space-y-4">
          <dl className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Business Short Name
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">
                {savedBrand.shortName || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Contact Email
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">
                {savedBrand.email || "—"}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Header Subtitle
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">
                {savedBrand.headerSubtitle || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                FSSAI License Number
              </dt>
              <dd className="mt-1 font-mono text-sm font-medium text-ink">
                {savedBrand.fssai || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                GSTIN
              </dt>
              <dd className="mt-1 font-mono text-sm font-medium text-ink">
                {savedBrand.gstin || "—"}
              </dd>
            </div>
          </dl>
          {!isOwner && (
            <p className="text-xs text-muted">
              Read-only view. Only owner accounts can modify business settings.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={saveBusiness} className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Business Short Name
            </label>
            <input
              type="text"
              autoFocus
              value={form.shortName || ""}
              onChange={(e) => setForm((p) => ({ ...p, shortName: e.target.value }))}
              className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Contact Email
            </label>
            <input
              type="email"
              value={form.email || ""}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Header Subtitle
            </label>
            <input
              type="text"
              value={form.headerSubtitle || ""}
              onChange={(e) => setForm((p) => ({ ...p, headerSubtitle: e.target.value }))}
              className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              FSSAI License Number
            </label>
            <input
              type="text"
              value={form.fssai || ""}
              onChange={(e) => setForm((p) => ({ ...p, fssai: e.target.value }))}
              className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              GSTIN
            </label>
            <input
              type="text"
              value={form.gstin || ""}
              onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value }))}
              className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
            />
          </div>

          <div className="flex items-center gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? "Saving…" : "Save Business Settings"}
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </button>
          </div>
        </form>
      )}
    </SurfaceCard>
  );
}

function NotificationsSettingsTab({
  setStatusMsg,
}: {
  setStatusMsg: (msg: string) => void;
}) {
  const [soundAlerts, setSoundAlerts] = useState(true);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("mfc_admin_sound_alerts");
      if (saved !== null) setSoundAlerts(saved === "true");
    } catch {
      // Ignore
    }
  }, []);

  const toggleSound = (next: boolean) => {
    setSoundAlerts(next);
    try {
      localStorage.setItem("mfc_admin_sound_alerts", String(next));
    } catch {
      // Ignore
    }
    setStatusMsg("Notification preference saved for this browser.");
  };

  return (
    <SurfaceCard>
      <WidgetHeader
        title="Notifications"
        subtitle="Browser-local operational alert preferences"
      />
      <label className="flex max-w-lg cursor-pointer items-center justify-between gap-4 rounded-2xl border border-border bg-subtle/50 p-4">
        <div>
          <p className="text-sm font-semibold text-ink">New Order Visual Banner</p>
          <p className="text-xs text-muted">
            Highlight newly placed orders while the Orders queue is open on this device.
          </p>
        </div>
        <input
          type="checkbox"
          checked={soundAlerts}
          onChange={(e) => toggleSound(e.target.checked)}
          className="h-4 w-4 accent-brand"
        />
      </label>
    </SurfaceCard>
  );
}

function SecuritySettingsTab({
  setStatusMsg,
}: {
  setStatusMsg: (msg: string) => void;
}) {
  const [editingPassword, setEditingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [saving, setSaving] = useState(false);

  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const data = await apiFetch<{ sessions: UserSession[] }>("/auth/sessions");
      setSessions(data.sessions || []);
    } catch {
      // Ignore
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setStatusMsg("New passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      await apiFetch("/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          revokeOtherSessions: revokeOthers,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setEditingPassword(false);
      setStatusMsg("Password updated.");
      void loadSessions();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not change password.");
    } finally {
      setSaving(false);
    }
  };

  const revokeOtherSessions = async () => {
    try {
      const data = await apiFetch<{ sessions: UserSession[] }>(
        "/auth/revoke-other-sessions",
        { method: "POST" }
      );
      setSessions(data.sessions || []);
      setStatusMsg("All other sessions signed out.");
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not revoke sessions.");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <SurfaceCard>
        <WidgetHeader
          title="Password"
          subtitle="Minimum 8 characters"
          action={
            !editingPassword ? (
              <button
                type="button"
                onClick={() => setEditingPassword(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-subtle"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Change Password
              </button>
            ) : null
          }
        />
        {!editingPassword ? (
          <div className="rounded-2xl border border-border bg-subtle/50 p-4 text-xs">
            <p className="font-semibold text-ink">Password protected</p>
            <p className="mt-0.5 text-muted">
              Click <strong className="text-ink">Change Password</strong> to update your sign-in password.
            </p>
          </div>
        ) : (
          <form onSubmit={handlePasswordChange} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Current Password
              </label>
              <input
                type="password"
                required
                autoFocus
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-border bg-card px-3.5 py-2 text-sm text-ink outline-none focus:border-brand"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={revokeOthers}
                onChange={(e) => setRevokeOthers(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              Sign out all other active sessions
            </label>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-2 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {saving ? "Updating…" : "Update Password"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingPassword(false);
                  setCurrentPassword("");
                  setNewPassword("");
                  setConfirmPassword("");
                }}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
            </div>
          </form>
        )}
      </SurfaceCard>

      <SurfaceCard>
        <WidgetHeader
          title="Active Sessions"
          subtitle="Sessions currently valid for your account"
          action={
            sessions.length > 1 ? (
              <button
                type="button"
                onClick={() => void revokeOtherSessions()}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-error hover:bg-[#FCECED]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Revoke Others
              </button>
            ) : null
          }
        />
        {loadingSessions ? (
          <DashboardSkeleton lines={3} />
        ) : (
          <div className="divide-y divide-border">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between py-3 first:pt-0 last:pb-0 text-xs"
              >
                <div>
                  <p className="font-semibold text-ink">
                    Session {s.id}{" "}
                    {s.current && (
                      <span className="ml-1.5 rounded-full bg-[#EAF6EE] px-2 py-0.5 text-[10px] font-semibold text-success">
                        Current
                      </span>
                    )}
                  </p>
                  <p className="text-muted">
                    Created{" "}
                    {new Date(s.createdAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </p>
                </div>
                <span className="text-[11px] tabular-nums text-muted">
                  Expires{" "}
                  {new Date(s.expiresAt).toLocaleDateString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}

function AppearanceSettingsTab({
  setStatusMsg,
}: {
  setStatusMsg: (msg: string) => void;
}) {
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("mfc_admin_density");
      if (saved === "compact" || saved === "comfortable") setDensity(saved);
    } catch {
      // Ignore
    }
  }, []);

  const changeDensity = (next: "comfortable" | "compact") => {
    setDensity(next);
    try {
      localStorage.setItem("mfc_admin_density", next);
    } catch {
      // Ignore
    }
    setStatusMsg(`Display density set to ${next}.`);
  };

  return (
    <SurfaceCard>
      <WidgetHeader
        title="Appearance"
        subtitle="MFC Light Theme is active by default"
      />
      <div className="max-w-lg space-y-4 text-xs">
        <div className="rounded-2xl border border-border bg-subtle/50 p-4">
          <p className="font-semibold text-ink">Theme: MFC Warm Ivory & Burgundy (Light)</p>
          <p className="mt-0.5 text-muted">
            Standardized across all admin views for high-contrast daytime operations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-semibold text-ink">Table Density:</span>
          {(["comfortable", "compact"] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => changeDensity(opt)}
              className={`rounded-full px-3.5 py-1.5 font-semibold capitalize ${
                density === opt
                  ? "bg-brand text-white"
                  : "border border-border bg-card text-ink hover:bg-subtle"
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>
    </SurfaceCard>
  );
}

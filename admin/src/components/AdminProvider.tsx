"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Lock, Shield } from "lucide-react";
import {
  apiFetch,
  AuthUser,
  Branch,
  DashboardPeriod,
  setStoredToken,
} from "@/lib/api";

interface AdminContextValue {
  user: AuthUser;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  branches: Branch[];
  selectedBranchId: string | null;
  setSelectedBranchId: (id: string | null) => void;
  period: DashboardPeriod;
  setPeriod: (p: DashboardPeriod) => void;
  startDate: string;
  setStartDate: (d: string) => void;
  endDate: string;
  setEndDate: (d: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  statusMsg: string;
  setStatusMsg: (msg: string) => void;
  logout: () => Promise<void>;
  refreshBranches: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside AdminProvider");
  return ctx;
}

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [setupName, setSetupName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchIdState] = useState<string | null>(null);
  const [period, setPeriod] = useState<DashboardPeriod>("last_7_days");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const refreshBranches = useCallback(async () => {
    try {
      const data = await apiFetch<{ branches: Branch[] }>("/branches");
      setBranches(data.branches || []);
    } catch {
      // Keep existing branches on transient failure
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await apiFetch<{ user: AuthUser | null }>("/auth/me");
        if (!active) return;
        if (me.user) {
          setUser(me.user);
          if (me.user.role === "manager" && me.user.branchId) {
            setSelectedBranchIdState(me.user.branchId);
          }
          await refreshBranches();
          return;
        }
      } catch {
        // Not signed in
      }
      try {
        const st = await apiFetch<{ needsSetup?: boolean }>("/auth/setup-status");
        if (active) setNeedsSetup(Boolean(st.needsSetup));
      } catch {
        // Ignore
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshBranches]);

  useEffect(() => {
    if (user && checkingSession) {
      setCheckingSession(false);
    }
  }, [user, checkingSession]);

  const setSelectedBranchId = useCallback(
    (id: string | null) => {
      if (user?.role === "manager" && user.branchId) {
        setSelectedBranchIdState(user.branchId);
        return;
      }
      setSelectedBranchIdState(id);
    },
    [user]
  );

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setSubmitting(true);
    try {
      if (needsSetup) {
        const data = await apiFetch<{ token?: string; user: AuthUser }>(
          "/auth/setup-owner",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: setupName.trim(),
              email: email.trim(),
              password,
            }),
          }
        );
        if (data.token) setStoredToken(data.token);
        setUser(data.user);
        setNeedsSetup(false);
      } else {
        const data = await apiFetch<{ token?: string; user: AuthUser }>(
          "/auth/login",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: email.trim(), password }),
          }
        );
        if (data.token) setStoredToken(data.token);
        setUser(data.user);
        if (data.user.role === "manager" && data.user.branchId) {
          setSelectedBranchIdState(data.user.branchId);
        } else {
          setSelectedBranchIdState(null);
        }
      }
      setPassword("");
      await refreshBranches();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const logout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // Ignore
    }
    setStoredToken(null);
    setUser(null);
    setSelectedBranchIdState(null);
  }, []);

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page px-4">
        <div className="rounded-[22px] border border-border bg-card px-8 py-6 text-center shadow-sm">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-sm font-bold text-white">
            MFC
          </div>
          <p className="text-sm font-medium text-muted">Verifying admin session…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page px-4 py-12">
        <form
          onSubmit={handleAuthSubmit}
          className="w-full max-w-md rounded-[24px] border border-border bg-card p-8 shadow-[0_6px_24px_rgba(32,28,29,0.06)]"
        >
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white">
              {needsSetup ? <Shield className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </span>
            <div>
              <h1 className="text-xl font-bold text-ink">
                {needsSetup ? "Initial Owner Setup" : "MFC Admin Sign In"}
              </h1>
              <p className="text-xs text-muted">
                {needsSetup
                  ? "One-time setup for the primary business owner"
                  : "Manikanta Food Court Operations"}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {needsSetup && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="Enter owner name"
                  className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@domain.in"
                className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink">
                Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand"
              />
            </div>

            {authError && (
              <p role="alert" className="rounded-xl bg-[#FCECED] px-3 py-2 text-xs font-medium text-error">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:opacity-60"
            >
              {submitting
                ? "Please wait…"
                : needsSetup
                ? "Create Owner Account"
                : "Sign In"}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <AdminContext.Provider
      value={{
        user,
        setUser,
        branches,
        selectedBranchId,
        setSelectedBranchId,
        period,
        setPeriod,
        startDate,
        setStartDate,
        endDate,
        setEndDate,
        searchQuery,
        setSearchQuery,
        statusMsg,
        setStatusMsg,
        logout,
        refreshBranches,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

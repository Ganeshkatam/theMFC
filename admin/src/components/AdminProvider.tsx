"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AdminLogin } from "@/components/auth/AdminLogin";
import { SessionVerification } from "@/components/auth/SessionVerification";
import {
  apiFetch,
  AuthUser,
  Branch,
  DashboardPeriod,
  getStoredToken,
  setStoredToken,
} from "@/lib/api";
import { resolveAdminAccess } from "@/lib/authz";
import { inferToastTone, useToast } from "@/components/ui/ToastProvider";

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
  const [sessionTimedOut, setSessionTimedOut] = useState(false);
  const [verifyNonce, setVerifyNonce] = useState(0);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [setupName, setSetupName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [authError, setAuthError] = useState("");
  const [sessionNotice, setSessionNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchIdState] = useState<string | null>(null);
  const [period, setPeriod] = useState<DashboardPeriod>("last_7_days");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const toast = useToast();
  const [statusMsg, setStatusMsgRaw] = useState("");
  const setStatusMsg = useCallback(
    (msg: string) => {
      setStatusMsgRaw(msg);
      if (!msg) return;
      toast.show({ message: msg, tone: inferToastTone(msg) });
    },
    [toast]
  );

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
    setCheckingSession(true);
    setSessionTimedOut(false);
    const timeoutId = window.setTimeout(() => {
      if (active) setSessionTimedOut(true);
    }, 10000);

    (async () => {
      const hadToken = Boolean(getStoredToken());
      try {
        const me = await apiFetch<{ user: AuthUser | null }>("/auth/me");
        if (!active) return;
        if (me.user) {
          const access = resolveAdminAccess(me.user);
          setUser(me.user);
          if (access.allowedBranchIds !== null) {
            setSelectedBranchIdState(access.defaultBranchId);
          }
          await refreshBranches();
          return;
        }
      } catch {
        if (active && hadToken) {
          setStoredToken(null);
          setSessionNotice("Your session expired. Sign in again.");
        }
      }
      try {
        const st = await apiFetch<{ needsSetup?: boolean }>("/auth/setup-status");
        if (active) setNeedsSetup(Boolean(st.needsSetup));
      } catch {
        // Ignore
      } finally {
        window.clearTimeout(timeoutId);
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [refreshBranches, verifyNonce]);

  useEffect(() => {
    if (user && checkingSession) {
      setCheckingSession(false);
    }
  }, [user, checkingSession]);

  const setSelectedBranchId = useCallback(
    (id: string | null) => {
      if (!user) return;
      const access = resolveAdminAccess(user);
      if (!access.isOwner) {
        setSelectedBranchIdState(access.defaultBranchId);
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
        if (data.token) setStoredToken(data.token, rememberMe);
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
        if (data.token) setStoredToken(data.token, rememberMe);
        const access = resolveAdminAccess(data.user);
        setUser(data.user);
        if (access.allowedBranchIds !== null) {
          setSelectedBranchIdState(access.defaultBranchId);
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
      <SessionVerification
        timedOut={sessionTimedOut}
        onRetry={() => setVerifyNonce((n) => n + 1)}
      />
    );
  }

  if (!user) {
    return (
      <AdminLogin
        needsSetup={needsSetup}
        setupName={setupName}
        onSetupNameChange={setSetupName}
        email={email}
        onEmailChange={setEmail}
        password={password}
        onPasswordChange={setPassword}
        rememberMe={rememberMe}
        onRememberMeChange={setRememberMe}
        authError={authError}
        sessionNotice={sessionNotice}
        submitting={submitting}
        onSubmit={handleAuthSubmit}
      />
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

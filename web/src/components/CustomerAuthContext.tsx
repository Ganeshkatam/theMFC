"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getPublicApiBase } from "@/lib/env";
import {
  flushPendingCustomerPushCleanups,
  unregisterCustomerWebPush,
} from "@/lib/pushNotifications";

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}

interface CustomerAuthContextValue {
  customer: CustomerProfile | null;
  loading: boolean;
  csrfToken: string;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string; code?: string }>;
  register: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string; verificationEmailSent?: boolean }>;
  logout: () => Promise<void>;
  authedFetch: (path: string, init?: RequestInit) => Promise<Response>;
}

const CSRF_STORAGE_KEY = "mfc_customer_csrf";
const CustomerAuthContext = createContext<CustomerAuthContextValue | null>(null);

export function useCustomerAuth(): CustomerAuthContextValue {
  const ctx = useContext(CustomerAuthContext);
  if (!ctx) {
    throw new Error("useCustomerAuth must be used within CustomerAuthProvider");
  }
  return ctx;
}

export function CustomerAuthProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [csrfToken, setCsrfToken] = useState("");

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(CSRF_STORAGE_KEY) || "";
      if (saved) setCsrfToken(saved);
    } catch {}
  }, []);

  const persistCsrf = useCallback((token: string) => {
    setCsrfToken(token);
    try {
      if (token) window.sessionStorage.setItem(CSRF_STORAGE_KEY, token);
      else window.sessionStorage.removeItem(CSRF_STORAGE_KEY);
    } catch {}
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/me`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        setCustomer(null);
        persistCsrf("");
        return;
      }
      const data = (await res.json()) as { customer?: CustomerProfile };
      setCustomer(data.customer ?? null);
    } catch {
      setCustomer(null);
    } finally {
      setLoading(false);
    }
  }, [persistCsrf]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await fetch(`${getPublicApiBase()}/customer/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          customer?: CustomerProfile;
          csrfToken?: string;
          error?: string;
          code?: string;
        };
        if (!res.ok) {
          return { ok: false, error: data.error || "Sign in failed.", code: data.code };
        }
        setCustomer(data.customer ?? null);
        if (data.csrfToken) {
          persistCsrf(data.csrfToken);
          // Immediately flush any pending push-token cleanups using the fresh session CSRF token.
          const freshCsrf = data.csrfToken;
          void flushPendingCustomerPushCleanups((path, init = {}) => {
            const headers = new Headers(init.headers);
            headers.set("X-CSRF-Token", freshCsrf);
            return fetch(`${getPublicApiBase()}${path}`, {
              ...init,
              headers,
              credentials: "include",
              cache: "no-store",
            });
          });
        }
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error. Please try again." };
      }
    },
    [persistCsrf]
  );

  const register = useCallback(async (name: string, email: string, password: string) => {
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        verificationEmailSent?: boolean;
      };
      if (!res.ok) {
        return { ok: false, error: data.error || "Registration failed." };
      }
      return { ok: true, verificationEmailSent: data.verificationEmailSent };
    } catch {
      return { ok: false, error: "Network error. Please try again." };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      const headers = new Headers();
      if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
      await unregisterCustomerWebPush((path, init = {}) => {
        const merged = new Headers(init.headers);
        if (csrfToken) merged.set("X-CSRF-Token", csrfToken);
        return fetch(`${getPublicApiBase()}${path}`, {
          ...init,
          headers: merged,
          credentials: "include",
          cache: "no-store",
        });
      });
      await fetch(`${getPublicApiBase()}/customer/auth/logout`, {
        method: "POST",
        headers,
        credentials: "include",
      });
    } catch {}
    setCustomer(null);
    persistCsrf("");
  }, [csrfToken, persistCsrf]);

  const authedFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const method = (init.method || "GET").toUpperCase();
      const headers = new Headers(init.headers);
      if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && csrfToken) {
        headers.set("X-CSRF-Token", csrfToken);
      }
      return fetch(`${getPublicApiBase()}${path}`, {
        ...init,
        headers,
        credentials: "include",
        cache: "no-store",
      });
    },
    [csrfToken]
  );

  return (
    <CustomerAuthContext.Provider
      value={{ customer, loading, csrfToken, refresh, login, register, logout, authedFetch }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
}

"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getPublicApiBase } from "@/lib/env";
import { clearStoredCheckoutIdempotency } from "@/lib/checkoutIdempotency";
import { AUTH_MESSAGES } from "@/lib/authMessages";
import {
  flushPendingCustomerPushCleanups,
  unregisterCustomerWebPush,
} from "@/lib/pushNotifications";

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  phone?: string | null;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string | null;
  dateOfBirth?: string | null;
  gender?: "male" | "female" | "other" | "prefer_not_to_say" | null;
  city?: string | null;
}

export type CustomerProfilePatch = {
  name?: string;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: "male" | "female" | "other" | "prefer_not_to_say" | null;
  city?: string | null;
};

interface CustomerAuthContextValue {
  customer: CustomerProfile | null;
  loading: boolean;
  csrfToken: string;
  refresh: () => Promise<void>;
  clearLocalSession: () => void;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string; code?: string }>;
  register: (
    name: string,
    email: string,
    password: string,
    acceptedTerms?: boolean
  ) => Promise<{
    ok: boolean;
    error?: string;
    status?: number;
    verificationEmailSent?: boolean;
  }>;
  updateProfile: (
    patchOrName: string | CustomerProfilePatch
  ) => Promise<{ ok: boolean; error?: string; customer?: CustomerProfile }>;
  logout: () => Promise<{ ok: boolean; error?: string }>;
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

function readStoredCsrf(): string {
  try {
    const fromLocal = window.localStorage.getItem(CSRF_STORAGE_KEY) || "";
    if (fromLocal) return fromLocal;
    const fromSession = window.sessionStorage.getItem(CSRF_STORAGE_KEY) || "";
    if (fromSession) {
      window.localStorage.setItem(CSRF_STORAGE_KEY, fromSession);
      window.sessionStorage.removeItem(CSRF_STORAGE_KEY);
      return fromSession;
    }
    return "";
  } catch {
    return "";
  }
}

export function CustomerAuthProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [csrfToken, setCsrfToken] = useState("");

  useEffect(() => {
    const saved = readStoredCsrf();
    if (saved) setCsrfToken(saved);

    const onStorage = (e: StorageEvent) => {
      if (e.key === CSRF_STORAGE_KEY) {
        setCsrfToken(e.newValue || "");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const persistCsrf = useCallback((token: string) => {
    setCsrfToken(token);
    try {
      window.sessionStorage.removeItem(CSRF_STORAGE_KEY);
      if (token) window.localStorage.setItem(CSRF_STORAGE_KEY, token);
      else window.localStorage.removeItem(CSRF_STORAGE_KEY);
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
      if (data.customer && !readStoredCsrf()) {
        // Recover missing CSRF token cleanly via Origin-checked rotation endpoint
        // and share it to all open same-origin tabs via localStorage.
        try {
          const csrfRes = await fetch(`${getPublicApiBase()}/customer/auth/refresh-csrf`, {
            method: "POST",
            credentials: "include",
            cache: "no-store",
          });
          if (csrfRes.ok) {
            const csrfData = (await csrfRes.json().catch(() => ({}))) as {
              csrfToken?: string;
            };
            if (csrfData.csrfToken) persistCsrf(csrfData.csrfToken);
          }
        } catch {
          // Keep authenticated read access even if CSRF rotation temporarily fails.
        }
      }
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
          if (res.status === 401) {
            return {
              ok: false,
              error: AUTH_MESSAGES.invalidCredentials,
              code: data.code,
            };
          }
          if (data.code === "EMAIL_NOT_VERIFIED") {
            return {
              ok: false,
              error: AUTH_MESSAGES.unverifiedEmail,
              code: data.code,
            };
          }
          return {
            ok: false,
            error: data.error || AUTH_MESSAGES.invalidCredentials,
            code: data.code,
          };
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
        return { ok: false, error: AUTH_MESSAGES.networkFailure };
      }
    },
    [persistCsrf]
  );

  const register = useCallback(
    async (name: string, email: string, password: string, acceptedTerms = false) => {
    try {
      const res = await fetch(`${getPublicApiBase()}/customer/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          acceptedTerms,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        verificationEmailSent?: boolean;
      };
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          error:
            res.status === 409
              ? AUTH_MESSAGES.duplicateAccount
              : data.error || "Unable to create your account right now.",
        };
      }
      return {
        ok: true,
        status: res.status,
        verificationEmailSent: data.verificationEmailSent,
      };
    } catch {
      return { ok: false, error: AUTH_MESSAGES.networkFailure };
    }
  }, []);

  const clearLocalSession = useCallback(() => {
    setCustomer(null);
    persistCsrf("");
    if (typeof window !== "undefined") {
      clearStoredCheckoutIdempotency(window.sessionStorage);
    }
  }, [persistCsrf]);

  const updateProfile = useCallback(
    async (patchOrName: string | CustomerProfilePatch) => {
      try {
        const payload: CustomerProfilePatch =
          typeof patchOrName === "string"
            ? { name: patchOrName.trim() }
            : {
                ...(patchOrName.name !== undefined ? { name: patchOrName.name.trim() } : {}),
                ...(patchOrName.phone !== undefined ? { phone: patchOrName.phone } : {}),
                ...(patchOrName.dateOfBirth !== undefined
                  ? { dateOfBirth: patchOrName.dateOfBirth }
                  : {}),
                ...(patchOrName.gender !== undefined ? { gender: patchOrName.gender } : {}),
                ...(patchOrName.city !== undefined ? { city: patchOrName.city } : {}),
              };
        const headers = new Headers({ "Content-Type": "application/json" });
        if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
        const res = await fetch(`${getPublicApiBase()}/customer/auth/me`, {
          method: "PATCH",
          headers,
          credentials: "include",
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as {
          customer?: CustomerProfile;
          error?: string;
        };
        if (!res.ok || !data.customer) {
          return { ok: false, error: data.error || "Could not update profile." };
        }
        setCustomer(data.customer);
        return { ok: true, customer: data.customer };
      } catch {
        return { ok: false, error: AUTH_MESSAGES.networkFailure };
      }
    },
    [csrfToken]
  );

  const logout = useCallback(async () => {
    let ok = true;
    let error: string | undefined;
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
      const res = await fetch(`${getPublicApiBase()}/customer/auth/logout`, {
        method: "POST",
        headers,
        credentials: "include",
      });
      if (!res.ok && res.status !== 401) {
        ok = false;
        error = "Signed out on this device, though we couldn't reach MFC to finish closing it.";
      }
    } catch {
      ok = false;
      error = "Signed out on this device, though your connection dropped before finishing.";
    } finally {
      setCustomer(null);
      persistCsrf("");
      if (typeof window !== "undefined") {
        clearStoredCheckoutIdempotency(window.sessionStorage);
      }
    }
    return { ok, error };
  }, [csrfToken, persistCsrf]);

  const authedFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const method = (init.method || "GET").toUpperCase();
      const headers = new Headers(init.headers);
      if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && csrfToken) {
        headers.set("X-CSRF-Token", csrfToken);
      }
      const res = await fetch(`${getPublicApiBase()}${path}`, {
        ...init,
        headers,
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        setCustomer(null);
        persistCsrf("");
      }
      return res;
    },
    [csrfToken, persistCsrf]
  );

  return (
    <CustomerAuthContext.Provider
      value={{
        customer,
        loading,
        csrfToken,
        refresh,
        clearLocalSession,
        login,
        register,
        updateProfile,
        logout,
        authedFetch,
      }}
    >
      {children}
    </CustomerAuthContext.Provider>
  );
}

"use client";

import React, { useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";

const CONSENT_KEY = "mfc_cookie_consent_v1";
const CONSENT_EVENT = "mfc-cookie-consent-sync";

function subscribeConsent(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CONSENT_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CONSENT_EVENT, callback);
  };
}

function getConsentSnapshot(): string {
  try {
    return localStorage.getItem(CONSENT_KEY) ?? "";
  } catch {
    return "essential";
  }
}

function getServerConsentSnapshot(): string {
  return "pending-ssr";
}

export function CookieBanner() {
  const consent = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    getServerConsentSnapshot
  );

  const saveChoice = useCallback((choice: "essential" | "all") => {
    try {
      localStorage.setItem(CONSENT_KEY, choice);
      window.dispatchEvent(new Event(CONSENT_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, []);

  if (consent !== "") return null;

  return (
    <aside
      aria-label="Cookie preferences"
      className="fixed inset-x-4 bottom-20 z-40 mx-auto max-w-2xl rounded-[14px] border border-border-warm bg-white p-4 shadow-lg sm:p-5 lg:bottom-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-parchment text-saffron">
            <Cookie className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-charcoal">
              Cookies &amp; local storage
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-grey">
              We use essential cookies and browser storage to keep you signed in and remember your preferences.{" "}
              <Link
                href="/cookie-policy"
                className="font-semibold text-saffron underline-offset-2 hover:underline"
              >
                Cookie Policy
              </Link>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => saveChoice("essential")}
            className="min-h-[38px] rounded-[10px] border border-border-warm bg-white px-3.5 py-1.5 text-xs font-semibold text-charcoal transition-colors hover:border-saffron hover:text-saffron"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={() => saveChoice("all")}
            className="min-h-[38px] rounded-[10px] bg-saffron px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-saffron-deep"
          >
            Accept All
          </button>
        </div>
      </div>
    </aside>
  );
}

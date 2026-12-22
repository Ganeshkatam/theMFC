"use client";

import React, { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosHint, setIsIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-fatal in private browsing / unsupported contexts
      });
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // Safari iOS standalone flag
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) return;

    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    if (isIos) {
      setIsIosHint(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsIosHint(false);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setIsIosHint(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (dismissed || (!deferredPrompt && !isIosHint)) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-border bg-brand-dark px-4 py-3 text-white shadow-lg">
      <div className="min-w-0">
        <p className="text-xs font-bold">Install MFC Rider App</p>
        <p className="text-[11px] text-border">
          {deferredPrompt
            ? "Add to your home screen for quick full-screen access."
            : "Tap Share → Add to Home Screen to install."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstall()}
            className="inline-flex items-center gap-1 rounded-xl bg-brand px-3 py-2 text-xs font-bold text-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Install
          </button>
        )}
        <button
          type="button"
          aria-label="Dismiss install banner"
          onClick={() => setDismissed(true)}
          className="rounded-lg p-1.5 text-border hover:bg-white/10"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

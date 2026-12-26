"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastAction {
  label: string;
  onClick?: () => void;
  href?: string;
  variant?: "primary" | "link";
}

export interface ToastInput {
  tone?: ToastTone;
  title?: string;
  message: string;
  /** Milliseconds before auto-dismiss. Use 0 for persistent until dismissed. */
  durationMs?: number;
  actions?: ToastAction[];
  /** Optional key to deduplicate/replace an existing toast in place. */
  id?: string;
}

interface ToastItem {
  id: string;
  tone: ToastTone;
  title?: string;
  message: string;
  durationMs: number;
  actions?: ToastAction[];
  createdAt: number;
}

export interface ToastApi {
  show: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  clear: () => void;
  success: (message: string, opts?: Omit<ToastInput, "tone" | "message">) => string;
  error: (message: string, opts?: Omit<ToastInput, "tone" | "message">) => string;
  warning: (message: string, opts?: Omit<ToastInput, "tone" | "message">) => string;
  info: (message: string, opts?: Omit<ToastInput, "tone" | "message">) => string;
}

const MAX_TOASTS = 4;

const DEFAULT_DURATION_MS: Record<ToastTone, number> = {
  success: 4500,
  info: 4500,
  warning: 6000,
  error: 0, // Errors remain visible until dismissed so users never miss them.
};

const TONE_STYLES: Record<
  ToastTone,
  {
    container: string;
    iconClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  success: {
    container: "border-[#15803d]/35 bg-[#1D2B22] text-[#F4FBF6]",
    iconClass: "text-[#6EE7A0]",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-[#DC2626]/45 bg-[#2E1616] text-[#FFF7F7]",
    iconClass: "text-[#FCA5A5]",
    Icon: XCircle,
  },
  warning: {
    container: "border-[#F59E0B]/45 bg-[#2E2112] text-[#FFFBF4]",
    iconClass: "text-[#FCD34D]",
    Icon: AlertTriangle,
  },
  info: {
    container: "border-[#F5A66B]/40 bg-[#2A1810] text-[#FFFBF7]",
    iconClass: "text-[#F5A66B]",
    Icon: Info,
  },
};

export function inferToastTone(message: string): ToastTone {
  const m = String(message || "").toLowerCase();
  if (
    /could not|couldn't|failed|unable|invalid|error|must be|required|denied|not match|not allowed|please select|please enter|offline|timed out|timeout|too many/.test(
      m
    )
  ) {
    return "error";
  }
  if (/only one|warning|expired|already|verify your|unverified|please sign in/.test(m)) {
    return "warning";
  }
  if (
    /saved|updated|added|created|copied|uploaded|removed|deleted|sent|verified|signed out|recorded|handed over|thank you|online|switched|enabled|turned on|published|applied/.test(
      m
    )
  ) {
    return "success";
  }
  return "info";
}

function announceWithAriaNotify(text: string, priority: "normal" | "high") {
  if (typeof document === "undefined") return;
  const doc = document as Document & {
    ariaNotify?: (message: string, options?: { priority?: "normal" | "high" }) => void;
  };
  if (typeof doc.ariaNotify === "function") {
    try {
      doc.ariaNotify(text, { priority });
    } catch {
      // Fallback live regions still announce reliably.
    }
  }
}

const ToastContext = createContext<ToastApi | null>(null);

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const [paused, setPaused] = useState(false);
  const style = TONE_STYLES[item.tone];
  const Icon = style.Icon;

  useEffect(() => {
    if (item.durationMs <= 0 || paused) return;
    const timer = window.setTimeout(() => {
      onDismiss(item.id);
    }, item.durationMs);
    return () => window.clearTimeout(timer);
  }, [item.createdAt, item.durationMs, item.id, onDismiss, paused]);

  return (
    <div
      data-toast-tone={item.tone}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      className={`pointer-events-auto flex w-full items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-[0_18px_42px_rgba(24,24,27,0.34)] transition-all duration-200 motion-reduce:transition-none ${style.container}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {item.title && (
            <p className="truncate text-sm font-bold leading-snug">{item.title}</p>
          )}
          <p
            className={`break-words leading-snug ${
              item.title ? "mt-0.5 text-[12px] opacity-90" : "text-[13px] font-medium"
            }`}
          >
            {item.message}
          </p>
          {item.actions && item.actions.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              {item.actions.map((action) =>
                action.href ? (
                  <Link
                    key={action.label}
                    href={action.href}
                    onClick={() => {
                      action.onClick?.();
                      onDismiss(item.id);
                    }}
                    className={
                      action.variant === "primary"
                        ? "inline-flex min-h-[28px] items-center rounded-lg bg-[#C84E10] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#A93F0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        : "inline-flex min-h-[28px] items-center text-[11px] font-bold uppercase tracking-wide text-[#F5A66B] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5A66B]"
                    }
                  >
                    {action.label}
                  </Link>
                ) : (
                  <button
                    key={action.label}
                    type="button"
                    onClick={() => {
                      action.onClick?.();
                      onDismiss(item.id);
                    }}
                    className={
                      action.variant === "primary"
                        ? "inline-flex min-h-[28px] items-center rounded-lg bg-[#C84E10] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#A93F0A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        : "inline-flex min-h-[28px] items-center text-[11px] font-bold uppercase tracking-wide text-[#F5A66B] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5A66B]"
                    }
                  >
                    {action.label}
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="-mr-1 -mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({
  children,
  positionClassName = "bottom-20 left-4 right-4 sm:bottom-6 sm:left-auto sm:right-6 sm:w-full sm:max-w-sm",
}: {
  children: React.ReactNode;
  positionClassName?: string;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [politeAnnouncement, setPoliteAnnouncement] = useState("");
  const [assertiveAnnouncement, setAssertiveAnnouncement] = useState("");
  const counterRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clear = useCallback(() => {
    setToasts([]);
  }, []);

  const show = useCallback((input: ToastInput) => {
    const cleanMessage = String(input.message || "").trim();
    if (!cleanMessage) return "";
    const tone: ToastTone = input.tone ?? inferToastTone(cleanMessage);
    const durationMs =
      input.durationMs !== undefined ? input.durationMs : DEFAULT_DURATION_MS[tone];
    const now = Date.now();
    const id = input.id || `toast-${now}-${(counterRef.current += 1)}`;

    setToasts((prev) => {
      const existingIdx = prev.findIndex(
        (t) =>
          (input.id && t.id === input.id) ||
          (t.tone === tone && t.message === cleanMessage && t.title === input.title)
      );
      const nextItem: ToastItem = {
        id: existingIdx >= 0 ? prev[existingIdx].id : id,
        tone,
        title: input.title,
        message: cleanMessage,
        durationMs,
        actions: input.actions,
        createdAt: now,
      };
      if (existingIdx >= 0) {
        const copy = prev.slice();
        copy.splice(existingIdx, 1);
        return [...copy, nextItem].slice(-MAX_TOASTS);
      }
      return [...prev, nextItem].slice(-MAX_TOASTS);
    });

    const announcementText = [
      input.title,
      cleanMessage,
      input.actions && input.actions.length > 0 ? "Actions available" : "",
    ]
      .filter(Boolean)
      .join(". ");

    const hasAriaNotify =
      typeof document !== "undefined" &&
      typeof (document as Document & { ariaNotify?: unknown }).ariaNotify === "function";

    if (tone === "error") {
      announceWithAriaNotify(announcementText, "high");
      if (!hasAriaNotify) {
        setAssertiveAnnouncement("");
        window.requestAnimationFrame(() => setAssertiveAnnouncement(announcementText));
      }
    } else {
      announceWithAriaNotify(announcementText, "normal");
      if (!hasAriaNotify) {
        setPoliteAnnouncement("");
        window.requestAnimationFrame(() => setPoliteAnnouncement(announcementText));
      }
    }

    return id;
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      clear,
      success: (message, opts) => show({ ...opts, tone: "success", message }),
      error: (message, opts) => show({ ...opts, tone: "error", message }),
      warning: (message, opts) => show({ ...opts, tone: "warning", message }),
      info: (message, opts) => show({ ...opts, tone: "info", message }),
    }),
    [clear, dismiss, show]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      {/* Centralized screen-reader live regions (fallback when ariaNotify is unavailable) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {politeAnnouncement}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {assertiveAnnouncement}
      </div>

      {/* Consistent notification region */}
      <div
        role="region"
        aria-label="Notifications"
        className={`pointer-events-none fixed z-[120] flex flex-col gap-2.5 ${positionClassName}`}
      >
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

const NOOP_TOAST: ToastApi = {
  show: () => "",
  dismiss: () => {},
  clear: () => {},
  success: () => "",
  error: () => "",
  warning: () => "",
  info: () => "",
};

export function useToast(): ToastApi {
  return useContext(ToastContext) ?? NOOP_TOAST;
}

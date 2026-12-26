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
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastInput {
  tone?: ToastTone;
  message: string;
  durationMs?: number;
  id?: string;
}

interface ToastItem {
  id: string;
  tone: ToastTone;
  message: string;
  durationMs: number;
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

const MAX_TOASTS = 3;

const DEFAULT_DURATION_MS: Record<ToastTone, number> = {
  success: 4000,
  info: 4000,
  warning: 5500,
  error: 0,
};

const TONE_STYLES: Record<
  ToastTone,
  { container: string; iconClass: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    container: "border-[#15803d]/40 bg-[#1B2B22] text-[#F4FBF6]",
    iconClass: "text-[#6EE7A0]",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-[#dc2626]/45 bg-[#2E1616] text-[#FFF7F7]",
    iconClass: "text-[#FCA5A5]",
    Icon: XCircle,
  },
  warning: {
    container: "border-[#f59e0b]/45 bg-[#2E2112] text-[#FFFBF4]",
    iconClass: "text-[#FCD34D]",
    Icon: AlertTriangle,
  },
  info: {
    container: "border-[#fed7aa]/40 bg-[#2A1810] text-[#FFF7ED]",
    iconClass: "text-[#FDBA74]",
    Icon: Info,
  },
};

export function inferToastTone(message: string): ToastTone {
  const m = String(message || "").toLowerCase();
  if (
    /could not|couldn't|failed|unable|invalid|error|must be|required|denied|enter the|reconnect|offline/.test(
      m
    )
  ) {
    return "error";
  }
  if (/warning|expired|already/.test(m)) return "warning";
  if (/now online|recorded|completed|accepted|picked up|delivered|signed in|signed out|saved/.test(m)) {
    return "success";
  }
  return "info";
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
    const timer = window.setTimeout(() => onDismiss(item.id), item.durationMs);
    return () => window.clearTimeout(timer);
  }, [item.createdAt, item.durationMs, item.id, onDismiss, paused]);

  return (
    <div
      data-toast-tone={item.tone}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
      className={`pointer-events-auto flex w-full items-start justify-between gap-2.5 rounded-2xl border px-3.5 py-3 text-xs shadow-[0_14px_32px_rgba(28,25,23,0.34)] transition-all duration-200 motion-reduce:transition-none ${style.container}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconClass}`} aria-hidden="true" />
        <p className="break-words font-semibold leading-snug">{item.message}</p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="-mr-1 -mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/75 active:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [politeAnnouncement, setPoliteAnnouncement] = useState("");
  const [assertiveAnnouncement, setAssertiveAnnouncement] = useState("");
  const counterRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clear = useCallback(() => setToasts([]), []);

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
        (t) => (input.id && t.id === input.id) || (t.tone === tone && t.message === cleanMessage)
      );
      const nextItem: ToastItem = {
        id: existingIdx >= 0 ? prev[existingIdx].id : id,
        tone,
        message: cleanMessage,
        durationMs,
        createdAt: now,
      };
      if (existingIdx >= 0) {
        const copy = prev.slice();
        copy.splice(existingIdx, 1);
        return [...copy, nextItem].slice(-MAX_TOASTS);
      }
      return [...prev, nextItem].slice(-MAX_TOASTS);
    });

    if (tone === "error") {
      setAssertiveAnnouncement("");
      window.requestAnimationFrame(() => setAssertiveAnnouncement(cleanMessage));
    } else {
      setPoliteAnnouncement("");
      window.requestAnimationFrame(() => setPoliteAnnouncement(cleanMessage));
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
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {politeAnnouncement}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {assertiveAnnouncement}
      </div>
      <div
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-20 left-4 right-4 z-[120] mx-auto flex max-w-md flex-col gap-2"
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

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
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastInput {
  tone?: ToastTone;
  title?: string;
  message: string;
  durationMs?: number;
  id?: string;
}

interface ToastItem {
  id: string;
  tone: ToastTone;
  title?: string;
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

const MAX_TOASTS = 4;

const DEFAULT_DURATION_MS: Record<ToastTone, number> = {
  success: 4500,
  info: 4500,
  warning: 6000,
  error: 0,
};

const TONE_STYLES: Record<
  ToastTone,
  { container: string; iconClass: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    container: "border-[#24834a]/30 bg-[#1B2B22] text-[#F4FBF6]",
    iconClass: "text-[#6EE7A0]",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-[#b42332]/45 bg-[#2E1618] text-[#FFF7F8]",
    iconClass: "text-[#FCA5A5]",
    Icon: XCircle,
  },
  warning: {
    container: "border-[#b36a16]/45 bg-[#2E2212] text-[#FFFBF4]",
    iconClass: "text-[#FCD34D]",
    Icon: AlertTriangle,
  },
  info: {
    container: "border-[#F05A0A]/40 bg-[#20232B] text-white",
    iconClass: "text-[#E5B3BE]",
    Icon: Info,
  },
};

export function inferToastTone(message: string): ToastTone {
  const m = String(message || "").toLowerCase();
  if (
    /could not|couldn't|failed|unable|invalid|error|must be|required|denied|not match|select at least|select an eligible|enter the|offline|timed out|timeout|too many/.test(
      m
    )
  ) {
    return "error";
  }
  if (/only one|warning|expired|already|suspended|revoked/.test(m)) {
    return "warning";
  }
  if (
    /saved|updated|added|created|copied|uploaded|removed|deleted|sent|verified|signed out|recorded|handed over|moved to|marked|activated|hidden|set to/.test(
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
      // Live region fallback handles announcement.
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
  const cardRef = useRef<HTMLDivElement>(null);
  const style = TONE_STYLES[item.tone];
  const Icon = style.Icon;

  useGSAP(
    () => {
      const el = cardRef.current;
      if (!el) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          el,
          { autoAlpha: 0, y: 18, scale: 0.96 },
          {
            autoAlpha: 1,
            y: 0,
            scale: 1,
            duration: 0.28,
            ease: "back.out(1.6)",
            clearProps: "transform,visibility",
          }
        );
      });
      return () => mm.revert();
    },
    { scope: cardRef }
  );

  useEffect(() => {
    if (item.durationMs <= 0 || paused) return;
    const timer = window.setTimeout(() => onDismiss(item.id), item.durationMs);
    return () => window.clearTimeout(timer);
  }, [item.createdAt, item.durationMs, item.id, onDismiss, paused]);

  return (
    <div
      ref={cardRef}
      data-toast-tone={item.tone}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false);
      }}
      className={`pointer-events-auto flex w-full items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-[0_14px_34px_rgba(32,28,29,0.28)] transition-all duration-200 motion-reduce:transition-none ${style.container}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconClass}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {item.title && (
            <p className="truncate text-xs font-semibold leading-snug">{item.title}</p>
          )}
          <p className="break-words text-xs font-medium leading-snug opacity-95">
            {item.message}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="-mr-1 -mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white"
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
        createdAt: now,
      };
      if (existingIdx >= 0) {
        const copy = prev.slice();
        copy.splice(existingIdx, 1);
        return [...copy, nextItem].slice(-MAX_TOASTS);
      }
      return [...prev, nextItem].slice(-MAX_TOASTS);
    });

    const announcementText = [input.title, cleanMessage].filter(Boolean).join(". ");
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
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {politeAnnouncement}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {assertiveAnnouncement}
      </div>
      <div
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-5 left-4 right-4 z-[120] flex flex-col gap-2.5 sm:left-auto sm:right-5 sm:w-full sm:max-w-sm"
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

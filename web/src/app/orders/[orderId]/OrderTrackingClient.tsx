"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bike,
  Check,
  ChefHat,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  ListOrdered,
  MapPin,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Star,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { inferToastTone, useToast } from "@/components/feedback/ToastProvider";
import { getPublicApiBase } from "@/lib/env";
import type { OrderRecord } from "@/lib/api/schemas";
import {
  buildOrderCallout,
  buildOrderProgressSteps,
  formatFriendlyFulfillmentLabel,
  formatFulfillmentLabel,
  formatLastUpdatedLabel,
  formatOrderDateTime,
  formatPaymentStatusLabel,
  getDisplayStatusCode,
  getStatusPillTone,
  isTerminalStatus,
  resolveOrderPollDelayMs,
  type OrderProgressStep,
  type OrderTrackingSnapshot,
} from "@/lib/orderProgress";
import {
  OrderDishThumbnail,
  type OrderMenuLookupItem,
} from "../OrderDetailPanel";
import { LiveDeliveryMap } from "./LiveDeliveryMap";

interface OrderTrackingClientProps {
  initialOrder: OrderRecord;
  initialRedacted: boolean;
  initialTracking?: TrackingProjection | null;
  menuItems?: OrderMenuLookupItem[];
}

interface TrackingProjection extends OrderTrackingSnapshot {
  verificationCode?: string | null;
  verificationCodeExpiresAt?: string | null;
}

const FOCUS_POLL_THROTTLE_MS = 1_500;
let lastCopyAnnouncement = "";

function legacyCopyText(text: string): boolean {
  const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = Object.assign(document.createElement("textarea"), { value: text });
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    prev?.focus({ preventScroll: true });
  }
}

function CopyOrderRefButton({
  orderId,
  compact = false,
}: {
  orderId: string;
  compact?: boolean;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const [announcement, setAnnouncement] = useState("");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(orderId);
        ok = true;
      } else {
        ok = legacyCopyText(orderId);
      }
    } catch {
      ok = legacyCopyText(orderId);
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    let message = ok ? "Copied" : "Copy failed";
    if (message === lastCopyAnnouncement) {
      message += "\u00A0";
    }
    lastCopyAnnouncement = message;

    setState(ok ? "copied" : "failed");
    setAnnouncement("");
    window.requestAnimationFrame(() => setAnnouncement(message));

    timerRef.current = window.setTimeout(() => {
      setState("idle");
      setAnnouncement("");
      timerRef.current = null;
    }, 2000);
  };

  return (
    <span className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={`Copy order reference ${orderId}`}
        data-copied={state === "copied" ? "" : undefined}
        data-failed={state === "failed" ? "" : undefined}
        className={`inline-flex items-center justify-center rounded-lg border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron ${
          compact
            ? "min-h-[36px] min-w-[36px]"
            : "min-h-[36px] min-w-[36px] sm:min-h-[32px] sm:min-w-[32px]"
        } ${
          state === "copied"
            ? "border-[#A7DFB9] bg-[#E6F4EA] text-[#14532D]"
            : state === "failed"
              ? "border-[#F5C2C7] bg-[#FEECEC] text-[#991B1B]"
              : "border-[#F1D5BE] bg-[#FFF7EF] text-saffron hover:bg-[#FFECDA]"
        }`}
      >
        {state === "copied" ? (
          <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        )}
      </button>
      <span
        role="status"
        data-visible={state !== "idle" ? "true" : "false"}
        className={`mfc-copy-tip absolute left-1/2 top-full z-20 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold shadow-sm ${
          state === "failed"
            ? "bg-[#991B1B] text-white"
            : "bg-[#18181B] text-white"
        }`}
      >
        {announcement}
      </span>
    </span>
  );
}

function StepIcon({
  step,
  fulfillment,
  sizeClass = "h-4 w-4",
}: {
  step: OrderProgressStep;
  fulfillment: string;
  sizeClass?: string;
}) {
  if (step.state === "cancelled") {
    return <X className={`${sizeClass} text-white`} strokeWidth={2.75} aria-hidden="true" />;
  }
  if (step.key === "placed") {
    return step.state === "completed" ? (
      <ShoppingCart className={`${sizeClass} text-white`} strokeWidth={2.2} aria-hidden="true" />
    ) : (
      <ShoppingCart className={`${sizeClass} text-[#9E8B7B]`} strokeWidth={2} aria-hidden="true" />
    );
  }
  if (step.key === "confirmed") {
    return step.state === "completed" || step.state === "current" ? (
      <Check className={`${sizeClass} text-white`} strokeWidth={2.75} aria-hidden="true" />
    ) : (
      <Check className={`${sizeClass} text-[#9E8B7B]`} strokeWidth={2.2} aria-hidden="true" />
    );
  }
  if (step.key === "preparing") {
    return step.state === "completed" || step.state === "current" ? (
      <ChefHat className={`${sizeClass} text-white`} strokeWidth={2.1} aria-hidden="true" />
    ) : (
      <ChefHat className={`${sizeClass} text-[#9E8B7B]`} strokeWidth={2} aria-hidden="true" />
    );
  }
  if (step.key === "stage4") {
    if (fulfillment === "delivery") {
      return step.state === "completed" || step.state === "current" ? (
        <Bike className={`${sizeClass} text-white`} strokeWidth={2.1} aria-hidden="true" />
      ) : (
        <Bike className={`${sizeClass} text-[#9E8B7B]`} strokeWidth={2} aria-hidden="true" />
      );
    }
    return step.state === "completed" || step.state === "current" ? (
      <PackageCheck className={`${sizeClass} text-white`} strokeWidth={2.1} aria-hidden="true" />
    ) : (
      <PackageCheck className={`${sizeClass} text-[#9E8B7B]`} strokeWidth={2} aria-hidden="true" />
    );
  }
  return step.state === "completed" || step.state === "current" ? (
    <Check className={`${sizeClass} text-white`} strokeWidth={2.75} aria-hidden="true" />
  ) : (
    <Check className={`${sizeClass} text-[#9E8B7B]`} strokeWidth={2.2} aria-hidden="true" />
  );
}

function getStepCircleClass(step: OrderProgressStep): string {
  if (step.state === "completed") {
    return "border-[#1D8748] bg-[#1D8748] shadow-[0_2px_8px_rgba(29,135,72,0.25)]";
  }
  if (step.state === "current") {
    return "border-saffron bg-saffron ring-4 ring-saffron/15 shadow-[0_2px_10px_rgba(234,88,12,0.28)]";
  }
  if (step.state === "cancelled") {
    return "border-[#C82333] bg-[#C82333] ring-4 ring-[#C82333]/15";
  }
  return "border-[#DDD0C3] bg-white";
}

function StatusPill({
  tone,
  label,
  compact = false,
}: {
  tone: "ongoing" | "delivered" | "cancelled";
  label: string;
  compact?: boolean;
}) {
  const styles =
    tone === "delivered"
      ? "border-[#1D8748] bg-[#1D8748] text-white"
      : tone === "cancelled"
        ? "border-[#C82333] bg-[#C82333] text-white"
        : "border-[#F4D3BA] bg-[#FFF1E6] text-[#9A3412]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-bold leading-none transition-colors ${
        compact ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs"
      } ${styles}`}
    >
      {tone === "delivered" ? (
        <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.75} aria-hidden="true" />
      ) : tone === "cancelled" ? (
        <X className="h-3.5 w-3.5 shrink-0" strokeWidth={2.75} aria-hidden="true" />
      ) : (
        <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
      )}
      <span>{label}</span>
    </span>
  );
}

function TrackingProgressStepper({
  steps,
  fulfillment,
}: {
  steps: OrderProgressStep[];
  fulfillment: string;
}) {
  const lastIdx = steps.length - 1;
  const allCompleted = steps.length > 0 && steps.every((s) => s.state === "completed");
  const isCancelled = steps.some((s) => s.state === "cancelled");

  return (
    <div className="rounded-2xl border border-[#EFE3D7] bg-white px-4 py-5 sm:px-6 sm:py-6">
      {/* Horizontal stepper on tablet & desktop (768px+) */}
      <ol
        aria-label="Order progress"
        className="hidden w-full items-start justify-between md:flex"
      >
        {steps.map((step, idx) => {
          const isLast = idx === lastIdx;
          const leftFilled =
            step.state === "completed" ||
            step.state === "current" ||
            step.state === "cancelled";
          const rightFilled = step.state === "completed";
          const isFinalHighlight = allCompleted && isLast;

          return (
            <li key={step.key} className="flex min-w-0 flex-1 flex-col items-center">
              <div className="flex w-full items-center">
                <div
                  aria-hidden="true"
                  className={`relative h-[3px] flex-1 overflow-hidden ${
                    idx === 0 ? "bg-transparent" : "bg-[#E9DDD0]"
                  }`}
                >
                  {idx !== 0 && (
                    <span
                      className={`mfc-track-line-x absolute inset-0 block ${
                        step.state === "cancelled" ? "bg-[#E06C75]" : "bg-[#1D8748]"
                      }`}
                      style={{ transform: `scaleX(${leftFilled ? 1 : 0})` }}
                    />
                  )}
                </div>

                <span
                  className={`mfc-track-step-dot flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 ${getStepCircleClass(
                    step
                  )} ${isFinalHighlight ? "ring-4 ring-[#1D8748]/20" : ""}`}
                >
                  <StepIcon step={step} fulfillment={fulfillment} sizeClass="h-[18px] w-[18px]" />
                </span>

                <div
                  aria-hidden="true"
                  className={`relative h-[3px] flex-1 overflow-hidden ${
                    isLast ? "bg-transparent" : "bg-[#E9DDD0]"
                  }`}
                >
                  {!isLast && (
                    <span
                      className="mfc-track-line-x absolute inset-0 block bg-[#1D8748]"
                      style={{ transform: `scaleX(${rightFilled ? 1 : 0})` }}
                    />
                  )}
                </div>
              </div>

              <p
                className={`mt-2.5 text-center text-[13px] leading-tight ${
                  step.state === "current"
                    ? "font-bold text-saffron"
                    : step.state === "cancelled"
                      ? "font-bold text-[#991B1B]"
                      : step.state === "completed"
                        ? "font-bold text-charcoal"
                        : "font-medium text-grey"
                }`}
              >
                {step.label}
              </p>
              {step.timestamp ? (
                <p className="mt-0.5 text-center text-xs tabular-nums text-grey">
                  {step.timestamp}
                </p>
              ) : isCancelled && idx === 0 ? null : (
                <p className="mt-0.5 text-center text-xs text-transparent select-none" aria-hidden="true">
                  —
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {/* Vertical stepper on mobile (320–767px) */}
      <ol aria-label="Order progress" className="space-y-0 md:hidden">
        {steps.map((step, idx) => {
          const isLast = idx === lastIdx;
          const connectorFilled = step.state === "completed";
          return (
            <li key={step.key} className="flex items-stretch gap-3.5">
              <div className="flex flex-col items-center">
                <span
                  className={`mfc-track-step-dot flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${getStepCircleClass(
                    step
                  )}`}
                >
                  <StepIcon step={step} fulfillment={fulfillment} sizeClass="h-4 w-4" />
                </span>
                {!isLast && (
                  <div
                    aria-hidden="true"
                    className="relative my-1 min-h-[20px] w-[3px] flex-1 overflow-hidden rounded-full bg-[#E9DDD0]"
                  >
                    <span
                      className={`mfc-track-line-y absolute inset-0 block rounded-full ${
                        steps[idx + 1]?.state === "cancelled"
                          ? "bg-[#E06C75]"
                          : "bg-[#1D8748]"
                      }`}
                      style={{ transform: `scaleY(${connectorFilled ? 1 : 0})` }}
                    />
                  </div>
                )}
              </div>
              <div className={`min-w-0 flex-1 pt-1 ${isLast ? "pb-0.5" : "pb-3.5"}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <p
                    className={`text-sm leading-tight ${
                      step.state === "current"
                        ? "font-bold text-saffron"
                        : step.state === "cancelled"
                          ? "font-bold text-[#991B1B]"
                          : step.state === "completed"
                            ? "font-semibold text-charcoal"
                            : "font-medium text-grey"
                    }`}
                  >
                    {step.label}
                  </p>
                  {step.state === "current" && (
                    <span className="shrink-0 rounded-full bg-[#FFF1E6] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#C2410C]">
                      Now
                    </span>
                  )}
                </div>
                {step.state === "current" && step.timestamp && (
                  <p className="mt-0.5 text-xs tabular-nums text-grey">{step.timestamp}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function OrderTrackingClient({
  initialOrder,
  initialRedacted,
  initialTracking = null,
  menuItems = [],
}: OrderTrackingClientProps) {
  const toast = useToast();
  const [order, setOrder] = useState<OrderRecord>(initialOrder);
  const [redacted, setRedacted] = useState<boolean>(initialRedacted);
  const [tracking, setTracking] = useState<TrackingProjection | null>(initialTracking);
  const [verifyCode, setVerifyCode] = useState("");
  const [pollWarning, setPollWarning] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [pollErrorCount, setPollErrorCount] = useState(0);
  const [isTerminal, setIsTerminal] = useState<boolean>(() =>
    isTerminalStatus(initialOrder.status, initialTracking)
  );
  const [existingReview, setExistingReview] = useState<{
    id: string;
    reviewerName: string;
    rating: number;
    comment: string | null;
    createdAt: string;
  } | null>(null);
  const [canReview, setCanReview] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewMsg, setReviewMsgRaw] = useState("");

  const menuMap = useMemo(() => {
    const map = new Map<string, OrderMenuLookupItem>();
    for (const item of menuItems) {
      map.set(item.id, item);
    }
    return map;
  }, [menuItems]);

  const setReviewMsg = (msg: string) => {
    const tone = msg ? inferToastTone(msg) : "info";
    if (tone === "success") {
      setReviewMsgRaw("");
      toast.success(msg);
    } else {
      setReviewMsgRaw(msg);
    }
  };

  // Refs shared between the polling effect and manual refresh handler
  const orderIdRef = useRef(initialOrder.id);
  const latestOrderStatusRef = useRef(initialOrder.status);
  const latestTrackingRef = useRef<TrackingProjection | null>(initialTracking);
  const tokenRef = useRef("");
  const terminalRef = useRef(isTerminalStatus(initialOrder.status, initialTracking));
  const reviewLoadedForTerminalRef = useRef(false);
  const errorCountRef = useRef(0);
  const inFlightRef = useRef(false);
  const lastFetchAtRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);

  const clearPollTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const runPollRef = useRef<
    (options?: { includeReview?: boolean; manual?: boolean }) => Promise<void>
  >(async () => {});

  const scheduleNextPoll = useCallback(() => {
    clearPollTimer();
    if (unmountedRef.current || terminalRef.current) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    const delayMs = resolveOrderPollDelayMs({
      status: latestOrderStatusRef.current,
      tracking: latestTrackingRef.current,
      errorCount: errorCountRef.current,
    });
    if (delayMs === null) return;
    timerRef.current = window.setTimeout(() => {
      void runPollRef.current({ includeReview: false, manual: false });
    }, delayMs);
  }, [clearPollTimer]);

  const runPoll = useCallback(
    async ({
      includeReview = false,
      manual = false,
    }: { includeReview?: boolean; manual?: boolean } = {}) => {
      if (unmountedRef.current) return;
      if (inFlightRef.current && !manual) return;

      clearPollTimer();
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      inFlightRef.current = true;
      lastFetchAtRef.current = Date.now();
      if (manual) {
        errorCountRef.current = 0;
        setRefreshing(true);
      }

      const headers: Record<string, string> = {};
      if (tokenRef.current) headers["X-Order-Token"] = tokenRef.current;
      const base = `${getPublicApiBase()}/orders/${encodeURIComponent(orderIdRef.current)}`;

      const fetchReview = async () => {
        try {
          const revRes = await fetch(`${base}/review`, {
            headers,
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          });
          if (!unmountedRef.current && !controller.signal.aborted && revRes.ok) {
            const data = (await revRes.json()) as {
              review?: typeof existingReview;
              canReview?: boolean;
            };
            setExistingReview(data.review ?? null);
            setCanReview(Boolean(data.canReview));
          }
        } catch {
          // Review refresh is non-blocking for live order status
        }
      };

      try {
        const requests: [Promise<Response>, Promise<Response>] = [
          fetch(base, {
            headers,
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          }),
          fetch(`${base}/tracking`, {
            headers,
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          }),
        ];
        const reviewPromise = includeReview ? fetchReview() : null;
        const [ordRes, trkRes] = await Promise.all(requests);
        if (controller.signal.aborted || unmountedRef.current) return;

        let nextOrder: OrderRecord | null = null;
        let nextTracking: TrackingProjection | null = null;
        let anyOk = false;

        if (ordRes.ok) {
          anyOk = true;
          const data = (await ordRes.json()) as {
            order?: OrderRecord;
            redacted?: boolean;
          };
          if (data.order) {
            nextOrder = data.order;
            latestOrderStatusRef.current = data.order.status;
            setOrder(data.order);
            setRedacted(Boolean(data.redacted));
          }
        }
        if (trkRes.ok) {
          anyOk = true;
          const data = (await trkRes.json()) as {
            tracking?: TrackingProjection;
          };
          if (data.tracking) {
            nextTracking = data.tracking;
            latestTrackingRef.current = data.tracking;
            setTracking(data.tracking);
            if (isTerminalStatus(nextOrder?.status ?? latestOrderStatusRef.current, data.tracking)) {
              setVerifyCode("");
            } else if (data.tracking.verificationCode) {
              setVerifyCode(data.tracking.verificationCode);
            }
          }
        }

        if (!anyOk) {
          throw new Error("Order status endpoints unavailable");
        }

        errorCountRef.current = 0;
        setPollErrorCount(0);
        setPollWarning("");
        const now = Date.now();
        setLastUpdatedAt(now);
        setNowMs(now);

        const nowTerminal = isTerminalStatus(
          nextOrder?.status ?? latestOrderStatusRef.current,
          nextTracking ?? latestTrackingRef.current
        );
        const transitionedToTerminal = !terminalRef.current && nowTerminal;
        terminalRef.current = nowTerminal;
        setIsTerminal(nowTerminal);

        if (nowTerminal) {
          setVerifyCode("");
          clearPollTimer();
          if (transitionedToTerminal && !includeReview && !reviewLoadedForTerminalRef.current) {
            reviewLoadedForTerminalRef.current = true;
            await fetchReview();
          } else if (includeReview) {
            reviewLoadedForTerminalRef.current = true;
          }
        }
        if (reviewPromise) {
          await reviewPromise;
        }
      } catch (err) {
        if (controller.signal.aborted || unmountedRef.current) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        errorCountRef.current += 1;
        setPollErrorCount(errorCountRef.current);
        setPollWarning(
          "Live updates are temporarily paused. Retrying automatically."
        );
      } finally {
        if (abortRef.current === controller) {
          inFlightRef.current = false;
          abortRef.current = null;
        }
        if (!unmountedRef.current) {
          if (manual) setRefreshing(false);
          scheduleNextPoll();
        }
      }
    },
    [clearPollTimer, scheduleNextPoll]
  );

  useEffect(() => {
    runPollRef.current = runPoll;
  }, [runPoll]);

  useEffect(() => {
    unmountedRef.current = false;
    orderIdRef.current = initialOrder.id;
    latestOrderStatusRef.current = initialOrder.status;
    latestTrackingRef.current = initialTracking;
    terminalRef.current = isTerminalStatus(initialOrder.status, initialTracking);
    reviewLoadedForTerminalRef.current = false;
    errorCountRef.current = 0;

    let token = "";
    try {
      token = window.sessionStorage.getItem(`mfc_order_token_${initialOrder.id}`) || "";
    } catch {
      token = "";
    }
    tokenRef.current = token;

    void runPollRef.current({ includeReview: true, manual: false });

    const triggerImmediateWakePoll = () => {
      if (unmountedRef.current || terminalRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        clearPollTimer();
        return;
      }
      if (Date.now() - lastFetchAtRef.current < FOCUS_POLL_THROTTLE_MS) {
        scheduleNextPoll();
        return;
      }
      void runPollRef.current({ includeReview: false, manual: false });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerImmediateWakePoll();
      } else {
        clearPollTimer();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", triggerImmediateWakePoll);
    window.addEventListener("online", triggerImmediateWakePoll);

    return () => {
      unmountedRef.current = true;
      clearPollTimer();
      abortRef.current?.abort();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", triggerImmediateWakePoll);
      window.removeEventListener("online", triggerImmediateWakePoll);
    };
  }, [initialOrder.id, initialOrder.status, initialTracking, clearPollTimer, scheduleNextPoll]);

  useEffect(() => {
    if (!lastUpdatedAt || isTerminal) return;
    const tickId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        setNowMs(Date.now());
      }
    }, 5_000);
    return () => window.clearInterval(tickId);
  }, [lastUpdatedAt, isTerminal]);

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewMsg("");
    setReviewBusy(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (tokenRef.current) {
        headers["X-Order-Token"] = tokenRef.current;
      } else {
        try {
          const csrf =
            window.localStorage.getItem("mfc_customer_csrf") ||
            window.sessionStorage.getItem("mfc_customer_csrf") ||
            "";
          if (csrf) headers["X-CSRF-Token"] = csrf;
        } catch {}
      }
      const res = await fetch(
        `${getPublicApiBase()}/orders/${encodeURIComponent(order.id)}/review`,
        {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify({
            rating: reviewRating,
            comment: reviewComment.trim() || null,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        review?: typeof existingReview;
        error?: string;
      };
      if (!res.ok || !data.review) {
        setReviewMsg(data.error || "Could not submit review.");
        return;
      }
      setExistingReview(data.review);
      setCanReview(false);
      setReviewMsg("Thank you! Your verified review has been published.");
    } catch {
      setReviewMsg("Couldn't connect right now. Please try again.");
    } finally {
      setReviewBusy(false);
    }
  };

  const scrollToReview = () => {
    const el = document.getElementById("order-review");
    if (!el) return;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
  };

  const displayCode = getDisplayStatusCode(order, tracking);
  const pillTone = getStatusPillTone(displayCode);
  const badgeLabel = formatFriendlyFulfillmentLabel(displayCode, order.fulfillment);
  const callout = buildOrderCallout(order, tracking);
  const progressSteps = buildOrderProgressSteps(order, tracking);
  const lastUpdatedLabel = formatLastUpdatedLabel(lastUpdatedAt, nowMs);
  const placedDateLabel = formatOrderDateTime(order.createdAt);

  const subtotal = order.originalSubtotalInr ?? order.knownSubtotal;
  const discount = order.discountAmountInr ?? 0;
  const payable =
    order.payableTotalInr !== undefined && order.payableTotalInr !== null
      ? order.payableTotalInr
      : Math.max(0, order.knownSubtotal - discount);
  const hasKnownPayable = payable > 0 || !order.hasUnlistedRates;
  const totalDisplay = hasKnownPayable
    ? `₹${payable}${order.hasUnlistedRates ? "+" : ""}`
    : "In-store rates";

  const paymentMethodShort =
    order.paymentMethod === "cod"
      ? "COD"
      : order.paymentMethod === "pay_at_counter"
        ? "Counter"
        : order.fulfillment === "delivery"
          ? "COD"
          : "Counter";
  const paymentMethodLabel =
    order.paymentMethod === "cod"
      ? "Cash on Delivery (COD)"
      : order.paymentMethod === "pay_at_counter"
        ? "Pay at Counter"
        : order.fulfillment === "delivery"
          ? "Cash on Delivery (COD)"
          : "Pay at Counter";
  const paymentStatusLabel = formatPaymentStatusLabel(order.paymentStatus) || "Unpaid";
  const isPaid = order.paymentStatus?.toLowerCase() === "paid";
  const rejectionReason = order.rejectionReason || tracking?.rejectionReason || "";
  const riderFirstName = tracking?.delivery?.rider?.firstName?.trim() || "";
  const showRiderCard =
    order.fulfillment === "delivery" &&
    Boolean(tracking?.delivery && (riderFirstName || tracking.delivery.status === "PICKED_UP"));

  const calloutStyles =
    pillTone === "delivered"
      ? "border-[#CDE9D7] bg-[#EDF8F1]"
      : pillTone === "cancelled"
        ? "border-[#F6CFCF] bg-[#FEF1F1]"
        : "border-[#F4D8C1] bg-[#FFF4E8]";

  const calloutIconWrap =
    pillTone === "delivered"
      ? "bg-[#1D8748] text-white"
      : pillTone === "cancelled"
        ? "bg-[#C82333] text-white"
        : "bg-saffron text-white";

  const timestampRows = progressSteps
    .filter((s) => Boolean(s.timestamp))
    .map((s) => ({ key: s.key, label: s.label, value: s.timestamp as string }));

  const renderPaymentStatusChip = () => (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold ${
        isPaid
          ? "bg-[#E6F4EA] text-[#14532D]"
          : "bg-[#FFF0DB] text-[#A15608]"
      }`}
    >
      {paymentStatusLabel}
    </span>
  );

  const renderItemsList = () => (
    <ul className="divide-y divide-[#F2E7DC]">
      {order.lines.map((line, idx) => {
        const menuItem = menuMap.get(line.productId);
        return (
          <li
            key={`${line.productId}-${line.variantId ?? idx}`}
            className="flex items-center gap-3 py-3"
          >
            <OrderDishThumbnail
              item={menuItem}
              alt={line.name}
              sizeClass="h-11 w-11 sm:h-12 sm:w-12"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-charcoal">
                {line.name}
              </p>
              {line.unit && (
                <p className="truncate text-xs text-grey">{line.unit}</p>
              )}
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-grey">
              × {line.quantity}
            </span>
            <span className="w-16 shrink-0 text-right text-sm font-bold tabular-nums text-charcoal">
              {typeof line.lineSubtotal === "number"
                ? `₹${line.lineSubtotal}`
                : line.rateLabel}
            </span>
          </li>
        );
      })}
    </ul>
  );

  const renderTotalBlock = () => (
    <div className="mt-2 space-y-2 border-t border-[#EFE3D7] pt-3.5">
      {discount > 0 && (
        <>
          <div className="flex items-center justify-between text-xs text-grey">
            <span>Subtotal</span>
            <span className="font-semibold tabular-nums text-charcoal">
              ₹{subtotal}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#14663B]">
            <span>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</span>
            <span className="font-semibold tabular-nums">− ₹{discount}</span>
          </div>
        </>
      )}
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-charcoal sm:text-base">
          {isPaid ? "Total Paid" : "Order Total"}
        </span>
        <span className="text-lg font-extrabold tabular-nums text-saffron sm:text-xl">
          {totalDisplay}
        </span>
      </div>
    </div>
  );

  const renderPaymentDetails = () => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-[#EFE3D7]">
      <div className="flex items-start gap-3 sm:pr-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E6] text-saffron">
          <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-grey">Fulfilment</p>
          <p className="mt-0.5 text-sm font-bold text-charcoal">
            {formatFulfillmentLabel(order.fulfillment)}
          </p>
          {order.fulfillment === "dine_in" && order.dineInSessionId && (
            <p className="mt-0.5 text-xs text-grey">
              Session {order.dineInSessionId}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3 sm:pl-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E6] text-saffron">
          <CreditCard className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-grey">Payment</p>
          <p className="mt-0.5 text-sm font-bold text-charcoal">
            {paymentMethodLabel}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-grey">
            <span>Status:</span>
            {renderPaymentStatusChip()}
          </div>
          {order.paidAt && (
            <p className="mt-1 text-[11px] tabular-nums text-grey">
              Paid {formatOrderDateTime(order.paidAt)}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  const renderAddressDetails = () => (
    <div className="flex items-start gap-3 text-xs text-grey">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E6] text-saffron">
        <MapPin className="h-[18px] w-[18px]" aria-hidden="true" />
      </span>
      <div className="min-w-0 space-y-0.5 leading-relaxed">
        <p className="text-sm font-bold text-charcoal">{order.customerName}</p>
        {order.customerPhone && (
          <p className="font-medium tabular-nums text-charcoal">{order.customerPhone}</p>
        )}
        {order.deliveryAddress && (
          <p className="break-words text-[#52525B]">{order.deliveryAddress}</p>
        )}
        {order.instructions && (
          <p className="pt-1 italic text-[#6E5C50]">Note: {order.instructions}</p>
        )}
      </div>
    </div>
  );

  const renderRiderCard = () => (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EFE3D7] bg-white px-4 py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E6] text-saffron">
          <Bike className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-grey">
            Delivery Partner
          </p>
          <p className="truncate text-sm font-bold text-charcoal">
            {riderFirstName || "Assigned to your order"}
          </p>
          {tracking?.delivery?.status && (
            <p className="text-xs text-grey">
              {tracking.delivery.status.replaceAll("_", " ")}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-[linear-gradient(180deg,#FFF8F1_0%,#FFFDF9_26%,#FFFFFF_100%)] pb-28 lg:pb-14">
      {/* Compact single-row sticky navigation bar on mobile (320–767px) */}
      <div className="sticky top-[84px] z-30 border-b border-[#EFE3D7] bg-white/95 backdrop-blur-md md:hidden">
        <div className="mx-auto flex h-12 max-w-[1024px] items-center justify-between gap-2 px-3">
          <Link
            href="/orders"
            aria-label="Back to My Orders"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl px-1.5 text-xs font-bold text-charcoal hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-saffron"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Orders</span>
          </Link>

          <StatusPill tone={pillTone} label={badgeLabel} compact />

          <button
            type="button"
            onClick={() => void runPoll({ includeReview: true, manual: true })}
            disabled={refreshing}
            aria-busy={refreshing}
            aria-label={refreshing ? "Refreshing order status" : "Refresh order status"}
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-[#EFE3D7] bg-white text-charcoal transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-saffron disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Warm editorial header band on tablet & desktop (no cropped off-screen images) */}
      <section className="hidden border-b border-[#F2E5D7] bg-[linear-gradient(135deg,#FFF6EC_0%,#FFF1E1_55%,#FFFBF6_100%)] md:block">
        <div className="mx-auto flex max-w-[1020px] items-center justify-between gap-6 px-6 py-7 lg:py-8">
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="h-12 w-1.5 shrink-0 rounded-full bg-saffron"
            />
            <div>
              <h1 className="font-serif text-3xl font-bold tracking-tight text-[#241309]">
                Track Your Order
              </h1>
              <p className="mt-1 text-sm text-[#6E5C50]">
                Get real-time updates on your MFC order.
              </p>
            </div>
          </div>
          {!isTerminal && (
            <span
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                pollErrorCount > 0
                  ? "border-[#F4DEC0] bg-[#FDF3E7] text-[#9e5705]"
                  : "border-[#C9E7D2] bg-white text-[#14532D] shadow-xs"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  pollErrorCount > 0
                    ? "bg-[#D97706]"
                    : "animate-pulse bg-[#16A34A] motion-reduce:animate-none"
                }`}
              />
              {pollErrorCount > 0 ? "Updates paused" : "Live updates active"}
            </span>
          )}
        </div>
      </section>

      {/* Main content container */}
      <div className="mx-auto max-w-[1020px] px-3 pt-4 md:px-6 md:pt-7 lg:-mt-4">
        <div
          className={`rounded-2xl border border-[#EFE3D7] bg-white p-4 shadow-[0_10px_32px_rgba(36,19,9,0.06)] transition-opacity duration-200 md:rounded-[20px] md:p-7 ${
            refreshing ? "opacity-95" : "opacity-100"
          }`}
        >
          {/* Order Reference Header */}
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 border-l-[3px] border-saffron pl-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-grey">
                Order Reference
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <p className="break-all font-sans text-lg font-extrabold tracking-tight text-[#241309] tabular-nums sm:text-xl md:text-2xl">
                  {order.id}
                </p>
                <CopyOrderRefButton orderId={order.id} />
              </div>
              {placedDateLabel && (
                <p className="mt-1 text-xs text-grey tabular-nums">
                  Placed on {placedDateLabel}
                </p>
              )}
              <p className="mt-0.5 text-[11px] text-grey tabular-nums" aria-live="polite">
                {lastUpdatedLabel
                  ? `Updated ${lastUpdatedLabel}`
                  : isTerminal
                    ? "Order completed"
                    : "Checking latest status..."}
              </p>
            </div>

            {/* Mobile prominent price & status summary (always visible) */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#F2E5D7] bg-[#FFF8F1] px-3.5 py-2.5 md:hidden">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-grey">
                  {isPaid ? "Total Paid" : "Order Total"}
                </p>
                <p className="text-xl font-extrabold leading-tight tabular-nums text-saffron">
                  {totalDisplay}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <StatusPill tone={pillTone} label={badgeLabel} compact />
                {!isTerminal && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-grey">
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        pollErrorCount > 0
                          ? "bg-[#D97706]"
                          : "animate-pulse bg-[#16A34A] motion-reduce:animate-none"
                      }`}
                    />
                    {pollErrorCount > 0 ? "Paused" : "Live"}
                  </span>
                )}
              </div>
            </div>

            {/* Tablet/Desktop status & refresh controls */}
            <div className="hidden shrink-0 items-center gap-2.5 md:flex">
              <StatusPill tone={pillTone} label={badgeLabel} />
              <button
                type="button"
                onClick={() => void runPoll({ includeReview: true, manual: true })}
                disabled={refreshing}
                aria-busy={refreshing}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#EBC9AC] bg-white px-3.5 text-xs font-bold text-[#9A3412] transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-saffron disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    refreshing ? "animate-spin motion-reduce:animate-none" : ""
                  }`}
                  aria-hidden="true"
                />
                {refreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>

          {pollWarning && (
            <p
              role="status"
              aria-live="polite"
              className="mt-3 rounded-xl border border-[#F4DEC0] bg-[#FDF3E7] px-3.5 py-2 text-xs text-[#9e5705]"
            >
              {pollWarning}
            </p>
          )}

          {/* Status Progress Stepper */}
          <div className="mt-4 md:mt-5">
            <TrackingProgressStepper steps={progressSteps} fulfillment={order.fulfillment} />
          </div>

          {/* Status Callout Banner */}
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between md:mt-5 ${calloutStyles}`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${calloutIconWrap}`}
              >
                {pillTone === "delivered" ? (
                  <Check className="h-4.5 w-4.5" strokeWidth={2.75} aria-hidden="true" />
                ) : pillTone === "cancelled" ? (
                  <X className="h-4.5 w-4.5" strokeWidth={2.75} aria-hidden="true" />
                ) : (
                  <Clock className="h-4.5 w-4.5" strokeWidth={2.25} aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#241309] sm:text-base">
                  {callout.title}
                </p>
                <p className="mt-0.5 text-xs text-[#5A4A40] sm:text-sm">
                  {callout.subtitle}
                </p>
                {rejectionReason && (
                  <p className="mt-1 text-xs font-semibold text-[#991B1B]">
                    Reason: {rejectionReason}
                  </p>
                )}
              </div>
            </div>
            {!redacted && (canReview || existingReview) && (
              <button
                type="button"
                onClick={scrollToReview}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E6B88D] bg-white px-4 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-saffron"
              >
                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{existingReview ? "View Your Review" : "Rate Your Order"}</span>
              </button>
            )}
          </div>

          {/* Live Delivery Map (active delivery orders only, never redacted) */}
          {!redacted &&
            order.fulfillment === "delivery" &&
            !isTerminal &&
            tracking &&
            (tracking.branchLocation ||
              tracking.delivery?.destination ||
              tracking.delivery?.riderLocation) && (
              <LiveDeliveryMap
                branchLocation={tracking.branchLocation}
                destination={tracking.delivery?.destination}
                riderLocation={tracking.delivery?.riderLocation}
                riderName={tracking.delivery?.rider?.firstName}
                isActiveDelivery={Boolean(
                  tracking.delivery &&
                    (tracking.delivery.status === "ASSIGNED" ||
                      tracking.delivery.status === "ACCEPTED" ||
                      tracking.delivery.status === "PICKED_UP")
                )}
                nowMs={nowMs}
              />
            )}

          {/* Rider card: always visible when relevant */}
          {showRiderCard && <div className="mt-4">{renderRiderCard()}</div>}

          {/* Handover Verification Code (active pickup/delivery only, never redacted) */}
          {!redacted &&
            order.status === "ACCEPTED" &&
            !isTerminal &&
            (order.fulfillment === "delivery" || order.fulfillment === "pickup") &&
            verifyCode && (
              <div className="mt-4 rounded-2xl border border-[#F1D5BE] bg-[#FFF8F1] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-charcoal">
                      Handover Verification Code
                    </p>
                    <p className="text-xs text-grey">
                      Share this code only at{" "}
                      {order.fulfillment === "pickup" ? "pickup handover" : "delivery completion"}.
                    </p>
                  </div>
                  <p
                    aria-label="Handover verification code"
                    className="font-mono text-2xl font-bold tracking-[0.25em] text-saffron tabular-nums"
                  >
                    {verifyCode}
                  </p>
                </div>
              </div>
            )}

          {/* MOBILE (320–767px): Collapsible progressive-disclosure accordions */}
          <div className="mt-4 space-y-2.5 md:hidden">
            <details className="mfc-order-accordion rounded-2xl border border-[#EFE3D7] bg-white">
              <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-charcoal focus-visible:outline-2 focus-visible:outline-saffron">
                <span className="flex min-w-0 items-center gap-2.5">
                  <ChevronDown
                    className="mfc-accordion-chevron h-4 w-4 shrink-0 text-grey"
                    aria-hidden="true"
                  />
                  <span className="truncate">Order Items ({order.lines.length})</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold tabular-nums text-saffron">
                  {totalDisplay}
                </span>
              </summary>
              <div className="border-t border-[#F2E7DC] px-4 pb-4">
                {renderItemsList()}
                {renderTotalBlock()}
              </div>
            </details>

            <details className="mfc-order-accordion rounded-2xl border border-[#EFE3D7] bg-white">
              <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-charcoal focus-visible:outline-2 focus-visible:outline-saffron">
                <span className="flex min-w-0 items-center gap-2.5">
                  <ChevronDown
                    className="mfc-accordion-chevron h-4 w-4 shrink-0 text-grey"
                    aria-hidden="true"
                  />
                  <span className="truncate">Payment & Fulfilment</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-grey">
                  <span>{paymentMethodShort}</span>
                  {renderPaymentStatusChip()}
                </span>
              </summary>
              <div className="border-t border-[#F2E7DC] px-4 py-4">
                {renderPaymentDetails()}
              </div>
            </details>

            {!redacted && order.customerName ? (
              <details className="mfc-order-accordion rounded-2xl border border-[#EFE3D7] bg-white">
                <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-charcoal focus-visible:outline-2 focus-visible:outline-saffron">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <ChevronDown
                      className="mfc-accordion-chevron h-4 w-4 shrink-0 text-grey"
                      aria-hidden="true"
                    />
                    <span className="truncate">Delivery Address</span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-grey">View</span>
                </summary>
                <div className="border-t border-[#F2E7DC] px-4 py-4">
                  {renderAddressDetails()}
                </div>
              </details>
            ) : (
              <p className="rounded-xl border border-[#EFE3D7] bg-[#FFFBF7] px-3.5 py-2.5 text-xs text-grey">
                Personal contact and delivery details are hidden on shared tracking links for privacy.
              </p>
            )}

            {(timestampRows.length > 0 || order.paidAt) && (
              <details className="mfc-order-accordion rounded-2xl border border-[#EFE3D7] bg-white">
                <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-charcoal focus-visible:outline-2 focus-visible:outline-saffron">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <ChevronDown
                      className="mfc-accordion-chevron h-4 w-4 shrink-0 text-grey"
                      aria-hidden="true"
                    />
                    <span className="truncate">Completed Timestamps</span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-grey">
                    {timestampRows.length}
                  </span>
                </summary>
                <dl className="divide-y divide-[#F2E7DC] border-t border-[#F2E7DC] px-4 py-1 text-xs">
                  {timestampRows.map((row) => (
                    <div key={row.key} className="flex items-center justify-between py-2.5">
                      <dt className="font-medium text-grey">{row.label}</dt>
                      <dd className="font-semibold tabular-nums text-charcoal">{row.value}</dd>
                    </div>
                  ))}
                  {order.paidAt && (
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="font-medium text-grey">Payment Recorded</dt>
                      <dd className="font-semibold tabular-nums text-charcoal">
                        {formatOrderDateTime(order.paidAt)}
                      </dd>
                    </div>
                  )}
                </dl>
              </details>
            )}
          </div>

          {/* TABLET (768–1023px) & DESKTOP (1024px+): Expanded editorial grid */}
          <div className="mt-5 hidden gap-5 md:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
            <section className="rounded-2xl border border-[#EFE3D7] bg-white p-5">
              <div className="mb-1 flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF3E6] text-saffron">
                  <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="font-sans text-base font-bold text-[#241309]">
                  Order Items
                </h2>
              </div>
              {renderItemsList()}
              {renderTotalBlock()}
            </section>

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-1">
              <section className="rounded-2xl border border-[#EFE3D7] bg-white p-5">
                {renderPaymentDetails()}
              </section>

              {!redacted && order.customerName ? (
                <section className="rounded-2xl border border-[#EFE3D7] bg-white p-5">
                  <h2 className="mb-3 font-sans text-sm font-bold text-[#241309]">
                    Delivery Address
                  </h2>
                  {renderAddressDetails()}
                </section>
              ) : (
                <section className="rounded-2xl border border-[#EFE3D7] bg-[#FFFBF7] p-4 text-xs text-grey">
                  Personal contact and delivery details are hidden on shared tracking links for privacy.
                </section>
              )}
            </div>
          </div>

          {/* Review section */}
          {!redacted && (existingReview || canReview) && (
            <section
              id="order-review"
              className="mt-5 scroll-mt-32 rounded-2xl border border-[#EFE3D7] bg-[#FFF9F2] p-5"
            >
              <h2 className="font-serif text-lg font-semibold text-charcoal">
                {existingReview ? "Your Verified Review" : "Rate Your Order"}
              </h2>
              {existingReview ? (
                <div className="mt-2">
                  <div
                    className="flex items-center gap-1"
                    aria-label={`${existingReview.rating} out of 5 stars`}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={`h-4 w-4 ${
                          n <= existingReview.rating
                            ? "fill-[#D95B16] text-[#D95B16]"
                            : "text-[#D9C7B5]"
                        }`}
                      />
                    ))}
                    <span className="ml-2 text-xs font-semibold text-charcoal">
                      {existingReview.rating} / 5
                    </span>
                  </div>
                  {existingReview.comment && (
                    <p className="mt-2 text-sm text-charcoal">
                      &ldquo;{existingReview.comment}&rdquo;
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={(e) => void submitReview(e)} className="mt-3 space-y-3">
                  <div
                    className="flex items-center gap-1.5"
                    role="radiogroup"
                    aria-label="Star rating"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={reviewRating === n}
                        aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                        onClick={() => setReviewRating(n)}
                        className="min-h-[40px] min-w-[40px] rounded-lg p-1 hover:bg-white focus-visible:outline-2 focus-visible:outline-saffron"
                      >
                        <Star
                          className={`mx-auto h-6 w-6 ${
                            n <= reviewRating
                              ? "fill-[#D95B16] text-[#D95B16]"
                              : "text-[#D9C7B5]"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    maxLength={600}
                    rows={3}
                    placeholder="Share how your food and experience were (optional)"
                    className="w-full rounded-xl border border-[#E5D5C5] bg-white px-3.5 py-2.5 text-sm text-charcoal placeholder:text-grey focus:border-saffron focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={reviewBusy}
                      className="min-h-[42px] rounded-xl bg-saffron px-5 text-xs font-bold text-white hover:bg-saffron-deep disabled:opacity-60"
                    >
                      {reviewBusy ? "Submitting..." : "Submit Review"}
                    </button>
                    {reviewMsg && (
                      <p role="alert" className="text-xs text-[#991B1B]">
                        {reviewMsg}
                      </p>
                    )}
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Footer actions */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
            <Link
              href="/menu"
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-saffron px-5 text-sm font-bold text-white shadow-[0_4px_14px_rgba(234,88,12,0.22)] transition hover:bg-saffron-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <UtensilsCrossed className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Explore Menu</span>
            </Link>
            <Link
              href="/orders"
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#EBC9AC] bg-white px-5 text-sm font-bold text-[#C2410C] transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
            >
              <ListOrdered className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>My Orders</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

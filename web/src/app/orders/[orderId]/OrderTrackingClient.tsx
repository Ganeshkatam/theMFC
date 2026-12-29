"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, RefreshCw, Star, X } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { inferToastTone, useToast } from "@/components/feedback/ToastProvider";
import { getPublicApiBase } from "@/lib/env";
import type { OrderRecord } from "@/lib/api/schemas";
import { LiveDeliveryMap } from "./LiveDeliveryMap";
import {
  buildOrderCallout,
  buildOrderProgressSteps,
  formatFriendlyFulfillmentLabel,
  formatLastUpdatedLabel,
  getDisplayStatusCode,
  getStatusPillTone,
  isTerminalStatus,
  resolveOrderPollDelayMs,
  type OrderProgressStep,
  type OrderTrackingSnapshot,
} from "@/lib/orderProgress";

interface OrderTrackingClientProps {
  initialOrder: OrderRecord;
  initialRedacted: boolean;
}

interface TrackingProjection extends OrderTrackingSnapshot {
  verificationCode?: string | null;
  verificationCodeExpiresAt?: string | null;
}

const FOCUS_POLL_THROTTLE_MS = 1_500;

function StepDot({ step }: { step: OrderProgressStep }) {
  if (step.state === "completed") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#228B4E] bg-[#228B4E]">
        <Check className="h-3.5 w-3.5 text-white" strokeWidth={2.75} aria-hidden="true" />
      </span>
    );
  }
  if (step.state === "cancelled") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#C82333] bg-[#C82333]">
        <X className="h-3.5 w-3.5 text-white" strokeWidth={2.75} aria-hidden="true" />
      </span>
    );
  }
  if (step.state === "current") {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-saffron bg-saffron ring-4 ring-saffron/15">
        <span className="h-2.5 w-2.5 rounded-full bg-white" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#D6C5B5] bg-white" />
  );
}

function TrackingProgressStepper({ steps }: { steps: OrderProgressStep[] }) {
  return (
    <div className="mt-5 rounded-[12px] border border-border-warm bg-white px-4 py-5">
      {/* Horizontal stepper on tablet/desktop */}
      <ol
        aria-label="Order progress"
        className="hidden w-full items-start justify-between gap-1 sm:flex"
      >
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          const leftActive =
            step.state === "completed" ||
            step.state === "current" ||
            step.state === "cancelled";
          const rightActive = step.state === "completed";

          return (
            <li key={step.key} className="flex min-w-0 flex-1 flex-col items-center">
              <div className="flex w-full items-center">
                <div
                  aria-hidden="true"
                  className={`h-[3px] flex-1 ${
                    idx === 0
                      ? "bg-transparent"
                      : step.state === "cancelled"
                        ? "bg-[#E89EA5]"
                        : leftActive
                          ? "bg-[#228B4E]"
                          : "bg-[#E9DDD0]"
                  }`}
                />
                <StepDot step={step} />
                <div
                  aria-hidden="true"
                  className={`h-[3px] flex-1 ${
                    isLast
                      ? "bg-transparent"
                      : rightActive
                        ? "bg-[#228B4E]"
                        : "bg-[#E9DDD0]"
                  }`}
                />
              </div>
              <p
                className={`mt-2 text-center text-[11.5px] leading-tight ${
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
              {step.timestamp && (
                <p className="mt-0.5 text-center text-[10.5px] tabular-nums text-grey">
                  {step.timestamp}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {/* Compact vertical stepper on narrow mobile screens */}
      <ol aria-label="Order progress" className="space-y-0 sm:hidden">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          return (
            <li key={step.key} className="flex items-stretch gap-3">
              <div className="flex flex-col items-center">
                <StepDot step={step} />
                {!isLast && (
                  <div
                    aria-hidden="true"
                    className={`my-1 min-h-[18px] w-[3px] flex-1 rounded-full ${
                      step.state === "completed" ? "bg-[#228B4E]" : "bg-[#E9DDD0]"
                    }`}
                  />
                )}
              </div>
              <div className={`min-w-0 pt-1 ${isLast ? "pb-0.5" : "pb-3"}`}>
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
                {step.timestamp && (
                  <p className="mt-0.5 text-xs tabular-nums text-grey">
                    {step.timestamp}
                  </p>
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
}: OrderTrackingClientProps) {
  const toast = useToast();
  const [order, setOrder] = useState<OrderRecord>(initialOrder);
  const [redacted, setRedacted] = useState<boolean>(initialRedacted);
  const [tracking, setTracking] = useState<TrackingProjection | null>(null);
  const [orderToken, setOrderToken] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [pollWarning, setPollWarning] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [pollErrorCount, setPollErrorCount] = useState(0);
  const [isTerminal, setIsTerminal] = useState<boolean>(() =>
    isTerminalStatus(initialOrder.status, null)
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
  const latestTrackingRef = useRef<TrackingProjection | null>(null);
  const tokenRef = useRef("");
  const terminalRef = useRef(isTerminalStatus(initialOrder.status, null));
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

  runPollRef.current = runPoll;

  useEffect(() => {
    unmountedRef.current = false;
    orderIdRef.current = initialOrder.id;
    latestOrderStatusRef.current = initialOrder.status;
    latestTrackingRef.current = null;
    terminalRef.current = isTerminalStatus(initialOrder.status, null);
    reviewLoadedForTerminalRef.current = false;
    errorCountRef.current = 0;

    let token = "";
    try {
      token = window.sessionStorage.getItem(`mfc_order_token_${initialOrder.id}`) || "";
    } catch {
      token = "";
    }
    tokenRef.current = token;
    setOrderToken(token);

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
  }, [initialOrder.id, initialOrder.status, clearPollTimer, scheduleNextPoll]);

  // Lightweight relative timestamp ticker — runs only while active and tab visible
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
      if (orderToken) {
        headers["X-Order-Token"] = orderToken;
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

  const displayCode = getDisplayStatusCode(order, tracking);
  const pillTone = getStatusPillTone(displayCode);
  const badgeStatus =
    pillTone === "cancelled"
      ? "Error"
      : pillTone === "delivered"
        ? "Success"
        : "Warning";
  const badgeLabel = formatFriendlyFulfillmentLabel(displayCode, order.fulfillment);
  const callout = buildOrderCallout(order, tracking);
  const progressSteps = buildOrderProgressSteps(order, tracking);
  const lastUpdatedLabel = formatLastUpdatedLabel(lastUpdatedAt, nowMs);

  const paymentMethodLabel =
    order.paymentMethod === "cod"
      ? "Cash on Delivery (COD)"
      : order.paymentMethod === "pay_at_counter"
        ? "Pay at Counter"
        : order.fulfillment === "delivery"
          ? "Cash on Delivery (COD)"
          : "Pay at Counter";
  const paymentStatusLabel = order.paymentStatus
    ? order.paymentStatus.charAt(0).toUpperCase() + order.paymentStatus.slice(1)
    : "Unpaid";
  const rejectionReason = order.rejectionReason || tracking?.rejectionReason || "";

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
      <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-5 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-warm pb-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-grey">
              Order Reference
            </p>
            <h1 className="mt-0.5 break-all font-serif text-2xl font-bold text-charcoal tabular-nums sm:text-3xl">
              {order.id}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isTerminal && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  pollErrorCount > 0
                    ? "border-[#F4DEC0] bg-[#FDF3E7] text-[#9e5705]"
                    : "border-[#C9E7D2] bg-[#E6F4EA] text-[#14532D]"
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
                {pollErrorCount > 0 ? "Paused" : "Live"}
              </span>
            )}
            <StatusBadge status={badgeStatus} label={badgeLabel} />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-grey">
          <span className="tabular-nums">
            {lastUpdatedLabel
              ? `Updated ${lastUpdatedLabel}`
              : isTerminal
                ? "Order completed"
                : "Checking latest status..."}
          </span>
          <button
            type="button"
            onClick={() => void runPoll({ includeReview: true, manual: true })}
            disabled={refreshing}
            aria-busy={refreshing}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-border-warm bg-white px-3 text-xs font-semibold text-charcoal transition hover:bg-parchment focus-visible:outline-2 focus-visible:outline-saffron disabled:opacity-60"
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

        {pollWarning && (
          <p
            role="status"
            aria-live="polite"
            className="mt-3 rounded-[10px] border border-[#F4DEC0] bg-[#FDF3E7] px-3 py-2 text-xs text-[#9e5705]"
          >
            {pollWarning}
          </p>
        )}

        <div
          role="status"
          aria-live="polite"
          className="mt-4 rounded-[12px] border border-border-warm bg-parchment/70 p-4"
        >
          <p className="text-base font-semibold text-charcoal">
            {callout.title}
          </p>
          <p className="mt-0.5 text-sm text-grey">{callout.subtitle}</p>
          {rejectionReason && (
            <p className="mt-1 text-xs font-semibold text-[#991B1B]">
              Reason: {rejectionReason}
            </p>
          )}
          <p className="mt-2 text-xs text-grey">
            Fulfillment:{" "}
            <strong className="capitalize text-charcoal">
              {order.fulfillment.replaceAll("_", " ")}
            </strong>
            {order.fulfillment === "dine_in" && order.dineInSessionId
              ? ` · Session ${order.dineInSessionId}`
              : ""}
          </p>
          <p className="mt-1 text-xs text-grey">
            Payment: <strong className="text-charcoal">{paymentMethodLabel}</strong> · Status:{" "}
            <strong className="text-charcoal">{paymentStatusLabel}</strong>
            {order.paidAt
              ? ` (${new Date(order.paidAt).toLocaleString()})`
              : ""}
          </p>
        </div>

        <TrackingProgressStepper steps={progressSteps} />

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

        {tracking && (tracking.kitchen || tracking.pickup || tracking.delivery) && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {tracking.kitchen && (
              <div className="rounded-[12px] border border-border-warm bg-white p-4 text-xs">
                <p className="font-semibold uppercase tracking-wide text-grey">Kitchen</p>
                <p className="mt-1 text-sm font-bold text-charcoal">
                  {tracking.kitchen.status.replaceAll("_", " ")}
                </p>
              </div>
            )}
            {tracking.pickup && (
              <div className="rounded-[12px] border border-border-warm bg-white p-4 text-xs">
                <p className="font-semibold uppercase tracking-wide text-grey">Pickup</p>
                <p className="mt-1 text-sm font-bold text-charcoal">
                  {tracking.pickup.ready ? "READY FOR PICKUP" : tracking.pickup.status}
                </p>
              </div>
            )}
            {tracking.delivery && (
              <div className="rounded-[12px] border border-border-warm bg-white p-4 text-xs">
                <p className="font-semibold uppercase tracking-wide text-grey">Delivery</p>
                <p className="mt-1 text-sm font-bold text-charcoal">
                  {tracking.delivery.status.replaceAll("_", " ")}
                </p>
                {tracking.delivery.rider?.firstName && (
                  <p className="mt-0.5 text-grey">
                    Partner: {tracking.delivery.rider.firstName}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {!redacted &&
          order.status === "ACCEPTED" &&
          !isTerminal &&
          (order.fulfillment === "delivery" || order.fulfillment === "pickup") &&
          verifyCode && (
            <div className="mt-5 rounded-[12px] border border-border-warm bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-charcoal">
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

        {!redacted && order.customerName ? (
          <div className="mt-5 rounded-[12px] border border-border-warm bg-white p-4 text-xs text-grey">
            <p className="font-semibold text-charcoal">{order.customerName}</p>
            {order.customerPhone && <p className="mt-0.5">{order.customerPhone}</p>}
            {order.deliveryAddress && (
              <p className="mt-0.5">{order.deliveryAddress}</p>
            )}
            {order.instructions && (
              <p className="mt-1 italic">Note: {order.instructions}</p>
            )}
          </div>
        ) : (
          <p className="mt-4 text-xs text-grey">
            Personal contact and delivery details are hidden on shared tracking links for privacy.
          </p>
        )}

        <h2 className="mt-6 font-serif text-xl font-semibold text-charcoal">
          Items
        </h2>
        <ul className="mt-3 divide-y divide-border-warm text-sm">
          {order.lines.map((line, idx) => (
            <li
              key={`${line.productId}-${line.variantId ?? idx}`}
              className="flex items-center justify-between gap-3 py-2.5"
            >
              <span>
                {line.quantity} × {line.name}
                {line.unit ? ` (${line.unit})` : ""}
              </span>
              <span className="font-semibold tabular-nums">
                {line.lineSubtotal !== null
                  ? `₹${line.lineSubtotal}`
                  : line.rateLabel}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex items-baseline justify-between border-t border-border-warm pt-4 text-base font-semibold text-charcoal">
          <span>Order Total</span>
          <span className="tabular-nums">
            {order.knownSubtotal > 0
              ? `₹${order.knownSubtotal}${
                  order.hasUnlistedRates ? " + in-store items" : ""
                }`
              : "In-store rates"}
          </span>
        </div>

        {!redacted && (existingReview || canReview) && (
          <div className="mt-6 rounded-[12px] border border-border-warm bg-parchment/60 p-5">
            <h2 className="font-serif text-lg font-semibold text-charcoal">
              {existingReview ? "Your Verified Review" : "Rate Your Order"}
            </h2>
            {existingReview ? (
              <div className="mt-2">
                <div className="flex items-center gap-1" aria-label={`${existingReview.rating} out of 5 stars`}>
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
                  <p className="mt-2 text-sm text-charcoal">&ldquo;{existingReview.comment}&rdquo;</p>
                )}
              </div>
            ) : (
              <form onSubmit={(e) => void submitReview(e)} className="mt-3 space-y-3">
                <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Star rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={reviewRating === n}
                      aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                      onClick={() => setReviewRating(n)}
                      className="rounded p-1 hover:bg-white focus-visible:outline-2 focus-visible:outline-saffron"
                    >
                      <Star
                        className={`h-6 w-6 ${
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
                  className="w-full rounded-[10px] border border-border-warm bg-white px-3 py-2 text-sm text-charcoal placeholder:text-grey focus:border-saffron focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={reviewBusy}
                    className="min-h-[40px] rounded-[8px] bg-saffron px-4 text-xs font-semibold text-cream hover:bg-saffron-deep disabled:opacity-60"
                  >
                    {reviewBusy ? "Submitting..." : "Submit Review"}
                  </button>
                  {reviewMsg && <p role="alert" className="text-xs text-[#991B1B]">{reviewMsg}</p>}
                </div>
              </form>
            )}
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/menu"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
          >
            Explore Menu
          </Link>
          <Link
            href="/orders"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-border-warm bg-white px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-parchment"
          >
            My Orders
          </Link>
        </div>
      </div>
    </div>
  );
}

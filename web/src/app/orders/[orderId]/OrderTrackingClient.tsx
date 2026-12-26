"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { inferToastTone, useToast } from "@/components/feedback/ToastProvider";
import { getPublicApiBase } from "@/lib/env";
import type { OrderRecord } from "@/lib/api/schemas";

interface OrderTrackingClientProps {
  initialOrder: OrderRecord;
  initialRedacted: boolean;
}

interface TrackingProjection {
  overallStatus?: string;
  completedAt?: string | null;
  kitchen: { status: string; ready: boolean; updatedAt: string } | null;
  pickup: { status: string; ready: boolean; handedOverAt: string | null } | null;
  delivery: {
    status: string;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    isVerified: boolean;
    rider: { assigned?: boolean; firstName?: string };
  } | null;
  timeline: { status: string; message: string; timestamp: string }[];
  rejectionReason?: string;
}

const TERMINAL_ORDER_STATUSES = new Set([
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
  "DELIVERED",
  "HANDED_OVER",
]);

function isTerminalTrackingState(
  order?: Pick<OrderRecord, "status"> | null,
  tracking?: TrackingProjection | null
): boolean {
  if (order?.status && TERMINAL_ORDER_STATUSES.has(order.status.toUpperCase())) {
    return true;
  }
  if (
    tracking?.overallStatus &&
    TERMINAL_ORDER_STATUSES.has(tracking.overallStatus.toUpperCase())
  ) {
    return true;
  }
  if (tracking?.completedAt) return true;
  if (tracking?.delivery?.status === "DELIVERED") return true;
  if (tracking?.pickup?.handedOverAt) return true;
  return false;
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
  const [codeMsg, setCodeMsg] = useState("");
  const [pollWarning, setPollWarning] = useState("");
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

  useEffect(() => {
    let token = "";
    try {
      token = window.sessionStorage.getItem(`mfc_order_token_${initialOrder.id}`) || "";
    } catch {
      return;
    }
    setOrderToken(token);

    let cancelled = false;
    let pollId: number | null = null;
    const stopPolling = () => {
      if (pollId !== null) {
        window.clearInterval(pollId);
        pollId = null;
      }
    };

    const loadAuthorized = async () => {
      try {
        const headers: Record<string, string> = {};
        if (token) headers["X-Order-Token"] = token;

        const [ordRes, trkRes, revRes] = await Promise.all([
          fetch(`${getPublicApiBase()}/orders/${encodeURIComponent(initialOrder.id)}`, {
            headers,
            credentials: "include",
            cache: "no-store",
          }),
          fetch(`${getPublicApiBase()}/orders/${encodeURIComponent(initialOrder.id)}/tracking`, {
            headers,
            credentials: "include",
            cache: "no-store",
          }),
          fetch(`${getPublicApiBase()}/orders/${encodeURIComponent(initialOrder.id)}/review`, {
            headers,
            credentials: "include",
            cache: "no-store",
          }),
        ]);
        let nextOrder: OrderRecord | null = null;
        let nextTracking: TrackingProjection | null = null;
        if (!cancelled && ordRes.ok) {
          const data = (await ordRes.json()) as {
            order?: OrderRecord;
            redacted?: boolean;
          };
          if (data.order) {
            nextOrder = data.order;
            setOrder(data.order);
            setRedacted(Boolean(data.redacted));
          }
        }
        if (!cancelled && trkRes.ok) {
          const data = (await trkRes.json()) as { tracking?: TrackingProjection };
          if (data.tracking) {
            nextTracking = data.tracking;
            setTracking(data.tracking);
          }
        }
        if (!cancelled && revRes.ok) {
          const data = (await revRes.json()) as {
            review?: typeof existingReview;
            canReview?: boolean;
          };
          setExistingReview(data.review ?? null);
          setCanReview(Boolean(data.canReview));
        }
        if (!cancelled) {
          setPollWarning("");
          if (isTerminalTrackingState(nextOrder, nextTracking)) {
            stopPolling();
          }
        }
      } catch {
        if (!cancelled) {
          setPollWarning("Live updates are temporarily paused. Showing last known status.");
        }
      }
    };

    void loadAuthorized();
    if (!isTerminalTrackingState(initialOrder, null)) {
      pollId = window.setInterval(() => {
        if (document.visibilityState === "visible") void loadAuthorized();
      }, 15_000);
    }
    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [initialOrder.id]);

  const generateVerificationCode = async () => {
    setCodeMsg("");
    try {
      const headers: Record<string, string> = {};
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
        `${getPublicApiBase()}/orders/${encodeURIComponent(order.id)}/verification-code`,
        { method: "POST", headers, credentials: "include" }
      );
      const data = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
      if (!res.ok || !data.code) {
        setCodeMsg(data.error || "Could not generate verification code.");
        return;
      }
      setVerifyCode(data.code);
      setCodeMsg("Share this 6-digit code only at pickup or delivery handover.");
    } catch {
      setCodeMsg("Couldn't connect right now. Please try again.");
    }
  };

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

  const displayStatus = tracking?.overallStatus || order.status;
  const badgeStatus =
    displayStatus === "REJECTED"
      ? "Error"
      : displayStatus === "ACCEPTED" ||
          displayStatus === "COMPLETED" ||
          displayStatus === "READY_FOR_PICKUP"
        ? "Success"
        : "Warning";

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
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-warm pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-grey">
              Order Reference
            </p>
            <h1 className="mt-0.5 font-serif text-3xl font-bold text-charcoal tabular-nums">
              {order.id}
            </h1>
          </div>
          <StatusBadge
            status={badgeStatus}
            label={displayStatus.replaceAll("_", " ")}
          />
        </div>

        {pollWarning && (
          <p className="mt-4 rounded-[10px] border border-[#F4DEC0] bg-[#FDF3E7] px-3 py-2 text-xs text-[#9e5705]">
            {pollWarning}
          </p>
        )}

        <div className="mt-5 rounded-[12px] border border-border-warm bg-parchment/70 p-4">
          <p className="text-base font-semibold text-charcoal">
            {order.customerMessage}
          </p>
          {rejectionReason && (
            <p className="mt-1 text-xs font-semibold text-[#991B1B]">
              Reason: {rejectionReason}
            </p>
          )}
          <p className="mt-1 text-xs text-grey">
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

        {!redacted && order.status === "ACCEPTED" && (
          <div className="mt-5 rounded-[12px] border border-border-warm bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-charcoal">
                  Handover Verification Code
                </p>
                <p className="text-xs text-grey">
                  Required to confirm pickup handover or delivery completion.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void generateVerificationCode()}
                className="min-h-[38px] rounded-[8px] bg-saffron px-3.5 text-xs font-semibold text-cream hover:bg-saffron-deep"
              >
                {verifyCode ? "Regenerate Code" : "Generate Code"}
              </button>
            </div>
            {verifyCode && (
              <p className="mt-3 font-mono text-2xl font-bold tracking-[0.25em] text-saffron">
                {verifyCode}
              </p>
            )}
            {codeMsg && <p className="mt-1 text-xs text-grey">{codeMsg}</p>}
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

        {tracking && tracking.timeline.length > 0 && (
          <div className="mt-6 border-t border-border-warm pt-5">
            <h2 className="font-serif text-lg font-semibold text-charcoal">
              Timeline
            </h2>
            <ul className="mt-3 space-y-2 text-xs">
              {tracking.timeline.map((ev, idx) => (
                <li key={`${ev.timestamp}-${idx}`} className="flex justify-between gap-3">
                  <span className="text-charcoal">
                    <strong>{ev.status}</strong> — {ev.message}
                  </span>
                  <span className="shrink-0 text-grey">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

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
            href="/account"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-border-warm bg-white px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-parchment"
          >
            My Orders
          </Link>
        </div>
      </div>
    </div>
  );
}

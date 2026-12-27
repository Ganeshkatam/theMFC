"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Bike,
  Check,
  ChefHat,
  ChevronDown,
  Clock,
  CreditCard,
  Headphones,
  Loader2,
  MapPin,
  Package,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { getMenuItemImage } from "@/lib/images";
import {
  buildOrderCallout,
  buildOrderProgressSteps,
  formatFriendlyFulfillmentLabel,
  formatFulfillmentLabel,
  formatOrderDateTime,
  formatOrderDisplayId,
  formatPaymentMethodLabel,
  formatPaymentStatusLabel,
  getDisplayStatusCode,
  getStatusPillTone,
  type CustomerOrderSummary,
  type OrderCalloutInfo,
  type OrderProgressStep,
  type OrderTrackingSnapshot,
} from "@/lib/orderProgress";
import type { MenuCategoryId } from "@/lib/types";

export interface OrderMenuLookupItem {
  id: string;
  name: string;
  category: MenuCategoryId;
  imageUrl?: string;
  rate: number | null;
  available: boolean;
  unit: string;
}

const FALLBACK_DISH_IMAGE = "/images/categories/biryani.webp";

export function OrderDishThumbnail({
  item,
  alt,
  sizeClass = "h-12 w-12",
}: {
  item?: OrderMenuLookupItem | null;
  alt: string;
  sizeClass?: string;
}) {
  const initialSrc = item ? getMenuItemImage(item) : "";
  const [src, setSrc] = useState(initialSrc);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setSrc(initialSrc);
    setFailed(false);
  }, [initialSrc]);

  if (!src || failed) {
    return (
      <div
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#EFE3D7] bg-[#FFF5EC] text-saffron ${sizeClass}`}
      >
        <UtensilsCrossed className="h-5 w-5" strokeWidth={1.8} />
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl border border-[#EFE3D7] bg-[#FFF5EC] ${sizeClass}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => {
          if (src !== FALLBACK_DISH_IMAGE && item) {
            setSrc(FALLBACK_DISH_IMAGE);
          } else {
            setFailed(true);
          }
        }}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

export function OrderStatusPill({
  code,
  fulfillment,
  className = "",
}: {
  code: string;
  fulfillment?: string;
  className?: string;
}) {
  const tone = getStatusPillTone(code);
  const label = formatFriendlyFulfillmentLabel(code, fulfillment);
  const styles =
    tone === "delivered"
      ? "bg-[#E6F4EA] text-[#14532D] border-[#C9E7D2]"
      : tone === "cancelled"
        ? "bg-[#FEECEC] text-[#991B1B] border-[#F6CFCF]"
        : "bg-[#FFF1E6] text-[#9A3412] border-[#F4D3BA]";

  const Icon =
    tone === "delivered"
      ? Check
      : tone === "cancelled"
        ? X
        : code === "OUT_FOR_DELIVERY" || code === "PICKED_UP"
          ? Bike
          : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold leading-none ${styles} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

function StepIcon({
  step,
  fulfillment,
}: {
  step: OrderProgressStep;
  fulfillment: string;
}) {
  if (step.state === "completed") {
    return <Check className="h-4 w-4 text-white" strokeWidth={2.75} aria-hidden="true" />;
  }
  if (step.state === "cancelled") {
    return <X className="h-4 w-4 text-white" strokeWidth={2.75} aria-hidden="true" />;
  }
  if (step.state === "current") {
    if (step.key === "stage4") {
      return fulfillment === "delivery" ? (
        <Bike className="h-4 w-4 text-white" aria-hidden="true" />
      ) : (
        <PackageCheck className="h-4 w-4 text-white" aria-hidden="true" />
      );
    }
    if (step.key === "preparing") {
      return <ChefHat className="h-4 w-4 text-white" aria-hidden="true" />;
    }
    return <Clock className="h-4 w-4 text-white" aria-hidden="true" />;
  }
  return null;
}

function CalloutIcon({ icon }: { icon: OrderCalloutInfo["icon"] }) {
  switch (icon) {
    case "rider":
      return <Bike className="h-5 w-5 text-saffron" aria-hidden="true" />;
    case "ready":
      return <PackageCheck className="h-5 w-5 text-saffron" aria-hidden="true" />;
    case "preparing":
      return <ChefHat className="h-5 w-5 text-saffron" aria-hidden="true" />;
    case "delivered":
      return <Check className="h-5 w-5 text-[#14663B]" strokeWidth={2.5} aria-hidden="true" />;
    case "cancelled":
      return <X className="h-5 w-5 text-[#B81429]" strokeWidth={2.5} aria-hidden="true" />;
    default:
      return <Clock className="h-5 w-5 text-saffron" aria-hidden="true" />;
  }
}

function HorizontalStepper({
  steps,
  fulfillment,
}: {
  steps: OrderProgressStep[];
  fulfillment: string;
}) {
  return (
    <ol
      aria-label="Order progress"
      className="flex w-full items-start justify-between gap-1"
    >
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const leftActive = step.state === "completed" || step.state === "current" || step.state === "cancelled";
        const rightActive = step.state === "completed";
        const circleClass =
          step.state === "completed"
            ? "bg-[#228B4E] border-[#228B4E]"
            : step.state === "current"
              ? "bg-saffron border-saffron ring-4 ring-saffron/15"
              : step.state === "cancelled"
                ? "bg-[#C82333] border-[#C82333]"
                : "bg-white border-[#D6C5B5]";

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
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition ${circleClass}`}
              >
                <StepIcon step={step} fulfillment={fulfillment} />
              </div>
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
                      ? "font-semibold text-[#241309]"
                      : "font-medium text-[#7A685B]"
              }`}
            >
              {step.label}
            </p>
            {step.timestamp && (
              <p className="mt-0.5 text-center text-[10.5px] tabular-nums text-[#7A685B]">
                {step.timestamp}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function VerticalStepper({
  steps,
  fulfillment,
}: {
  steps: OrderProgressStep[];
  fulfillment: string;
}) {
  return (
    <ol aria-label="Order progress" className="space-y-0">
      {steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const circleClass =
          step.state === "completed"
            ? "bg-[#228B4E] border-[#228B4E]"
            : step.state === "current"
              ? "bg-saffron border-saffron ring-4 ring-saffron/15"
              : step.state === "cancelled"
                ? "bg-[#C82333] border-[#C82333]"
                : "bg-white border-[#D6C5B5]";
        return (
          <li key={step.key} className="flex items-stretch gap-3.5">
            <div className="flex flex-col items-center">
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${circleClass}`}
              >
                <StepIcon step={step} fulfillment={fulfillment} />
              </div>
              {!isLast && (
                <div
                  aria-hidden="true"
                  className={`my-1 w-[3px] flex-1 rounded-full min-h-[22px] ${
                    step.state === "completed" ? "bg-[#228B4E]" : "bg-[#E9DDD0]"
                  }`}
                />
              )}
            </div>
            <div className={`min-w-0 ${isLast ? "pb-1" : "pb-4"}`}>
              <p
                className={`text-sm leading-tight ${
                  step.state === "current"
                    ? "font-bold text-saffron"
                    : step.state === "cancelled"
                      ? "font-bold text-[#991B1B]"
                      : step.state === "completed"
                        ? "font-semibold text-[#241309]"
                        : "font-medium text-[#7A685B]"
                }`}
              >
                {step.label}
              </p>
              {step.timestamp && (
                <p className="mt-0.5 text-xs tabular-nums text-[#7A685B]">
                  {step.timestamp}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export interface OrderDetailPanelProps {
  order: CustomerOrderSummary;
  tracking: OrderTrackingSnapshot | null;
  loadingDetail: boolean;
  menuMap: Map<string, OrderMenuLookupItem>;
  reordering: boolean;
  onReorder: (order: CustomerOrderSummary) => void;
  showBackButton?: boolean;
  onBack?: () => void;
  isMobileMode?: boolean;
}

export function OrderDetailPanel({
  order,
  tracking,
  loadingDetail,
  menuMap,
  reordering,
  onReorder,
  showBackButton = false,
  onBack,
  isMobileMode = false,
}: OrderDetailPanelProps) {
  const displayCode = getDisplayStatusCode(order, tracking);
  const steps = buildOrderProgressSteps(order, tracking);
  const callout = buildOrderCallout(order, tracking);
  const placedLabel = formatOrderDateTime(order.createdAt);
  const lines = order.lines ?? [];

  const subtotal = order.originalSubtotalInr ?? order.knownSubtotal;
  const discount = order.discountAmountInr ?? 0;
  const payable = order.payableTotalInr ?? order.knownSubtotal;
  const isPaid = order.paymentStatus?.toLowerCase() === "paid";
  const paymentMethod = formatPaymentMethodLabel(order.paymentMethod);
  const paymentStatus = formatPaymentStatusLabel(order.paymentStatus);
  const hasKnownPrice = subtotal > 0 || !order.hasUnlistedRates;
  const hasKnownPayable = payable > 0 || !order.hasUnlistedRates;
  const trackingHref = `/orders/${encodeURIComponent(order.id)}`;

  const calloutBg =
    callout.icon === "delivered"
      ? "bg-[#EDF8F1] border-[#CEEBD8]"
      : callout.icon === "cancelled"
        ? "bg-[#FEF1F1] border-[#F5D2D2]"
        : "bg-[#FFF1E6] border-[#F4D8C1]";

  const renderOrderItemsBody = () => (
    <ul className="divide-y divide-[#F3E9DE]">
      {lines.length === 0 ? (
        <li className="py-3 text-sm text-[#7A685B]">
          No line items available for this order.
        </li>
      ) : (
        lines.map((line, idx) => {
          const menuItem = menuMap.get(line.productId);
          const subtitleParts = [
            line.unit || menuItem?.unit,
            line.packMultiplier && line.packMultiplier > 1
              ? `Pack of ${line.packMultiplier}`
              : null,
          ].filter(Boolean);

          return (
            <li
              key={`${order.id}-${line.productId}-${line.variantId ?? line.packMultiplier ?? idx}`}
              className="flex items-center gap-3 py-3"
            >
              <OrderDishThumbnail
                item={menuItem}
                alt={line.name}
                sizeClass="h-11 w-11 sm:h-12 sm:w-12"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#241309]">
                  {line.name}
                </p>
                {subtitleParts.length > 0 && (
                  <p className="truncate text-xs text-[#6E5C50]">
                    {subtitleParts.join(" · ")}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-[#5A4A40]">
                × {line.quantity}
              </span>
              <span className="w-16 shrink-0 text-right text-sm font-bold tabular-nums text-[#241309]">
                {typeof line.lineSubtotal === "number"
                  ? `₹${line.lineSubtotal}`
                  : line.rateLabel || "Unlisted"}
              </span>
            </li>
          );
        })
      )}
    </ul>
  );

  const renderBillSummaryBody = () => (
    <div className="space-y-2.5 text-sm">
      <div className="flex items-center justify-between text-[#5A4A40]">
        <span>Subtotal</span>
        <span className="font-semibold tabular-nums text-[#241309]">
          {hasKnownPrice
            ? `₹${subtotal}${order.hasUnlistedRates ? "+" : ""}`
            : "In-store rates"}
        </span>
      </div>
      {discount > 0 && (
        <div className="flex items-center justify-between text-[#14663B]">
          <span>
            Discount{order.couponCode ? ` (${order.couponCode})` : ""}
          </span>
          <span className="font-semibold tabular-nums">- ₹{discount}</span>
        </div>
      )}
      <div className="mt-2 flex items-center justify-between rounded-xl bg-[#FFF0E2] px-3.5 py-2.5">
        <span className="font-bold text-[#241309]">
          {isPaid ? "Total Paid" : "Order Total"}
        </span>
        <span className="text-base font-extrabold tabular-nums text-[#241309]">
          {hasKnownPayable
            ? `₹${payable}${order.hasUnlistedRates ? "+" : ""}`
            : "In-store rates"}
        </span>
      </div>
    </div>
  );

  const renderOrderDetailsBody = () => (
    <dl className="divide-y divide-[#F3E9DE] text-sm">
      {order.branchName && (
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="inline-flex items-center gap-2 text-[#5A4A40]">
            <MapPin className="h-4 w-4 text-saffron" aria-hidden="true" />
            Branch
          </dt>
          <dd className="font-semibold text-[#241309]">{order.branchName}</dd>
        </div>
      )}
      <div className="flex items-center justify-between gap-3 py-2.5">
        <dt className="inline-flex items-center gap-2 text-[#5A4A40]">
          <Package className="h-4 w-4 text-saffron" aria-hidden="true" />
          Fulfillment
        </dt>
        <dd className="font-semibold text-[#241309]">
          {formatFulfillmentLabel(order.fulfillment)}
        </dd>
      </div>
      {paymentMethod && (
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="inline-flex items-center gap-2 text-[#5A4A40]">
            <CreditCard className="h-4 w-4 text-saffron" aria-hidden="true" />
            Payment
          </dt>
          <dd className="text-right font-semibold text-[#241309]">
            {paymentMethod}
            {paymentStatus ? (
              <span className="ml-1.5 text-xs font-medium text-[#6E5C50]">
                ({paymentStatus})
              </span>
            ) : null}
          </dd>
        </div>
      )}
      {order.deliveryAddress && (
        <div className="flex items-start justify-between gap-4 py-2.5">
          <dt className="inline-flex shrink-0 items-center gap-2 text-[#5A4A40]">
            <MapPin className="h-4 w-4 text-saffron" aria-hidden="true" />
            Address
          </dt>
          <dd className="text-right text-xs font-medium leading-relaxed text-[#241309]">
            {order.deliveryAddress}
          </dd>
        </div>
      )}
      {order.instructions && (
        <div className="py-2.5">
          <dt className="text-xs font-semibold text-[#5A4A40]">Note</dt>
          <dd className="mt-1 text-xs italic text-[#4A3B33]">
            {order.instructions}
          </dd>
        </div>
      )}
    </dl>
  );

  return (
    <div className="rounded-3xl border border-[#EFE3D7] bg-white shadow-[0_10px_28px_rgba(36,19,9,0.06)]">
      {/* Mobile drill-down bar */}
      {showBackButton && onBack && (
        <div className="flex items-center justify-between border-b border-[#F3E9DE] px-4 py-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2 text-sm font-bold text-[#241309] transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-saffron"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Orders</span>
          </button>
          {loadingDetail && (
            <Loader2 className="h-4 w-4 animate-spin text-saffron" aria-label="Updating status" />
          )}
        </div>
      )}

      <div className="p-5 sm:p-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F3E9DE] pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF1E6] text-saffron">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-sans text-lg font-extrabold tracking-tight text-[#241309] tabular-nums sm:text-[22px]">
                  Order {formatOrderDisplayId(order.id)}
                </h2>
                {loadingDetail && !showBackButton && (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin text-saffron"
                    aria-label="Updating status"
                  />
                )}
              </div>
              {placedLabel && (
                <p className="mt-0.5 text-xs text-[#6E5C50]">
                  Placed on {placedLabel}
                </p>
              )}
            </div>
          </div>
          <OrderStatusPill code={displayCode} fulfillment={order.fulfillment} />
        </div>

        {/* Order Progress */}
        <section aria-labelledby={`progress-heading-${order.id}`} className="mt-5">
          <h3
            id={`progress-heading-${order.id}`}
            className="text-sm font-bold text-[#241309]"
          >
            Order Progress
          </h3>
          <div className="mt-4">
            {isMobileMode ? (
              <VerticalStepper steps={steps} fulfillment={order.fulfillment} />
            ) : (
              <HorizontalStepper steps={steps} fulfillment={order.fulfillment} />
            )}
          </div>
        </section>

        {/* Dynamic Status Callout */}
        <div
          className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 ${calloutBg}`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs">
              <CalloutIcon icon={callout.icon} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#241309]">{callout.title}</p>
              <p className="text-xs text-[#5A4A40]">{callout.subtitle}</p>
            </div>
          </div>
          <Link
            href={trackingHref}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-saffron bg-white px-4 text-xs font-bold text-saffron transition hover:bg-saffron hover:text-white focus-visible:outline-2 focus-visible:outline-saffron"
          >
            <span>{callout.actionLabel}</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* Sections: expanded on desktop, native <details> accordions on mobile */}
        {isMobileMode ? (
          <div className="mt-5 divide-y divide-[#F0E4D8] border-y border-[#F0E4D8]">
            <details className="mfc-order-accordion group" open>
              <summary className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-3 text-sm font-bold text-[#241309] focus-visible:outline-2 focus-visible:outline-saffron">
                <span>Order Items ({lines.length})</span>
                <ChevronDown
                  className="mfc-accordion-chevron h-4 w-4 shrink-0 text-[#5A4A40]"
                  aria-hidden="true"
                />
              </summary>
              <div className="pb-3">{renderOrderItemsBody()}</div>
            </details>

            <details className="mfc-order-accordion group">
              <summary className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-3 text-sm font-bold text-[#241309] focus-visible:outline-2 focus-visible:outline-saffron">
                <span>Bill Summary</span>
                <ChevronDown
                  className="mfc-accordion-chevron h-4 w-4 shrink-0 text-[#5A4A40]"
                  aria-hidden="true"
                />
              </summary>
              <div className="pb-4 pt-1">{renderBillSummaryBody()}</div>
            </details>

            <details className="mfc-order-accordion group">
              <summary className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 py-3 text-sm font-bold text-[#241309] focus-visible:outline-2 focus-visible:outline-saffron">
                <span>Order Details</span>
                <ChevronDown
                  className="mfc-accordion-chevron h-4 w-4 shrink-0 text-[#5A4A40]"
                  aria-hidden="true"
                />
              </summary>
              <div className="pb-3">{renderOrderDetailsBody()}</div>
            </details>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <section className="border-t border-[#F3E9DE] pt-5">
              <h3 className="mb-2 text-sm font-bold text-[#241309]">
                Order Items
              </h3>
              {renderOrderItemsBody()}
            </section>

            <section className="border-t border-[#F3E9DE] pt-5">
              <h3 className="mb-3 text-sm font-bold text-[#241309]">
                Bill Summary
              </h3>
              {renderBillSummaryBody()}
            </section>

            <section className="border-t border-[#F3E9DE] pt-5">
              <h3 className="mb-1 text-sm font-bold text-[#241309]">
                Order Details
              </h3>
              {renderOrderDetailsBody()}
            </section>
          </div>
        )}

        {/* Action buttons */}
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#F3E9DE] pt-5">
          <button
            type="button"
            onClick={() => onReorder(order)}
            disabled={reordering || lines.length === 0}
            className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-saffron disabled:cursor-not-allowed disabled:opacity-60 ${
              isMobileMode
                ? "bg-saffron text-white hover:bg-saffron-deep"
                : "border border-saffron bg-white text-saffron hover:bg-saffron hover:text-white"
            }`}
          >
            {reordering ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{reordering ? "Adding…" : "Reorder"}</span>
          </button>

          <Link
            href="/contact"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-saffron bg-white text-sm font-bold text-saffron transition hover:bg-[#FFF5EC] focus-visible:outline-2 focus-visible:outline-saffron"
          >
            <Headphones className="h-4 w-4" aria-hidden="true" />
            <span>Need Help?</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

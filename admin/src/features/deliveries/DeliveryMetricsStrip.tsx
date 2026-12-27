"use client";

import React from "react";
import { Bike, ChevronRight, ListOrdered, Radio, Users } from "lucide-react";
import type { DeliveryMetrics } from "./deliveryTypes";

interface DeliveryMetricsStripProps {
  metrics: DeliveryMetrics;
  loading: boolean;
  onOpenActive: () => void;
  onOpenQueued: () => void;
  onOpenRiders: () => void;
  onOpenOnline: () => void;
}

export function DeliveryMetricsStrip({
  metrics,
  loading,
  onOpenActive,
  onOpenQueued,
  onOpenRiders,
  onOpenOnline,
}: DeliveryMetricsStripProps) {
  const cards = [
    {
      label: "Active Deliveries",
      value: metrics.activeDeliveries,
      icon: Bike,
      cardTone: "border-[#F3DFCC] bg-white hover:border-brand/40",
      iconWrap: "bg-brand-soft text-brand",
      chevron: "text-brand",
      onClick: onOpenActive,
    },
    {
      label: "Queued Orders",
      value: metrics.queuedOrders,
      icon: ListOrdered,
      cardTone: "border-[#DBEAFE] bg-white hover:border-[#60A5FA]/60",
      iconWrap: "bg-[#EFF6FF] text-[#1D4ED8]",
      chevron: "text-[#1D4ED8]",
      onClick: onOpenQueued,
    },
    {
      label: "Total Riders",
      value: metrics.totalRiders,
      icon: Users,
      cardTone: "border-[#EDE9FE] bg-white hover:border-[#A78BFA]/60",
      iconWrap: "bg-[#F5F3FF] text-[#6D28D9]",
      chevron: "text-[#6D28D9]",
      onClick: onOpenRiders,
    },
    {
      label: "Online",
      value: metrics.onlineRiders,
      icon: Radio,
      cardTone: "border-[#DCFCE7] bg-white hover:border-[#4ADE80]/70",
      iconWrap: "bg-[#EAF6EE] text-success",
      chevron: "text-success",
      onClick: onOpenOnline,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className={`group flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left shadow-[0_1px_4px_rgba(28,31,38,0.03)] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-4 sm:py-3.5 ${card.cardTone}`}
          >
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${card.iconWrap}`}
              >
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden={true} />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-extrabold leading-none tabular-nums text-ink sm:text-2xl">
                  {loading ? "—" : card.value}
                </p>
                <p className="mt-1 text-[11px] font-medium leading-tight text-muted sm:truncate sm:text-xs">
                  {card.label}
                </p>
              </div>
            </div>
            <ChevronRight
              className={`hidden h-4 w-4 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5 sm:block ${card.chevron}`}
              aria-hidden={true}
            />
          </button>
        );
      })}
    </div>
  );
}

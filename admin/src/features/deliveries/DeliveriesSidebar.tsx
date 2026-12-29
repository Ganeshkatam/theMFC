"use client";

import React from "react";
import {
  ClipboardList,
  Home,
  Settings,
  Truck,
  Users,
} from "lucide-react";
import type { DeliverySectionId } from "./deliveryTypes";

const NAV_ITEMS: Array<{
  id: DeliverySectionId;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { id: "overview", label: "Overview", icon: Home },
  { id: "live", label: "Live Deliveries", icon: Truck },
  { id: "riders", label: "Riders", icon: Users },
  { id: "assignments", label: "Assignments", icon: ClipboardList },
  { id: "settings", label: "Delivery Settings", icon: Settings },
];

interface DeliveriesSidebarProps {
  activeSection: DeliverySectionId;
  onSelect: (section: DeliverySectionId) => void;
  counts?: {
    live?: number;
    queued?: number;
    riders?: number;
  };
}

export function DeliveriesSidebar({
  activeSection,
  onSelect,
  counts,
}: DeliveriesSidebarProps) {
  const badgeFor = (id: DeliverySectionId): number | null => {
    if (!counts) return null;
    if (id === "live" && typeof counts.live === "number" && counts.live > 0) return counts.live;
    if (id === "assignments" && typeof counts.queued === "number" && counts.queued > 0)
      return counts.queued;
    if (id === "riders" && typeof counts.riders === "number" && counts.riders > 0)
      return counts.riders;
    return null;
  };

  return (
    <nav
      aria-label="Deliveries sections"
      className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
    >
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        const badge = badgeFor(item.id);
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => onSelect(item.id)}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
              active
                ? "border-transparent bg-brand text-white shadow-[0_2px_10px_rgba(240,90,10,0.22)]"
                : "border-border bg-white text-ink hover:bg-brand-soft/60 hover:text-brand"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
            <span>{item.label}</span>
            {badge !== null && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                  active ? "bg-white/25 text-white" : "bg-subtle text-ink"
                }`}
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

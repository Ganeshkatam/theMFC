"use client";

import React from "react";
import {
  CalendarClock,
  Clock,
  LayoutGrid,
  Settings,
  UtensilsCrossed,
} from "lucide-react";
import type { TablesSectionId } from "./tableTypes";

const NAV_ITEMS: Array<{
  id: TablesSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { id: "tables", label: "Dine-In Tables", icon: UtensilsCrossed },
  { id: "reservations", label: "Reservations", icon: CalendarClock },
  { id: "sessions", label: "Sessions", icon: Clock },
  { id: "layout", label: "Table Layout", icon: LayoutGrid },
  { id: "settings", label: "Settings", icon: Settings },
];

interface TablesSidebarProps {
  activeSection: TablesSectionId;
  onSelect: (section: TablesSectionId) => void;
  counts?: {
    pendingReservations?: number;
    openSessions?: number;
  };
}

export function TablesSidebar({
  activeSection,
  onSelect,
  counts,
}: TablesSidebarProps) {
  const badgeFor = (id: TablesSectionId): number | null => {
    if (!counts) return null;
    if (
      id === "reservations" &&
      typeof counts.pendingReservations === "number" &&
      counts.pendingReservations > 0
    ) {
      return counts.pendingReservations;
    }
    if (
      id === "sessions" &&
      typeof counts.openSessions === "number" &&
      counts.openSessions > 0
    ) {
      return counts.openSessions;
    }
    return null;
  };

  return (
    <>
      {/* Tablet portrait & mobile horizontal sub-navigation */}
      <nav
        aria-label="Tables and reservations sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar lg:hidden"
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

      {/* Desktop & tablet-landscape secondary sidebar */}
      <aside className="hidden w-60 shrink-0 lg:block">
        <div className="sticky top-[142px] rounded-2xl border border-border bg-white p-3 shadow-[0_1px_6px_rgba(28,31,38,0.03)]">
          <div className="flex items-center gap-2 border-b border-border/80 px-1.5 pb-3 pt-1">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <UtensilsCrossed className="h-4 w-4" aria-hidden={true} />
            </span>
            <p className="whitespace-nowrap text-[13px] font-bold tracking-tight text-ink">
              Tables &amp; Reservations
            </p>
          </div>

          <nav aria-label="Tables sidebar navigation" className="mt-3 space-y-1">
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
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                    active
                      ? "bg-brand font-semibold text-white shadow-[0_2px_10px_rgba(240,90,10,0.22)]"
                      : "font-medium text-ink/85 hover:bg-brand-soft/65 hover:text-brand"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-muted"}`}
                      aria-hidden={true}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badge !== null && (
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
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
        </div>
      </aside>
    </>
  );
}

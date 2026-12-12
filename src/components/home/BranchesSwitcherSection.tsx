"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Clock, MapPin, Navigation, Phone, ShieldCheck } from "lucide-react";
import type { Branch } from "@/lib/types";

export function BranchesSwitcherSection({
  branches,
}: {
  branches: Branch[];
}) {
  const [selectedId, setSelectedId] = useState(branches[0]?.id ?? "thagarapuvalasa");
  const active = branches.find((b) => b.id === selectedId) ?? branches[0];

  if (!active) return null;
  const liveStatus = active.liveStatus ?? {
    isOpen: false,
    label: "Call to confirm hours",
  };

  return (
    <section id="branches-panel" className="bg-ivory py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon">
              Visit Us in Visakhapatnam District
            </p>
            <h2 className="mt-1 font-serif text-3xl font-semibold text-espresso sm:text-4xl">
              Three Locations, One Standard
            </h2>
          </div>

          {/* Branch Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Branch locations"
            className="inline-flex flex-wrap gap-2 rounded-full border border-espresso/15 bg-parchment p-1.5"
          >
            {branches.map((branch) => {
              const isSelected = branch.id === active.id;
              return (
                <button
                  key={branch.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedId(branch.id)}
                  className={`relative rounded-full px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    isSelected ? "text-ivory" : "text-cocoa hover:text-espresso"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="branch-switcher-pill"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-full bg-maroon"
                    />
                  )}
                  <span className="relative z-10">{branch.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Spotlight Panel */}
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22 }}
            className="grid gap-8 rounded-2xl border border-espresso/15 bg-parchment/60 p-6 sm:p-8 lg:grid-cols-12"
          >
            {/* Left Location Info */}
            <div className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full border border-turmeric/60 bg-ivory px-3 py-1 text-xs font-semibold uppercase tracking-wider text-maroon">
                  {active.badge}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-espresso/15 bg-ivory px-3 py-1 text-xs font-medium text-espresso">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      liveStatus.isOpen ? "bg-leaf" : "bg-maroon"
                    }`}
                  />
                  {liveStatus.label}
                </span>
              </div>

              <div>
                <h3 className="font-serif text-2xl font-semibold text-espresso sm:text-3xl">
                  {active.name}
                </h3>
                <p className="mt-2 flex items-start gap-2 text-sm text-cocoa">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-maroon" />
                  <span>
                    {active.address} — PIN {active.pin}
                  </span>
                </p>
              </div>

              <div className="space-y-2 border-t border-espresso/10 pt-4 text-sm">
                <p className="flex items-start gap-2 text-espresso">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-maroon" />
                  <span>{active.hoursDetail}</span>
                </p>
                <p className="flex items-start gap-2 text-cocoa">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-leaf" />
                  <span>{active.ratingsSummary}</span>
                </p>
              </div>

              {/* Floors */}
              <div className="flex flex-wrap gap-2">
                {active.floors.map((floor) => (
                  <span
                    key={floor}
                    className="rounded-lg border border-espresso/15 bg-ivory px-3 py-1.5 text-xs font-medium text-espresso"
                  >
                    {floor}
                  </span>
                ))}
              </div>

              {active.note && (
                <p className="text-xs italic text-cocoa">{active.note}</p>
              )}
            </div>

            {/* Right Phone Routing & One-Tap Actions */}
            <div className="flex flex-col justify-between rounded-xl border border-espresso/15 bg-ivory p-5 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-cocoa">
                  Verified Phone Routing
                </p>
                <a
                  href={`tel:${active.primaryPhone.replace(/\s+/g, "")}`}
                  className="mt-2 block font-serif text-3xl font-semibold text-maroon tabular-nums hover:underline"
                >
                  {active.primaryPhone}
                </a>

                {active.secondaryPhones.length > 0 && (
                  <ul className="mt-4 space-y-2 border-t border-espresso/10 pt-4 text-xs text-cocoa">
                    {active.secondaryPhones.map((sp) => (
                      <li
                        key={sp.number}
                        className="flex items-center justify-between gap-2"
                      >
                        <span>{sp.label}</span>
                        <a
                          href={`tel:${sp.number.replace(/\s+/g, "")}`}
                          className="font-semibold text-espresso tabular-nums hover:text-maroon"
                        >
                          {sp.number}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <a
                  href={`tel:${active.primaryPhone.replace(/\s+/g, "")}`}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-maroon px-4 py-2.5 text-xs font-semibold text-ivory transition-colors hover:bg-maroon-deep sm:text-sm"
                >
                  <Phone className="h-4 w-4" />
                  Call Branch
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    active.googleMapsQuery
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-espresso/25 bg-parchment px-4 py-2.5 text-xs font-semibold text-espresso transition-colors hover:border-maroon hover:text-maroon sm:text-sm"
                >
                  <Navigation className="h-4 w-4" />
                  Directions
                </a>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

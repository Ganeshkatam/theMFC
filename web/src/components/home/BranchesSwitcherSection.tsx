"use client";

import React, { useRef, useState } from "react";
import { Clock, MapPin, Navigation, Phone, ShieldCheck } from "lucide-react";
import { BranchMap } from "@/components/BranchMap";
import { gsap, useGSAP } from "@/lib/gsap";
import type { Branch } from "@/lib/types";

export function BranchesSwitcherSection({
  branches,
}: {
  branches: Branch[];
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState(branches[0]?.id ?? "thagarapuvalasa");
  const active = branches.find((b) => b.id === selectedId) ?? branches[0];

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(panelRef.current, {
          opacity: 0,
          y: 10,
          duration: 0.24,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
      });
    },
    { dependencies: [selectedId], revertOnUpdate: true }
  );

  if (!active) return null;
  const liveStatus = active.liveStatus ?? {
    isOpen: false,
    label: "Call to confirm hours",
  };

  return (
    <section id="branches-panel" className="bg-ivory py-16 sm:py-20">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-maroon">
              Visit Us in Visakhapatnam District
            </p>
            <h2 className="mt-1.5 font-serif text-3xl font-semibold text-espresso sm:text-4xl">
              Three Locations, One Standard
            </h2>
          </div>

          {/* Branch Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Branch locations"
            className="inline-flex flex-wrap gap-1.5 rounded-xl border border-border-warm bg-surface p-1"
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
                  className={`relative rounded-[8px] px-4 py-2 text-xs font-semibold transition-colors duration-200 sm:text-sm ${
                    isSelected
                      ? "bg-maroon text-cream"
                      : "text-grey hover:text-charcoal"
                  }`}
                >
                  <span className="relative z-10">{branch.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Spotlight Panel */}
        <div
          ref={panelRef}
          key={active.id}
          className="grid gap-8 rounded-[16px] border border-border-warm bg-surface p-6 shadow-xs sm:p-8 lg:grid-cols-12"
        >
            {/* Left Location Info */}
            <div className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-md border border-turmeric/40 bg-parchment px-2.5 py-1 text-xs font-semibold text-maroon">
                  {active.badge}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border-warm bg-ivory px-2.5 py-1 text-xs font-medium text-espresso">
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

              <div className="space-y-2 border-t border-border-warm pt-4 text-sm">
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
                    className="rounded-lg border border-border-warm bg-ivory px-3 py-1.5 text-xs font-medium text-espresso"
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
            <div className="flex flex-col justify-between gap-5 rounded-xl border border-border-warm bg-parchment/70 p-6 lg:col-span-5">
              <div className="overflow-hidden rounded-lg border border-border-warm bg-surface">
                <img
                  src={active.imageUrl || "/images/hero-spread.webp"}
                  alt={active.name}
                  loading="lazy"
                  className="h-40 w-full object-cover"
                />
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-cocoa">
                  Verified Phone Routing
                </p>
                <a
                  href={`tel:${active.primaryPhone.replace(/\s+/g, "")}`}
                  className="mt-2 block text-2xl font-bold tracking-tight text-maroon tabular-nums hover:underline"
                >
                  {active.primaryPhone}
                </a>

                {active.secondaryPhones.length > 0 && (
                  <ul className="mt-4 space-y-2 border-t border-border-warm pt-4 text-xs text-cocoa">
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
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-maroon px-4 py-2.5 text-xs font-semibold text-ivory transition-colors hover:bg-maroon-deep sm:text-sm"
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
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-border-warm bg-surface px-4 py-2.5 text-xs font-semibold text-espresso transition-colors hover:border-maroon hover:text-maroon sm:text-sm"
                >
                  <Navigation className="h-4 w-4" />
                  Directions
                </a>
              </div>
            </div>
        </div>

        <div className="mt-6">
          <BranchMap
            branches={branches}
            selectedBranchId={active.id}
            heightClass="h-[280px]"
          />
        </div>
      </div>
    </section>
  );
}

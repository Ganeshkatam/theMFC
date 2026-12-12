"use client";

import React, { useState } from "react";
import { Cake, MessageCircle, Users } from "lucide-react";
import type { Branch } from "@/lib/types";

type InquiryMode = "cake" | "catering";

export function CateringCakesBand({ branches }: { branches: Branch[] }) {
  const [mode, setMode] = useState<InquiryMode>("cake");
  const [branchId, setBranchId] = useState("thagarapuvalasa");

  // Custom Cake fields
  const [cakeWeight, setCakeWeight] = useState("1 kg");
  const [cakeFlavor, setCakeFlavor] = useState("Pineapple / Classic Cream");
  const [cakeDate, setCakeDate] = useState("");

  // Catering fields
  const [guestCount, setGuestCount] = useState("50–100 Guests");
  const [eventType, setEventType] = useState("Family Function / Birthday");
  const [cateringDate, setCateringDate] = useState("");

  const activeBranch = branches.find((b) => b.id === branchId) ?? branches[0];

  const buildInquiryUrl = () => {
    const phone = activeBranch?.whatsappPhone || "918083444888";
    const lines =
      mode === "cake"
        ? [
            "Namaskaram Sri Manikanta Bakery!",
            `I would like to inquire about a *Custom Celebration Cake* at *${activeBranch.shortName}*:`,
            `• Weight: ${cakeWeight}`,
            `• Flavor / Style: ${cakeFlavor}`,
            cakeDate ? `• Needed On: ${cakeDate}` : "• Date: To be confirmed",
            "",
            "Please share availability and per-kg rate.",
          ]
        : [
            "Namaskaram Sri Manikanta Sweets Bakery & Catering LLP!",
            `I would like to inquire about *Bulk / Event Catering* via *${activeBranch.shortName}*:`,
            `• Estimated Headcount: ${guestCount}`,
            `• Event Type: ${eventType}`,
            cateringDate ? `• Event Date: ${cateringDate}` : "• Date: To be confirmed",
            "",
            "Please share menu packages and terms.",
          ];

    return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  return (
    <section className="relative overflow-hidden border-b border-turmeric/20 bg-espresso py-16 text-ivory sm:py-20">
      {/* Subtle heritage maroon accent band on top-left */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-0 h-full w-1/3 bg-maroon/35"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8">
        {/* Left Editorial Column */}
        <div className="lg:col-span-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-turmeric-soft">
            Celebrations &amp; Gatherings
          </p>
          <h2 className="mt-2 font-serif text-3xl font-semibold leading-tight text-ivory sm:text-4xl lg:text-5xl">
            Custom Birthday Cakes &amp; Event Catering
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-ivory/80 sm:text-base">
            From custom celebration cakes and festive sweet boxes (Ganesh Chaturthi, Dussehra, Varalakshmi Vratham) to bulk catering for weddings and family gatherings across Bheemunipatnam.
          </p>

          <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-ivory/15 pt-6 text-sm">
            <div>
              <dt className="text-xs uppercase tracking-wider text-turmeric-soft">
                Custom Bakery
              </dt>
              <dd className="mt-1 text-ivory/90">
                Rose Cake, Plum Cake, Custom Birthday Cakes &amp; Party Boxes
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wider text-turmeric-soft">
                Bulk Catering
              </dt>
              <dd className="mt-1 text-ivory/90">
                Andhra Sweets, Biryani Buckets, North Indian &amp; Chaat Counters
              </dd>
            </div>
          </dl>
        </div>

        {/* Right Offset Step-Free Inquiry Builder */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-turmeric/35 bg-ivory p-6 text-espresso shadow-xl sm:p-8">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-2 rounded-full border border-espresso/15 bg-parchment p-1">
              <button
                type="button"
                onClick={() => setMode("cake")}
                className={`inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  mode === "cake"
                    ? "bg-maroon text-ivory"
                    : "text-cocoa hover:text-espresso"
                }`}
              >
                <Cake className="h-4 w-4" />
                Custom Cake
              </button>
              <button
                type="button"
                onClick={() => setMode("catering")}
                className={`inline-flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  mode === "catering"
                    ? "bg-maroon text-ivory"
                    : "text-cocoa hover:text-espresso"
                }`}
              >
                <Users className="h-4 w-4" />
                Bulk Catering
              </button>
            </div>

            <div className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="inquiry-branch"
                  className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                >
                  Preferred Branch
                </label>
                <select
                  id="inquiry-branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-parchment/50 px-3 py-2.5 text-sm font-medium text-espresso focus:border-maroon focus:outline-none"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.shortName} ({b.primaryPhone})
                    </option>
                  ))}
                </select>
              </div>

              {mode === "cake" ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="cake-weight"
                        className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                      >
                        Weight
                      </label>
                      <select
                        id="cake-weight"
                        value={cakeWeight}
                        onChange={(e) => setCakeWeight(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-parchment/50 px-3 py-2.5 text-sm text-espresso focus:border-maroon focus:outline-none"
                      >
                        <option value="0.5 kg">0.5 kg</option>
                        <option value="1 kg">1 kg</option>
                        <option value="2 kg">2 kg</option>
                        <option value="3+ kg (Tiered)">3+ kg (Tiered)</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="cake-date"
                        className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                      >
                        Pickup Date
                      </label>
                      <input
                        id="cake-date"
                        type="date"
                        value={cakeDate}
                        onChange={(e) => setCakeDate(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-parchment/50 px-3 py-2.5 text-sm text-espresso focus:border-maroon focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="cake-flavor"
                      className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                    >
                      Flavor or Design Note
                    </label>
                    <input
                      id="cake-flavor"
                      type="text"
                      value={cakeFlavor}
                      onChange={(e) => setCakeFlavor(e.target.value)}
                      placeholder="e.g., Chocolate Truffle, Rose Cake, Eggless"
                      className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-parchment/50 px-3 py-2.5 text-sm text-espresso focus:border-maroon focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="catering-guests"
                        className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                      >
                        Estimated Headcount
                      </label>
                      <select
                        id="catering-guests"
                        value={guestCount}
                        onChange={(e) => setGuestCount(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-parchment/50 px-3 py-2.5 text-sm text-espresso focus:border-maroon focus:outline-none"
                      >
                        <option value="30–50 Guests">30–50 Guests</option>
                        <option value="50–100 Guests">50–100 Guests</option>
                        <option value="100–250 Guests">100–250 Guests</option>
                        <option value="250+ Guests">250+ Guests</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="catering-date"
                        className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                      >
                        Event Date
                      </label>
                      <input
                        id="catering-date"
                        type="date"
                        value={cateringDate}
                        onChange={(e) => setCateringDate(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-parchment/50 px-3 py-2.5 text-sm text-espresso focus:border-maroon focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="catering-event"
                      className="block text-xs font-semibold uppercase tracking-wider text-cocoa"
                    >
                      Occasion &amp; Preferences
                    </label>
                    <input
                      id="catering-event"
                      type="text"
                      value={eventType}
                      onChange={(e) => setEventType(e.target.value)}
                      placeholder="e.g., Wedding, Housewarming, Festive Sweet Boxes"
                      className="mt-1.5 w-full rounded-lg border border-espresso/20 bg-parchment/50 px-3 py-2.5 text-sm text-espresso focus:border-maroon focus:outline-none"
                    />
                  </div>
                </>
              )}

              <a
                href={buildInquiryUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-maroon px-6 py-3 text-sm font-semibold text-ivory transition-colors hover:bg-maroon-deep"
              >
                <MessageCircle className="h-4 w-4" />
                Send {mode === "cake" ? "Cake" : "Catering"} Inquiry on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

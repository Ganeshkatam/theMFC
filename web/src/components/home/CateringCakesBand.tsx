"use client";

import React, { useState } from "react";
import { Cake, MessageCircle, Users } from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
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
    <section className="relative overflow-hidden bg-white pb-20 pt-12 sm:pb-24 sm:pt-16">
      <div className="mx-auto grid max-w-[1440px] items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10">
        {/* Left Editorial Column */}
        <div className="lg:col-span-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">
            Catering &amp; Celebrations
          </p>
          <h2 className="mt-1.5 font-serif text-3xl font-bold leading-tight text-charcoal sm:text-4xl">
            Custom Cakes &amp; Event Catering
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-grey sm:text-base">
            From custom birthday cakes and festive sweet boxes (Ganesh Chaturthi, Dussehra, Varalakshmi Vratham) to bulk catering for weddings and family gatherings across Bheemunipatnam.
          </p>

          <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border-warm pt-5 text-sm">
            <div className="rounded-[12px] bg-parchment p-4">
              <dt className="text-xs font-semibold uppercase tracking-wider text-maroon">
                Custom Cakes
              </dt>
              <dd className="mt-1 text-xs text-grey">
                Rose Cake, Plum Cake, Custom Birthday Cakes &amp; Party Boxes
              </dd>
            </div>
            <div className="rounded-[12px] bg-parchment p-4">
              <dt className="text-xs font-semibold uppercase tracking-wider text-maroon">
                Catering
              </dt>
              <dd className="mt-1 text-xs text-grey">
                Andhra Sweets, Biryani Buckets, North Indian &amp; Chaat Counters
              </dd>
            </div>
          </dl>
        </div>

        {/* Right Offset Step-Free Inquiry Builder */}
        <div className="lg:col-span-6">
          <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-parchment/60 p-6 text-charcoal sm:p-8">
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
                <CustomSelect
                  id="inquiry-branch"
                  ariaLabel="Preferred Branch"
                  className="mt-1.5"
                  value={branchId}
                  onChange={setBranchId}
                  options={branches.map((b) => ({
                    value: b.id,
                    label: `${b.shortName} (${b.primaryPhone})`,
                  }))}
                />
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
                      <CustomSelect
                        id="cake-weight"
                        ariaLabel="Weight"
                        className="mt-1.5"
                        value={cakeWeight}
                        onChange={setCakeWeight}
                        options={[
                          { value: "0.5 kg", label: "0.5 kg" },
                          { value: "1 kg", label: "1 kg" },
                          { value: "2 kg", label: "2 kg" },
                          { value: "3+ kg (Tiered)", label: "3+ kg (Tiered)" },
                        ]}
                      />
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
                      <CustomSelect
                        id="catering-guests"
                        ariaLabel="Estimated Headcount"
                        className="mt-1.5"
                        value={guestCount}
                        onChange={setGuestCount}
                        options={[
                          { value: "30–50 Guests", label: "30–50 Guests" },
                          { value: "50–100 Guests", label: "50–100 Guests" },
                          { value: "100–250 Guests", label: "100–250 Guests" },
                          { value: "250+ Guests", label: "250+ Guests" },
                        ]}
                      />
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

      {/* Organic Wave Transition into Heritage Strip */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden leading-none text-parchment"
      >
        <svg
          viewBox="0 0 1440 80"
          preserveAspectRatio="none"
          className="block h-12 w-full sm:h-16"
        >
          <path
            d="M0,44 C360,82 720,8 1080,42 C1260,58 1360,34 1440,24 L1440,80 L0,80 Z"
            fill="currentColor"
          />
        </svg>
      </div>
    </section>
  );
}

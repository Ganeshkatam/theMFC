import type { Metadata } from "next";
import { Clock, Factory, MapPin, Navigation, Phone } from "lucide-react";
import { BranchMap } from "@/components/BranchMap";
import { readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Branches & Visit Info",
  description:
    "Verified addresses, operating hours, and phone numbers for MFC & Sri Manikanta Sweets & Bakery in Thagarapuvalasa, Sangivalasa, and Pydibhimavaram.",
};

export default async function BranchesPage() {
  const store = await readStore();
  const branches = store.branches;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-10">
      <header className="mb-10 border-b border-espresso/10 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon">
          Locations &amp; Timings
        </p>
        <h1 className="mt-1 font-serif text-4xl font-semibold text-espresso sm:text-5xl">
          Visit MFC &amp; Sri Manikanta
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-cocoa">
          Three verified outlets serving Bheemunipatnam, Thagarapuvalasa, Sangivalasa, and Pydibhimavaram, backed by our local manufacturing unit.
        </p>
      </header>

      <div className="mb-8">
        <BranchMap branches={branches} heightClass="h-[340px]" />
      </div>

      <div className="space-y-6">
        {branches.map((branch) => (
          <article
            key={branch.id}
            className="grid gap-6 rounded-2xl border border-espresso/15 bg-parchment/55 p-6 sm:p-8 lg:grid-cols-12"
          >
            <div className="overflow-hidden rounded-xl border border-espresso/10 bg-ivory lg:col-span-3">
              <img
                src={branch.imageUrl || "/images/hero-spread.webp"}
                alt={branch.name}
                loading="lazy"
                className="h-48 w-full object-cover lg:h-full"
              />
            </div>

            <div className="space-y-3 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full border border-turmeric/60 bg-ivory px-3 py-0.5 text-xs font-semibold uppercase tracking-wider text-maroon">
                  {branch.badge}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-espresso/15 bg-ivory px-3 py-0.5 text-xs font-medium text-espresso">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      branch.liveStatus?.isOpen ? "bg-leaf" : "bg-maroon"
                    }`}
                  />
                  {branch.liveStatus?.label ?? "Call to confirm hours"}
                </span>
              </div>

              <h2 className="font-serif text-2xl font-semibold text-espresso sm:text-3xl">
                {branch.name}
              </h2>

              <p className="flex items-start gap-2 text-sm text-cocoa">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-maroon" />
                <span>
                  {branch.address} — PIN {branch.pin}
                </span>
              </p>

              <p className="flex items-start gap-2 text-sm text-espresso">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-maroon" />
                <span>{branch.hoursDetail}</span>
              </p>

              <p className="text-xs font-medium text-cocoa">{branch.ratingsSummary}</p>

              <div className="flex flex-wrap gap-2 pt-1">
                {branch.floors.map((f) => (
                  <span
                    key={f}
                    className="rounded-lg border border-espresso/15 bg-ivory px-3 py-1 text-xs font-medium text-espresso"
                  >
                    {f}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-espresso/15 bg-ivory p-5 lg:col-span-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-cocoa">
                  Direct Line
                </p>
                <a
                  href={`tel:${branch.primaryPhone.replace(/\s+/g, "")}`}
                  className="mt-1 block font-serif text-2xl font-semibold text-maroon tabular-nums hover:underline"
                >
                  {branch.primaryPhone}
                </a>
                {branch.secondaryPhones.length > 0 && (
                  <ul className="mt-3 space-y-1.5 border-t border-espresso/10 pt-3 text-xs text-cocoa">
                    {branch.secondaryPhones.map((sp) => (
                      <li key={sp.number} className="flex justify-between gap-2">
                        <span>{sp.label}</span>
                        <a
                          href={`tel:${sp.number.replace(/\s+/g, "")}`}
                          className="font-semibold text-espresso tabular-nums"
                        >
                          {sp.number}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <a
                  href={`tel:${branch.primaryPhone.replace(/\s+/g, "")}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-maroon px-4 py-2 text-xs font-semibold text-ivory hover:bg-maroon-deep"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Call
                </a>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    branch.googleMapsQuery
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full border border-espresso/20 bg-parchment px-4 py-2 text-xs font-semibold text-espresso hover:border-maroon hover:text-maroon"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Directions
                </a>
              </div>
            </div>
          </article>
        ))}

        {/* Local Manufacturing Unit */}
        <article className="rounded-2xl border border-turmeric/40 bg-ivory p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-parchment text-maroon">
              <Factory className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-maroon">
                Manufacturing Unit · No Walk-In Retail
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-espresso">
                Sri Manikanta Sweets Factory
              </h2>
              <p className="mt-1 text-sm text-cocoa">
                Located near Shivalayam Temple, Thagarapuvalasa. Produces our traditional sweets, savories, and bakery goods locally (16 Google Reviews · 5.0★).
              </p>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import { readStore } from "@/lib/store";
import { CateringCakesBand } from "@/components/home/CateringCakesBand";

export const metadata: Metadata = {
  title: "Bulk & Event Catering",
  description:
    "Event catering, festive sweet boxes, and bulk orders by Sri Manikanta Sweets Bakery and Catering LLP (GSTIN 37AEDFS6983B1ZS).",
};

export default async function CateringPage() {
  const store = await readStore();

  return (
    <div>
      <section className="border-b border-espresso/10 bg-ivory py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-maroon">
            Sri Manikanta Sweets Bakery &amp; Catering LLP
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold text-espresso sm:text-5xl">
            Event Catering &amp; Festive Bulk Orders
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-cocoa sm:text-base">
            We cater birthdays, weddings, and community celebrations across Bheemunipatnam, Thagarapuvalasa, Sangivalasa, and Pydibhimavaram—alongside festive sweet box packing for Ganesh Chaturthi, Dussehra, and Varalakshmi Vratham.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-espresso/15 bg-parchment/60 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-maroon">
                Registered LLP
              </p>
              <p className="mt-1 text-sm font-semibold text-espresso">
                {store.brand.legalName}
              </p>
              <p className="mt-1 text-xs text-cocoa">GSTIN: {store.brand.gstin}</p>
            </div>
            <div className="rounded-xl border border-espresso/15 bg-parchment/60 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-maroon">
                B2B Representative
              </p>
              <p className="mt-1 text-sm font-semibold text-espresso">
                {store.brand.representative.name}
              </p>
              <a
                href={`tel:${store.brand.representative.phone.replace(/\s+/g, "")}`}
                className="mt-1 block text-xs font-medium text-maroon hover:underline"
              >
                {store.brand.representative.phone}
              </a>
            </div>
            <div className="rounded-xl border border-espresso/15 bg-parchment/60 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-maroon">
                Direct Email &amp; B2B
              </p>
              <a
                href={`mailto:${store.brand.email}`}
                className="mt-1 block text-sm font-semibold text-espresso hover:text-maroon"
              >
                {store.brand.email}
              </a>
              <a
                href={store.brand.socials.indiamart}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block text-xs font-medium text-maroon hover:underline"
              >
                View IndiaMART Catalog →
              </a>
            </div>
          </div>
        </div>
      </section>

      <CateringCakesBand branches={store.branches} />
    </div>
  );
}

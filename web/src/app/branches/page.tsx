import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  Bike,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  FolderCheck,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  QrCode,
  ShoppingBag,
  Store,
  Utensils,
  UtensilsCrossed,
} from "lucide-react";
import { BranchMap } from "@/components/BranchMap";
import { readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Locations & Branches",
  description:
    "Find your nearest Manikanta Food Court (MFC) branch. View addresses, operating hours, directions, and available dining and delivery services.",
};

const SERVICES = [
  { title: "Dine-in", shortTitle: "Dine-in", Icon: Utensils, href: "/reservations" },
  { title: "Pickup", shortTitle: "Pickup", Icon: ShoppingBag, href: "/menu" },
  { title: "Home Delivery", shortTitle: "Delivery", Icon: Bike, href: "/menu" },
  {
    title: "Table Reservations",
    shortTitle: "Reservations",
    Icon: CalendarDays,
    href: "/reservations",
  },
  { title: "QR Ordering", shortTitle: "QR Ordering", Icon: QrCode, href: "/qr" },
] as const;

const STEPS = [
  {
    number: 1,
    title: "Choose Your Food",
    shortTitle: "Choose Food",
    description: "Browse the menu and add items.",
    Icon: UtensilsCrossed,
  },
  {
    number: 2,
    title: "Choose Your Branch",
    shortTitle: "Choose Branch",
    description: "Select the nearest available branch for your order.",
    Icon: MapPin,
  },
  {
    number: 3,
    title: "Select Fulfilment",
    shortTitle: "Select Fulfilment",
    description: "Dine-in, Pickup or Home Delivery.",
    Icon: FolderCheck,
  },
  {
    number: 4,
    title: "Enjoy at MFC",
    shortTitle: "Enjoy at MFC",
    description: "We prepare and serve your order at the selected branch.",
    Icon: CheckCircle2,
  },
] as const;

function digitsOnly(phone?: string | null): string {
  return String(phone || "").replace(/\D/g, "");
}

function buildMapsUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export default async function BranchesPage() {
  const store = await readStore();
  const branches = store.branches;
  const flagship = branches[0];
  const fullMapUrl = flagship
    ? buildMapsUrl(
        flagship.googleMapsQuery ||
          `${flagship.name} ${flagship.address} ${flagship.pin}`
      )
    : "";

  return (
    <div className="min-h-[80vh] overflow-x-clip bg-[#FCF6EA] text-[#241309]">
      {/* Hero Band */}
      <section
        aria-labelledby="locations-hero-heading"
        className="bg-[linear-gradient(180deg,#FFF5E8_0%,#FCF6EA_100%)]"
      >
        <div className="mx-auto grid w-full max-w-[1920px] items-center gap-5 px-3 pb-5 pt-6 sm:px-5 sm:pb-6 sm:pt-7 lg:grid-cols-12 lg:px-6 lg:pb-6 lg:pt-7 xl:px-7">
          <div className="lg:col-span-7">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#D94F04]">
              Locations
            </p>
            <h1
              id="locations-hero-heading"
              className="mt-1.5 text-balance font-serif text-[36px] font-bold leading-tight tracking-tight text-[#241309] sm:text-[46px] lg:text-[52px]"
            >
              Our Branches
            </h1>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[#4E433A] sm:text-[16px]">
              Visit, order, or reserve at your nearest MFC.
              {branches.length > 0 && (
                <>
                  {" "}
                  We currently serve from {branches.length}{" "}
                  {branches.length === 1 ? "location" : "locations"}.
                </>
              )}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a
                href="#our-branches-heading"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-6 text-sm font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.24)] transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                View Branches
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
              <a
                href="#find-us-map"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-[1.5px] border-[#D98249] bg-[#FFFCF8] px-6 text-sm font-bold text-[#C2410C] transition hover:bg-[#FFF1E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <MapIcon className="h-4 w-4" aria-hidden="true" />
                Open Map
              </a>
            </div>
          </div>

          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <Image
              src="/images/empty/no-addresses.webp"
              alt="Folded map with MFC location pin"
              width={1149}
              height={854}
              priority
              unoptimized
              className="h-auto w-full max-w-[230px] select-none object-contain sm:max-w-[280px] lg:max-w-[300px]"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1920px] space-y-6 px-3 pb-10 sm:px-5 sm:pb-12 lg:space-y-7 lg:px-6 lg:pb-14 xl:px-7">
        {/* Compact Horizontal Services Strip (all 5 in one row on tablet/desktop, swipeable on narrow mobile) */}
        <nav
          aria-label="Available branch services"
          className="no-scrollbar flex divide-x divide-[#F0E2D3] overflow-x-auto overscroll-x-contain rounded-[20px] border border-[#EEDEC9] bg-[#FFFCF8] shadow-[0_6px_20px_rgba(36,19,9,0.04)] lg:grid lg:grid-cols-5 lg:overflow-visible"
        >
          {SERVICES.map(({ title, shortTitle, Icon, href }) => (
            <Link
              key={title}
              href={href}
              className="group flex min-w-[92px] flex-1 shrink-0 flex-col items-center justify-center gap-1.5 px-3 py-4 text-center transition hover:bg-[#FFF5E8]/70 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-saffron sm:min-w-0"
            >
              <Icon
                className="h-6 w-6 text-[#D94F04] transition-transform group-hover:scale-105"
                strokeWidth={1.85}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap text-[11.5px] font-bold text-[#241309] lg:hidden">
                {shortTitle}
              </span>
              <span className="hidden whitespace-nowrap text-[13px] font-bold text-[#241309] lg:inline">
                {title}
              </span>
            </Link>
          ))}
        </nav>

        {/* Two-Column Body: Branches (Left) + How It Works (Right) */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* Left: Participating Branches (backend-driven) */}
          <section
            aria-labelledby="our-branches-heading"
            className="min-w-0"
          >
            <h2
              id="our-branches-heading"
              className="scroll-mt-24 font-serif text-[26px] font-bold leading-tight text-[#241309] sm:text-[30px]"
            >
              Our Branches
            </h2>
            <p className="mt-1 text-sm text-[#574E45]">
              Explore our branches, services and directions.
            </p>

            <div className="mt-4 space-y-4">
              {branches.map((branch) => {
                const waDigits = digitsOnly(branch.whatsappPhone || branch.primaryPhone);
                const waUrl = waDigits ? `https://wa.me/${waDigits}` : "";
                const mapsUrl = buildMapsUrl(
                  branch.googleMapsQuery ||
                    `${branch.name} ${branch.address} ${branch.pin}`
                );
                const hasDineIn = branch.floors.some((f) =>
                  /restaurant|food court|dining|floor/i.test(f)
                );

                return (
                  <article
                    key={branch.id}
                    className="group flex flex-col gap-4 rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-4 shadow-[0_6px_22px_rgba(36,19,9,0.04)] transition hover:border-[#D98249] sm:flex-row sm:items-center sm:gap-5 sm:p-5"
                  >
                    {/* Branch Photo (strictly backend imageUrl; neutral placeholder if unset) */}
                    <Link
                      href={`/branches/${branch.slug}`}
                      aria-label={`View ${branch.shortName || branch.name} details`}
                      className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-2xl border border-[#EFE1D2] bg-[#F8EFE4] sm:w-[220px] lg:w-[240px] xl:w-[270px]"
                    >
                      {branch.imageUrl ? (
                        <img
                          src={branch.imageUrl}
                          alt={branch.name}
                          loading="lazy"
                          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#9A5B2C]">
                          <Store
                            className="h-9 w-9 opacity-75"
                            strokeWidth={1.6}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-semibold text-[#6E5643]">
                            {branch.shortName || branch.name}
                          </span>
                        </div>
                      )}
                    </Link>

                    {/* Details */}
                    <div className="min-w-0 flex-1 xl:flex xl:items-center xl:justify-between xl:gap-6">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/branches/${branch.slug}`}
                          className="font-serif text-[22px] font-bold leading-snug text-[#241309] transition-colors hover:text-[#C2410C] sm:text-2xl"
                        >
                          {branch.shortName || branch.name}
                        </Link>

                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          {branch.badge && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FCE8D5] px-2.5 py-0.5 text-[11px] font-bold text-[#9A3412]">
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              {branch.badge}
                            </span>
                          )}
                          {branch.liveStatus && (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EEDEC9] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#3D2E25]">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  branch.liveStatus.isOpen ? "bg-leaf" : "bg-[#DC2626]"
                                }`}
                              />
                              {branch.liveStatus.label}
                            </span>
                          )}
                        </div>

                        {branch.hoursSummary && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-[#6E6055]">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                            <span>{branch.hoursSummary}</span>
                          </p>
                        )}

                        {/* Compact Services List */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-[#3D2E25]">
                          {hasDineIn && (
                            <span className="inline-flex items-center gap-1.5">
                              <Utensils className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                              Dine-in
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5">
                            <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                            Pickup
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Bike className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                            Home Delivery
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#D94F04]" aria-hidden="true" />
                            Reservations
                          </span>
                        </div>
                      </div>

                      {/* Action Pills */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-2.5 xl:mt-0 xl:shrink-0">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#2C9A4C] bg-white px-4 text-xs font-bold text-[#1B7A37] transition hover:bg-[#ECF9F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C9A4C]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            WhatsApp
                          </a>
                        )}
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#D98249] bg-white px-4 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF1E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
                        >
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          Get Directions
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </div>

                    {/* Right Arrow */}
                    <Link
                      href={`/branches/${branch.slug}`}
                      aria-label={`Open ${branch.shortName || branch.name} page`}
                      className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#D94F04] transition hover:bg-[#FCE8D5] sm:flex"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Right / Bottom: How It Works (Horizontal cards on mobile/tablet, Vertical timeline on desktop) */}
          <aside
            aria-labelledby="how-it-works-heading"
            className="min-w-0 rounded-[24px] border border-[#EEDEC9] bg-[#FFF4E6] p-5 shadow-[0_6px_22px_rgba(36,19,9,0.035)] sm:p-6"
          >
            <h2
              id="how-it-works-heading"
              className="font-serif text-[24px] font-bold leading-tight text-[#241309]"
            >
              How It Works
            </h2>
            <p className="mt-1 hidden text-[13px] leading-relaxed text-[#574E45] lg:block">
              Order or plan your visit in four simple steps.
            </p>

            {/* Mobile & Tablet Compact Horizontal Step Row */}
            <ol className="no-scrollbar mt-4 flex items-stretch gap-2 overflow-x-auto overscroll-x-contain pb-1 lg:hidden">
              {STEPS.map(({ number, shortTitle, Icon }, idx) => (
                <li key={number} className="flex shrink-0 items-center gap-2 sm:flex-1 sm:shrink">
                  <div className="flex min-w-[106px] flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-[#F0E0CE] bg-[#FFFCF8] px-3 py-4 text-center shadow-[0_2px_10px_rgba(36,19,9,0.03)] sm:min-w-0">
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF0E0] text-[#D94F04]"
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.9} />
                    </span>
                    <span className="text-[11.5px] font-bold leading-tight text-[#241309]">
                      {shortTitle}
                    </span>
                  </div>
                  {idx < STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-sm font-bold text-[#D98249]"
                    >
                      →
                    </span>
                  )}
                </li>
              ))}
            </ol>

            {/* Desktop Vertical Timeline */}
            <ol className="relative mt-5 hidden space-y-5 lg:block">
              {STEPS.map(({ number, title, description, Icon }, idx) => (
                <li key={number} className="relative flex items-start gap-3.5">
                  {idx < STEPS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-3.5 top-8 h-[calc(100%+4px)] w-px bg-[#E6C5A4]"
                    />
                  )}
                  <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EA580C] text-xs font-bold text-white tabular-nums shadow-xs">
                    {number}
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#D94F04] shadow-[0_2px_8px_rgba(36,19,9,0.05)]"
                  >
                    <Icon className="h-[18px] w-[18px]" strokeWidth={1.85} />
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <h3 className="text-[14px] font-bold text-[#241309]">
                      {title}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#574E45]">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        </div>

        {/* Bottom Find Us on Map Card */}
        <section
          id="find-us-map"
          aria-labelledby="find-us-map-heading"
          className="scroll-mt-24 grid gap-5 overflow-hidden rounded-[24px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_8px_28px_rgba(36,19,9,0.045)] sm:p-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-center lg:gap-6 xl:grid-cols-[340px_minmax(0,1fr)]"
        >
          <div>
            <h2
              id="find-us-map-heading"
              className="font-serif text-[26px] font-bold leading-tight text-[#241309] sm:text-[30px]"
            >
              Find Us on Map
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#574E45]">
              Get directions to our branches and plan your visit.
            </p>
            {fullMapUrl && (
              <a
                href={fullMapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-6 text-sm font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.24)] transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                <MapIcon className="h-4 w-4" aria-hidden="true" />
                Open Full Map
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            )}
          </div>

          <div className="min-w-0 overflow-hidden rounded-2xl border border-[#EFE1D2]">
            <BranchMap branches={branches} heightClass="h-[260px] sm:h-[300px] lg:h-[320px]" />
          </div>
        </section>
      </div>
    </div>
  );
}

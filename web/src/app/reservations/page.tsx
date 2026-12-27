import type { Metadata } from "next";
import Image from "next/image";
import { getBranches } from "@/features/branches/queries";
import { filterReservationBranches } from "@/lib/reservationSlots";
import { ReservationsClient } from "./ReservationsClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Table Reservations",
  description:
    "Request a dine-in table reservation at Manikanta Food Court in Thagarapuvalasa or Sangivalasa.",
};

export default async function ReservationsPage() {
  const allBranches = await getBranches();
  const branches = filterReservationBranches(allBranches);

  return (
    <div className="min-h-[82vh] bg-[#FFF9F3] pb-24 md:pb-16">
      {/* Full-bleed burnt-orange hero banner */}
      <section className="relative overflow-hidden bg-[#78270a] text-white">
        <div className="relative mx-auto flex min-h-[190px] max-w-[1440px] items-center px-5 pb-14 pt-10 sm:px-8 md:min-h-[240px] lg:min-h-[265px] lg:px-12 lg:pb-16 lg:pt-12">
          {/* Ambient dining table photo blended seamlessly on right */}
          <div
            className="pointer-events-none absolute inset-y-0 right-0 flex w-full justify-end"
            style={{
              WebkitMaskImage:
                "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.6) 24%, black 48%, black 100%)",
              maskImage:
                "linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.6) 24%, black 48%, black 100%)",
            }}
          >
            <Image
              src="/images/reservations/reservations-hero.webp"
              alt="Warmly lit dining table at Manikanta Food Court"
              width={1344}
              height={756}
              priority
              sizes="100vw"
              className="h-full w-auto max-w-none select-none object-cover object-right opacity-90 sm:opacity-100"
            />
          </div>
          {/* Readability scrim on narrow viewports */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,#78270a_0%,rgba(120,39,10,0.92)_42%,rgba(120,39,10,0.4)_70%,rgba(120,39,10,0.12)_100%)]"
          />

          <div className="relative z-10 max-w-lg">
            <h1 className="font-serif text-[clamp(2rem,1.25rem+2vw,3.15rem)] font-bold leading-[1.08] tracking-[-0.015em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.28)]">
              Table Reservations
            </h1>
            <p className="mt-2.5 text-[14.5px] leading-relaxed text-[#FBE9D7] sm:text-[16px]">
              Reserve a table at your preferred MFC branch and enjoy a great dining experience.
            </p>
          </div>
        </div>
      </section>

      {/* Main overlapping card workspace */}
      <div className="relative z-20 mx-auto -mt-8 max-w-[1440px] px-4 sm:-mt-10 sm:px-6 lg:px-12">
        <ReservationsClient branches={branches} />
      </div>
    </div>
  );
}

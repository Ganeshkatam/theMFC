import type { Metadata } from "next";
import { getBranches } from "@/features/branches/queries";
import { ReservationsClient } from "./ReservationsClient";

export const metadata: Metadata = {
  title: "Table Reservations",
  description:
    "Reserve a family dining table at Manikanta Food Court in Thagarapuvalasa or Sangivalasa.",
};

export default async function ReservationsPage() {
  const branches = await getBranches();

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-10">
      <header className="mb-8 border-b border-border-warm pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-saffron">
          Dine-In Booking
        </p>
        <h1 className="mt-1 font-serif text-4xl font-bold text-charcoal sm:text-5xl">
          Reserve a Table
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-grey">
          Check live table availability and book your family dining slot. Confirmed reservations are checked in by staff when you arrive.
        </p>
      </header>

      <ReservationsClient branches={branches} />
    </div>
  );
}

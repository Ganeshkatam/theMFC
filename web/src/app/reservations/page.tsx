import type { Metadata } from "next";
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
    <div className="min-h-[82vh] bg-[#FDF7F0] pb-20 md:pb-16">
      <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 sm:py-9 lg:px-10">
        <ReservationsClient branches={branches} />
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, MapPin, Navigation, Phone, QrCode } from "lucide-react";
import { BranchMap } from "@/components/BranchMap";
import { getBranchBySlug } from "@/features/branches/queries";
import { StatusBadge } from "@/components/ui/StatusBadge";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch) return { title: "Branch" };
  return {
    title: branch.name,
    description: `${branch.address} — ${branch.hoursSummary}`,
  };
}

export default async function BranchDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const branch = await getBranchBySlug(slug);

  if (!branch) {
    notFound();
  }

  const liveStatus = branch.liveStatus ?? {
    isOpen: false,
    label: "Call to confirm hours",
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <Link
        href="/branches"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-grey hover:text-saffron"
      >
        <ArrowLeft className="h-4 w-4" />
        All Branches
      </Link>

      <div className="mfc-card-shadow mt-6 overflow-hidden rounded-[16px] border border-border-warm bg-surface">
        {branch.imageUrl && (
          <div className="aspect-[21/9] w-full overflow-hidden border-b border-border-warm bg-parchment">
            <img
              src={branch.imageUrl}
              alt={branch.name}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <div className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-[4px] border border-gold/50 bg-parchment px-3 py-1 text-xs font-semibold text-saffron">
            {branch.badge}
          </span>
          <StatusBadge
            status={liveStatus.isOpen ? "Success" : "Neutral"}
            label={liveStatus.label}
          />
        </div>

        <h1 className="mt-4 font-serif text-3xl font-bold text-charcoal sm:text-4xl">
          {branch.name}
        </h1>

        <div className="mt-5 space-y-3 border-t border-border-warm pt-5 text-sm">
          <p className="flex items-start gap-2.5 text-grey">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-saffron" />
            <span>
              {branch.address} — PIN {branch.pin}
            </span>
          </p>
          <p className="flex items-start gap-2.5 text-charcoal">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-saffron" />
            <span>{branch.hoursDetail}</span>
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {branch.floors.map((floor) => (
            <span
              key={floor}
              className="rounded-[8px] border border-border-warm bg-cream px-3 py-1.5 text-xs font-medium text-charcoal"
            >
              {floor}
            </span>
          ))}
        </div>

        <div className="mt-6 rounded-[12px] border border-border-warm bg-parchment/70 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-grey">
            Direct Branch Phone
          </p>
          <a
            href={`tel:${branch.primaryPhone.replace(/\s+/g, "")}`}
            className="mt-1 block text-2xl font-bold text-saffron tabular-nums hover:underline"
          >
            {branch.primaryPhone}
          </a>
          {branch.secondaryPhones.length > 0 && (
            <ul className="mt-3 space-y-1.5 border-t border-border-warm pt-3 text-xs text-grey">
              {branch.secondaryPhones.map((sp) => (
                <li key={sp.number} className="flex justify-between gap-2">
                  <span>{sp.label}</span>
                  <a
                    href={`tel:${sp.number.replace(/\s+/g, "")}`}
                    className="font-semibold text-charcoal tabular-nums"
                  >
                    {sp.number}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={`tel:${branch.primaryPhone.replace(/\s+/g, "")}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
          >
            <Phone className="h-4 w-4" />
            Call Branch
          </a>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              branch.googleMapsQuery
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-border-warm bg-cream px-5 py-2.5 text-sm font-semibold text-charcoal hover:border-saffron hover:text-saffron"
          >
            <Navigation className="h-4 w-4" />
            Directions
          </a>
          <Link
            href={`/qr/${branch.slug}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-border-warm bg-surface px-5 py-2.5 text-sm font-semibold text-saffron hover:border-saffron"
          >
            <QrCode className="h-4 w-4" />
            Open Branch QR Menu
          </Link>
        </div>

        <div className="mt-6">
          <BranchMap
            branches={[branch]}
            selectedBranchId={branch.id}
            heightClass="h-[280px]"
          />
        </div>
        </div>
      </div>
    </div>
  );
}

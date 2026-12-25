import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { getBranchBySlug } from "@/features/branches/queries";
import { getCatalogData } from "@/features/catalog/queries";
import { resolveQrDineInContext } from "@/lib/qrServer";
import { buildAuthHref } from "@/lib/safeRedirect";
import { MenuExplorer } from "@/components/MenuExplorer";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ branchCode: string }>;
}): Promise<Metadata> {
  const { branchCode } = await params;
  const branch = await getBranchBySlug(branchCode);
  return {
    title: branch ? `QR Menu · ${branch.shortName}` : "QR Menu",
  };
}

export default async function BranchQrPage({
  params,
  searchParams,
}: {
  params: Promise<{ branchCode: string }>;
  searchParams: Promise<{ table?: string }>;
}) {
  const { branchCode } = await params;
  const { table } = await searchParams;
  const tableCode = table?.trim() || "";
  const branch = await getBranchBySlug(branchCode);

  if (!branch) {
    notFound();
  }

  const [catalog, qrState] = await Promise.all([
    getCatalogData(branch.id),
    tableCode ? resolveQrDineInContext(branch.id, tableCode) : Promise.resolve({ status: "none" as const }),
  ]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <header className="mb-6 rounded-[14px] border border-gold/40 bg-parchment p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-saffron">
            MFC QR Menu · {branch.shortName}
          </span>
          {qrState.status === "valid" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-saffron px-3 py-0.5 text-xs font-semibold text-cream">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Table {qrState.table.tableCode} · Active Session
            </span>
          )}
        </div>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-charcoal">
          {branch.name}
        </h1>
        <p className="mt-1 text-xs text-grey">{branch.hoursSummary}</p>

        {qrState.status === "invalid" && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F3C8CD] bg-[#FCECED] p-3.5 text-xs text-[#991B1B]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">Table {tableCode} could not be verified</p>
              <p className="mt-0.5">{qrState.error}</p>
            </div>
          </div>
        )}

        {qrState.status === "valid" && (
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <Link
              href={qrState.checkoutHref}
              className="inline-flex min-h-[40px] items-center rounded-[10px] bg-saffron px-4 py-2 text-xs font-semibold text-cream hover:bg-saffron-deep"
            >
              Checkout for Table {qrState.table.tableCode}
            </Link>
            <Link
              href={buildAuthHref("/login", qrState.checkoutHref)}
              className="inline-flex min-h-[40px] items-center rounded-[10px] border border-border-warm bg-white px-4 py-2 text-xs font-semibold text-charcoal hover:border-saffron"
            >
              Sign In to Order
            </Link>
          </div>
        )}
      </header>

      <MenuExplorer
        categories={catalog.categories}
        items={catalog.items}
        compact
      />
    </div>
  );
}

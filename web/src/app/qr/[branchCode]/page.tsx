import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBranchBySlug } from "@/features/branches/queries";
import { getCatalogData } from "@/features/catalog/queries";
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
  const [branch, catalog] = await Promise.all([
    getBranchBySlug(branchCode),
    getCatalogData(),
  ]);

  if (!branch) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <header className="mb-6 rounded-[14px] border border-gold/40 bg-parchment p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-maroon">
            MFC QR Menu · {branch.shortName}
          </span>
          {table && (
            <span className="rounded-full bg-maroon px-3 py-0.5 text-xs font-semibold text-cream">
              Table {table}
            </span>
          )}
        </div>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-charcoal">
          {branch.name}
        </h1>
        <p className="mt-1 text-xs text-grey">{branch.hoursSummary}</p>
        {table && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link
              href={`/checkout?branch=${encodeURIComponent(branch.id)}&table=${encodeURIComponent(table)}`}
              className="inline-flex min-h-[38px] items-center rounded-[10px] bg-maroon px-4 py-1.5 text-xs font-semibold text-cream hover:bg-maroon-deep"
            >
              Checkout for Table {table}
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

import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { readStore } from "@/lib/store";
import { resolveQrDineInContext } from "@/lib/qrServer";
import { buildAuthHref } from "@/lib/safeRedirect";
import { MenuExplorer } from "@/components/MenuExplorer";

export const metadata: Metadata = {
  title: "QR Table View",
  description:
    "Fast, mobile-first QR table menu for Manikanta Food Court (MFC) dine-in guests.",
};

export default async function QrTablePage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string; branch?: string }>;
}) {
  const params = await searchParams;
  const branchParam = params.branch?.trim() || "";
  const tableParam = params.table?.trim() || "";

  const [store, qrState] = await Promise.all([
    readStore(),
    resolveQrDineInContext(branchParam, tableParam),
  ]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <header className="mb-6 rounded-2xl border border-turmeric/40 bg-parchment p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.16em] text-saffron">
            MFC QR Table Menu
            {qrState.status === "valid" ? ` · ${qrState.table.branchName}` : ""}
          </span>
          {qrState.status === "valid" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-saffron px-3 py-0.5 text-xs font-semibold text-ivory">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Table {qrState.table.tableCode} · Active Session
            </span>
          )}
        </div>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-espresso">
          {qrState.status === "valid"
            ? qrState.table.branchName
            : "Welcome to Manikanta Food Court"}
        </h1>
        <p className="mt-1 text-xs text-cocoa">
          {qrState.status === "valid"
            ? "Your table session is active. Sign in, add dishes to your cart, and check out for table service."
            : "Scan your table QR code to link your dine-in session, or browse our restaurant menu below."}
        </p>

        {qrState.status === "invalid" && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#F3C8CD] bg-[#FCECED] p-3.5 text-xs text-[#991B1B]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">Table QR could not be verified</p>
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
        categories={store.categories}
        items={store.menu}
        compact
      />
    </div>
  );
}

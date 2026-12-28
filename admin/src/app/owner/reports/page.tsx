import { DashboardView } from "@/components/dashboard/DashboardView";

export default function OwnerReportsPage() {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-white px-5 py-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand">
          Financial &amp; Operational Reports
        </p>
        <h1 className="text-xl font-extrabold tracking-tight text-ink">
          Business Performance Report
        </h1>
        <p className="text-xs text-muted">
          Authoritative PostgreSQL-backed revenue, order, channel, and inventory reporting across all branches.
        </p>
      </div>
      <DashboardView />
    </div>
  );
}

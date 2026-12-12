export default function Loading() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6 lg:px-8">
      <div className="space-y-6">
        <div className="h-6 w-48 animate-pulse rounded-[8px] bg-parchment" />
        <div className="h-12 w-full max-w-xl animate-pulse rounded-[12px] bg-parchment" />
        <p className="text-sm font-medium text-grey">Loading your menu…</p>
        <div className="grid gap-6 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-[16px] border border-border-warm bg-surface"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

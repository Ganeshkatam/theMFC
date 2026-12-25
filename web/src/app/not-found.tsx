import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
      <div className="mfc-card-shadow rounded-[16px] border border-border-warm bg-surface p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-saffron">
          404
        </p>
        <h1 className="mt-2 font-serif text-3xl font-bold text-charcoal">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-grey">
          We couldn&apos;t find that page. Explore our menu or return to the homepage.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/menu"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-saffron px-5 py-2.5 text-sm font-semibold text-cream hover:bg-saffron-deep"
          >
            Explore Menu
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-border-warm bg-cream px-5 py-2.5 text-sm font-semibold text-charcoal hover:border-saffron hover:text-saffron"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}

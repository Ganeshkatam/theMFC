"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, BellRing, CalendarCheck2, Check, ShieldCheck } from "lucide-react";

export interface AuthStepItem {
  label: string;
  state: "done" | "current" | "upcoming";
}

interface AuthShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  stepKey?: string;
  steps?: AuthStepItem[];
  panelTitle?: string;
  panelSubtitle?: string;
  children: React.ReactNode;
}

const HIGHLIGHTS = [
  {
    Icon: BellRing,
    title: "Live order updates",
    body: "Follow your meal from the kitchen straight to your door or table.",
  },
  {
    Icon: CalendarCheck2,
    title: "Easy table reservations",
    body: "Book a table ahead for family dinners at either MFC branch.",
  },
  {
    Icon: ShieldCheck,
    title: "Saved details & peace of mind",
    body: "Keep your addresses, past orders, and rewards safely in one place.",
  },
] as const;

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  stepKey,
  steps,
  panelTitle = "Fresh flavours, right where you left off.",
  panelSubtitle = "Sign in to order freshly prepared biryanis, curries, tandoori grills, and Indo-Chinese favourites from Manikanta Food Court.",
  children,
}: AuthShellProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const initialStepRef = useRef<string | undefined>(stepKey);

  // Move keyboard/screen-reader focus smoothly to the new screen heading on
  // in-page workflow transitions without stealing focus on initial page load.
  useEffect(() => {
    if (stepKey === undefined) return;
    if (initialStepRef.current === undefined) {
      initialStepRef.current = stepKey;
      return;
    }
    if (initialStepRef.current !== stepKey) {
      initialStepRef.current = stepKey;
      headingRef.current?.focus({ preventScroll: false });
    }
  }, [stepKey]);

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[#FFFDF9] lg:grid-cols-12">
      {/* Left Branded Editorial Panel (Desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#1A0D06] p-10 text-white lg:col-span-5 lg:flex xl:col-span-5 xl:p-14">
        <Image
          src="/images/hero-bg.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 0vw, 42vw"
          aria-hidden="true"
          className="object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(165deg,rgba(26,13,6,0.92)_0%,rgba(26,13,6,0.72)_45%,rgba(124,45,18,0.68)_100%)]"
        />

        {/* Brand Lockup */}
        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F97316]"
          >
            <div className="flex flex-col items-center leading-none">
              <svg
                viewBox="0 0 64 22"
                fill="none"
                aria-hidden="true"
                className="mb-0.5 h-4 w-10 text-[#F97316]"
              >
                <path
                  d="M21 18.5C16.8 18.5 13.5 15.6 13.5 12C13.5 9 15.7 6.6 18.6 6.2C20.1 3.1 23.1 1.2 26.6 1.2C28.8 1.2 30.8 2 32 3.3C33.2 2 35.2 1.2 37.4 1.2C40.9 1.2 43.9 3.1 45.4 6.2C48.3 6.6 50.5 9 50.5 12C50.5 15.6 47.2 18.5 43 18.5H21Z"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="font-serif text-2xl font-bold leading-none text-[#F97316]">
                MFC
              </span>
            </div>
            <span aria-hidden="true" className="h-9 w-px bg-white/30" />
            <div className="flex flex-col leading-tight">
              <span className="text-sm font-bold text-white">Manikanta Food Court</span>
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F97316]">
                Restaurant
              </span>
            </div>
          </Link>
        </div>

        {/* Center Narrative + Verified Restaurant Spread */}
        <div className="relative z-10 my-auto py-8">
          <span aria-hidden="true" className="block h-[2.5px] w-12 rounded-full bg-[#F97316]" />
          <h2 className="mt-5 font-serif text-3xl font-bold leading-[1.12] text-white xl:text-[38px]">
            {panelTitle}
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/82">
            {panelSubtitle}
          </p>

          <div className="relative mt-7 aspect-[16/9] w-full max-w-md overflow-hidden rounded-2xl border border-white/15 bg-black/20 p-2 backdrop-blur-xs">
            <Image
              src="/images/hero-spread.webp"
              alt="Freshly prepared Manikanta Food Court biryani, curry, naan, and tandoori dishes"
              fill
              priority
              sizes="(max-width: 1024px) 0vw, 380px"
              className="object-contain p-2 drop-shadow-[0_14px_26px_rgba(0,0,0,0.45)]"
            />
          </div>

          <ul className="mt-7 space-y-3.5">
            {HIGHLIGHTS.map(({ Icon, title: hTitle, body }) => (
              <li key={hTitle} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F97316]/20 text-[#FDBA74]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold text-white">{hTitle}</p>
                  <p className="text-xs leading-relaxed text-white/75">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Subtle Bottom Line */}
        <p className="relative z-10 text-xs text-white/60">
          Serving Thagarapuvalasa &amp; Sangivalasa · Fresh every day
        </p>
      </aside>

      {/* Mobile Branded Strip */}
      <div className="relative flex items-center justify-between overflow-hidden bg-[#1A0D06] px-4 py-4 text-white lg:hidden">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316]"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-saffron font-serif text-sm font-bold text-white">
            MFC
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-bold text-white">Manikanta Food Court</span>
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FDBA74]">
              Restaurant
            </span>
          </span>
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Home
        </Link>
      </div>

      {/* Right Form Stage */}
      <main className="flex flex-col justify-between px-4 py-8 sm:px-8 sm:py-12 lg:col-span-7 lg:px-12 xl:col-span-7 xl:px-16">
        <div className="hidden items-center justify-end lg:flex">
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E6D5C5] bg-white px-4 text-xs font-semibold text-charcoal transition hover:border-saffron hover:text-saffron focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>
        </div>

        <div className="mx-auto my-auto w-full max-w-[440px] py-2 sm:py-6">
          <div
            key={stepKey || title}
            className="mfc-auth-step rounded-3xl border border-[#EFE3D7] bg-white p-6 shadow-[0_14px_40px_rgba(24,24,27,0.06)] sm:p-8"
          >
            {steps && steps.length > 0 && (
              <nav aria-label="Account progress" className="mb-5">
                <ol className="flex items-center gap-2">
                  {steps.map((step, idx) => (
                    <React.Fragment key={step.label}>
                      <li
                        aria-current={step.state === "current" ? "step" : undefined}
                        className="flex min-w-0 items-center gap-1.5"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold transition-colors ${
                            step.state === "done"
                              ? "bg-[#15803d] text-white"
                              : step.state === "current"
                                ? "bg-saffron text-white"
                                : "bg-[#EFE3D7] text-grey"
                          }`}
                        >
                          {step.state === "done" ? (
                            <Check className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            idx + 1
                          )}
                        </span>
                        <span
                          className={`truncate text-[11px] font-semibold ${
                            step.state === "current"
                              ? "text-charcoal"
                              : step.state === "done"
                                ? "text-[#15803d]"
                                : "text-grey"
                          }`}
                        >
                          {step.label}
                        </span>
                      </li>
                      {idx < steps.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`h-px flex-1 ${
                            step.state === "done" ? "bg-[#15803d]/45" : "bg-[#E6D5C5]"
                          }`}
                        />
                      )}
                    </React.Fragment>
                  ))}
                </ol>
              </nav>
            )}

            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-saffron">
              {eyebrow}
            </p>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="mt-2 font-serif text-[30px] font-bold leading-tight tracking-tight text-charcoal outline-none sm:text-[34px]"
            >
              {title}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-grey">
              {subtitle}
            </p>

            <div className="mt-6">{children}</div>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-grey">
          Need help? Call or visit us at Thagarapuvalasa or Sangivalasa.
        </p>
      </main>
    </div>
  );
}

import React from "react";

export function PageSkeleton({
  variant = "storefront",
  label = "Preparing your experience...",
}: {
  variant?: "storefront" | "auth";
  label?: string;
} = {}) {
  const bgClass = variant === "auth" ? "bg-[#FCF6EA]" : "bg-white";
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className={`fixed inset-0 z-[100] flex w-full flex-col items-center justify-center overflow-hidden ${bgClass} px-6 py-16 text-charcoal transition-opacity duration-200 motion-reduce:transition-none`}
    >
      {/* Top animated progress bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden bg-orange-100"
      >
        <div
          className="h-full w-2/5 rounded-full bg-saffron motion-safe:animate-pulse motion-reduce:w-full"
        />
      </div>
      {/* Subtle bottom orange wave backdrop */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 180"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full sm:h-36"
      >
        <path
          d="M0 70C280 20 520 140 820 125C1080 112 1260 35 1440 50V180H0V70Z"
          fill="#FFEDD5"
          opacity="0.7"
        />
        <path
          d="M680 180C940 150 1180 65 1440 25V180H680Z"
          fill="#EA580C"
        />
      </svg>

      {/* Centered Brand & Loader Stack */}
      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Chef Hat Emblem */}
        <svg
          viewBox="0 0 40 36"
          fill="none"
          className="h-14 w-16 text-saffron"
          aria-hidden="true"
        >
          <path
            d="M10.5 22.5C6.36 22.5 3 19.14 3 15C3 11.2 5.83 8.06 9.5 7.57C10.97 4.29 14.27 2 18.1 2C18.78 2 19.44 2.07 20.08 2.2C20.72 2.07 21.38 2 22.06 2C25.89 2 29.19 4.29 30.66 7.57C34.33 8.06 37.16 11.2 37.16 15C37.16 19.14 33.8 22.5 29.66 22.5H10.5Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M11 25.5H29V29.5C29 31.16 27.66 32.5 26 32.5H14C12.34 32.5 11 31.16 11 29.5V25.5Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M9 33.5C13 31.5 16.5 34.5 20 33.5C23.5 32.5 27 34.5 31 33.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>

        <p className="mt-2 text-3xl font-extrabold leading-none tracking-tight text-charcoal sm:text-4xl">
          MFC
        </p>
        <p className="mt-1.5 text-xs font-medium text-grey sm:text-sm">
          Manikanta Food Court · Restaurant
        </p>

        {/* Circular Progress Ring with Steaming Pot */}
        <div className="relative mt-8 flex h-28 w-28 items-center justify-center">
          <svg
            viewBox="0 0 100 100"
            className="h-28 w-28 animate-spin motion-reduce:animate-none"
            style={{ animationDuration: "1.6s" }}
            aria-hidden="true"
          >
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke="#FFEDD5"
              strokeWidth="5"
            />
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke="#EA580C"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="72 200"
            />
          </svg>

          {/* Steaming Pot Icon */}
          <svg
            viewBox="0 0 48 48"
            fill="none"
            className="absolute h-12 w-12 text-saffron"
            aria-hidden="true"
          >
            <path
              d="M17 16C17 13.5 19 12.5 19 10M24 15C24 12.5 26 11.5 26 9M31 16C31 13.5 33 12.5 33 10"
              stroke="#FB923C"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M13 24H35V31C35 34.31 32.31 37 29 37H19C15.69 37 13 34.31 13 31V24Z"
              fill="currentColor"
            />
            <path
              d="M11 22.5H37M21 19.5H27"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M10 25.5H13M35 25.5H38"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <p className="mt-6 text-base font-semibold text-charcoal">
          {label}
        </p>

        {/* Animated Three Dots */}
        <div className="mt-3 flex items-center gap-2" aria-hidden="true">
          <span
            className="h-2 w-2 rounded-full bg-saffron motion-safe:animate-bounce"
            style={{ animationDelay: "0ms" }}
          />
          <span
            className="h-2 w-2 rounded-full bg-orange-400 motion-safe:animate-bounce"
            style={{ animationDelay: "150ms" }}
          />
          <span
            className="h-2 w-2 rounded-full bg-orange-200 motion-safe:animate-bounce"
            style={{ animationDelay: "300ms" }}
          />
        </div>
      </div>
    </div>
  );
}

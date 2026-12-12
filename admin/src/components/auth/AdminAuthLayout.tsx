"use client";

import React from "react";

export function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#FCF8F5] text-[#241514]">
      {/* Subtle warm radial ambiance */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-[#F5E9EC]/45 blur-3xl"
      />

      {/* Decorative bottom-left composition (hidden on mobile <768px, non-interactive) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 hidden h-[360px] w-[660px] select-none md:block xl:h-[420px] xl:w-[780px]"
      >
        {/* Subtle storefront line art sitting behind the food */}
        <img
          src="/auth/mfc-storefront-line.svg"
          alt=""
          width={560}
          height={190}
          className="absolute bottom-[130px] left-[120px] w-[360px] opacity-55 xl:bottom-[155px] xl:left-[170px] xl:w-[440px]"
        />

        {/* Curved burgundy geometric wave */}
        <img
          src="/auth/auth-burgundy-shape.svg"
          alt=""
          width={800}
          height={320}
          className="absolute bottom-0 left-0 h-[180px] w-[480px] object-cover object-left-bottom opacity-90 xl:h-[220px] xl:w-[580px]"
        />

        {/* Food photography composition blended smoothly into the warm ivory canvas */}
        <img
          src="/auth/auth-food-composition.jpg"
          alt=""
          width={520}
          height={310}
          className="absolute bottom-0 left-0 w-[390px] object-contain mix-blend-multiply [mask-image:radial-gradient(ellipse_85%_80%_at_38%_62%,black_58%,transparent_98%)] xl:w-[480px]"
        />
      </div>

      <div className="relative z-20 mx-auto flex min-h-screen max-w-[1520px] flex-col lg:grid lg:grid-cols-[52%_48%]">
        {/* Left: Branding & Portal Introduction */}
        <div className="flex flex-col justify-start px-6 pt-8 pb-4 sm:px-12 sm:pt-12 lg:px-16 lg:pt-20 xl:px-24 xl:pt-24">
          <div className="flex items-center gap-3.5">
            <img
              src="/auth/mfc-logo.svg"
              alt="MFC Manikanta Food Court logo"
              width={64}
              height={64}
              className="h-12 w-12 shrink-0 sm:h-14 sm:w-14 xl:h-16 xl:w-16"
            />
            <div>
              <p className="text-[34px] font-bold leading-none tracking-tight text-[#851D35] sm:text-[42px] xl:text-[54px]">
                MFC
              </p>
              <p className="mt-1 text-[10px] font-semibold tracking-[0.12em] text-[#851D35]/90 sm:text-xs xl:text-[13px]">
                FOOD COURT · BAKERY · SWEETS
              </p>
            </div>
          </div>

          <div className="mt-8 sm:mt-10 lg:mt-14">
            <h1 className="text-[32px] font-bold leading-[1.1] tracking-tight text-[#241514] sm:text-[42px] xl:text-[56px]">
              Admin Portal
            </h1>
            <p className="mt-3 max-w-[460px] text-sm leading-relaxed text-[#666064] sm:text-base xl:text-[19px] xl:leading-[1.45]">
              Manage orders, menu, branches, staff and business operations.
            </p>
          </div>
        </div>

        {/* Right: Elevated White Authentication Card */}
        <div className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8 lg:px-10 lg:py-12 xl:pr-16">
          <div className="w-full max-w-[520px]">{children}</div>
        </div>
      </div>
    </div>
  );
}

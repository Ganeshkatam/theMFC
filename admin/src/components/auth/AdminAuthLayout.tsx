"use client";

import React from "react";

export function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#FCF8F5] text-[#241514]">
      {/* Decorative bottom-left composition (hidden on mobile <768px, non-interactive) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 hidden h-[390px] w-[760px] select-none overflow-hidden md:block xl:h-[440px] xl:w-[860px]"
      >
        {/* Subtle storefront line art centered above the tabletop */}
        <img
          src="/auth/mfc-storefront-line.svg"
          alt=""
          width={560}
          height={190}
          className="absolute bottom-[118px] left-[150px] z-10 w-[390px] opacity-90 xl:bottom-[140px] xl:left-[195px] xl:w-[460px]"
        />

        {/* Curved burgundy geometric wave behind left & right edges */}
        <img
          src="/auth/auth-burgundy-shape.svg"
          alt=""
          width={800}
          height={320}
          className="absolute bottom-0 left-0 z-0 h-[215px] w-[540px] object-cover object-left-bottom xl:h-[260px] xl:w-[660px]"
        />

        {/* Natural food photography with diagonal transparency mask (no rectangular box) */}
        <img
          src="/auth/auth-food-composition.jpg"
          alt=""
          width={520}
          height={310}
          className="absolute bottom-0 left-0 z-20 w-[410px] object-contain [mask-image:linear-gradient(24deg,black_48%,transparent_72%)] xl:w-[500px]"
        />
      </div>

      <div className="relative z-20 mx-auto flex min-h-screen max-w-[1648px] flex-col lg:grid lg:grid-cols-[54%_46%]">
        {/* Left: Branding & Portal Introduction */}
        <div className="flex flex-col justify-start px-6 pt-8 pb-4 sm:px-12 sm:pt-12 lg:px-16 lg:pt-20 xl:px-24 xl:pt-24">
          <div className="inline-flex flex-col">
            <div className="flex items-center gap-3.5">
              <img
                src="/auth/mfc-logo.svg"
                alt="MFC Manikanta Food Court logo"
                width={72}
                height={72}
                className="h-12 w-12 shrink-0 sm:h-14 sm:w-14 xl:h-[72px] xl:w-[72px]"
              />
              <p className="text-[38px] font-bold leading-none tracking-tight text-[#851D35] sm:text-[50px] xl:text-[66px]">
                MFC
              </p>
            </div>
            <p className="mt-1.5 text-[11px] font-semibold tracking-[0.08em] text-[#851D35] sm:text-xs xl:text-[15px]">
              FOOD COURT · BAKERY · SWEETS
            </p>
          </div>

          <div className="mt-8 sm:mt-10 lg:mt-12">
            <h1 className="text-[34px] font-bold leading-[1.08] tracking-tight text-[#241514] sm:text-[44px] xl:text-[62px]">
              Admin Portal
            </h1>
            <p className="mt-3 max-w-[500px] text-sm leading-relaxed text-[#666064] sm:text-base xl:text-[21px] xl:leading-[1.4]">
              Manage orders, menu, branches, staff and business operations.
            </p>
          </div>
        </div>

        {/* Right: Elevated White Authentication Card */}
        <div className="flex flex-1 items-center justify-center px-4 py-6 sm:px-8 lg:px-10 lg:py-12 xl:pr-20">
          <div className="w-full max-w-[580px]">{children}</div>
        </div>
      </div>
    </div>
  );
}

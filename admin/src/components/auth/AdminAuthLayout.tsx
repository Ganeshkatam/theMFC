"use client";

import React from "react";

export function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#FCF8F5] text-[#241514]">
      {/* Decorative bottom-left composition (hidden on mobile <768px, non-interactive) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden select-none overflow-hidden md:block lg:w-[58%]"
      >
        {/* Subtle storefront line art behind food */}
        <img
          src="/auth/mfc-storefront-line.svg"
          alt=""
          width={560}
          height={190}
          className="ml-24 mb-24 w-[420px] max-w-[72%] opacity-85 xl:ml-36 xl:mb-28 xl:w-[500px]"
        />

        {/* Curved burgundy geometric shape */}
        <img
          src="/auth/auth-burgundy-shape.svg"
          alt=""
          width={800}
          height={320}
          className="absolute bottom-0 left-0 h-[220px] w-[540px] object-cover object-left-bottom xl:h-[290px] xl:w-[680px]"
        />

        {/* Food photography composition */}
        <div className="relative z-10 -mt-20 ml-0 max-w-[440px] xl:-mt-28 xl:max-w-[540px]">
          <img
            src="/auth/auth-food-composition.jpg"
            alt=""
            width={540}
            height={320}
            className="h-auto w-full object-contain [mask-image:linear-gradient(to_top,black_68%,transparent_100%),linear-gradient(to_right,black_78%,transparent_100%)]"
          />
        </div>
      </div>

      <div className="relative z-20 mx-auto flex min-h-screen max-w-[1648px] flex-col lg:grid lg:grid-cols-[54%_46%]">
        {/* Left: Branding & Portal Introduction */}
        <div className="flex flex-col justify-start px-6 pt-8 pb-4 sm:px-12 sm:pt-12 lg:px-16 lg:pt-20 xl:px-24 xl:pt-24">
          <div className="flex items-center gap-3.5">
            <img
              src="/auth/mfc-logo.svg"
              alt="MFC Manikanta Food Court logo"
              width={72}
              height={72}
              className="h-12 w-12 shrink-0 sm:h-14 sm:w-14 xl:h-[72px] xl:w-[72px]"
            />
            <div>
              <p className="text-[38px] font-bold leading-none tracking-tight text-[#851D35] sm:text-[48px] xl:text-[64px]">
                MFC
              </p>
              <p className="mt-1 text-[11px] font-semibold tracking-[0.09em] text-[#851D35] sm:text-xs xl:text-[15px]">
                FOOD COURT · BAKERY · SWEETS
              </p>
            </div>
          </div>

          <div className="mt-7 sm:mt-10 lg:mt-14">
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
          <div className="w-full max-w-[600px]">{children}</div>
        </div>
      </div>
    </div>
  );
}

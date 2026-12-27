"use client";

import React from "react";

export function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#F7F5F2] text-[#20232B]">
      {/* Decorative bottom-left composition (hidden on mobile <768px, non-interactive) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 hidden select-none md:block"
      >
        <img
          src="/auth/home.webp"
          alt=""
          width={420}
          height={220}
          className="absolute bottom-[120px] left-[165px] z-0 w-[260px] opacity-85 lg:bottom-[150px] lg:left-[210px] lg:w-[320px] xl:bottom-[180px] xl:left-[250px] xl:w-[380px]"
        />
        <img
          src="/auth/completeplate.webp"
          alt=""
          width={760}
          height={540}
          className="relative z-10 h-auto w-[360px] object-contain object-left-bottom lg:w-[440px] xl:w-[520px]"
        />
      </div>

      <div className="relative z-20 mx-auto flex min-h-screen max-w-[1648px] flex-col lg:grid lg:grid-cols-[54%_46%]">
        {/* Left: Branding & Portal Introduction */}
        <div className="flex flex-col justify-start px-6 pt-8 pb-4 sm:px-12 sm:pt-10 lg:px-16 lg:pt-10 xl:px-24 xl:pt-12">
          <img
            src="/images/mfc-admin-logo.webp"
            alt="MFC Admin — Manikanta Food Court"
            width={220}
            height={197}
            className="h-auto w-[140px] object-contain sm:w-[168px] xl:w-[192px]"
          />

          <div className="mt-5 sm:mt-6 lg:mt-6">
            <h1 className="text-[28px] font-bold leading-[1.1] tracking-tight text-[#241514] sm:text-[34px] xl:text-[44px]">
              Admin Portal
            </h1>
            <p className="mt-2.5 max-w-[420px] text-sm leading-relaxed text-[#666064] sm:text-[15px] xl:text-[17px] xl:leading-[1.45]">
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

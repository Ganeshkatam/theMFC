"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { ArrowRight, Camera, MapPin, Star } from "lucide-react";
import { gsap, useGSAP } from "@/lib/gsap";
import type { Branch, BrandInfo } from "@/lib/types";

export function HeroSection({
  brand,
  flagship,
}: {
  brand: BrandInfo;
  flagship: Branch;
}) {
  const containerRef = useRef<HTMLElement>(null);
  const liveStatus = flagship.liveStatus ?? {
    isOpen: false,
    label: "Call to confirm",
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({
          defaults: { ease: "power3.out", duration: 0.45 },
        });

        tl.from(".hero-badge", { opacity: 0, y: 10 })
          .from(".hero-line", { opacity: 0, y: 14, stagger: 0.08 }, "-=0.25")
          .from(".hero-copy", { opacity: 0, y: 12 }, "-=0.22")
          .from(".hero-actions", { opacity: 0, y: 10 }, "-=0.2")
          .from(
            ".hero-card",
            { opacity: 0, y: 18, scale: 0.98, duration: 0.5 },
            "-=0.35"
          );
      });

      mm.add(
        "(prefers-reduced-motion: no-preference) and (min-width: 1024px)",
        () => {
          gsap.to(".hero-card", {
            y: -18,
            ease: "none",
            scrollTrigger: {
              trigger: containerRef.current,
              start: "top top",
              end: "bottom top",
              scrub: 0.6,
            },
          });
        }
      );
    },
    { scope: containerRef }
  );

  return (
    <section
      ref={containerRef}
      className="border-b border-border-warm bg-cream"
    >
      <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-12 lg:px-8 lg:py-20">
        {/* Left Editorial Column */}
        <div className="lg:col-span-7">
          <div className="hero-badge mb-5 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center rounded-[4px] border border-gold/60 bg-ivory px-3 py-1 text-xs font-semibold text-maroon">
              Since {brand.foundedDate}
            </span>

            <span className="inline-flex items-center gap-2 rounded-[4px] border border-border-warm bg-surface px-3 py-1 text-xs font-medium text-charcoal">
              <span
                className={`h-2 w-2 rounded-full ${
                  liveStatus.isOpen ? "bg-deep-green" : "bg-maroon"
                }`}
              />
              {flagship.shortName}:{" "}
              <strong className="font-semibold">{liveStatus.label}</strong>
            </span>
          </div>

          <h1 className="font-serif text-[36px] font-bold leading-[1.12] tracking-tight text-charcoal sm:text-[48px] lg:text-[54px]">
            <span className="hero-line block">Traditional Andhra sweets,</span>
            <span className="hero-line block text-maroon">
              fresh bakery &amp; family dining
            </span>
            <span className="hero-line block">across Bheemunipatnam.</span>
          </h1>

          <p className="hero-copy mt-5 max-w-xl text-base leading-relaxed text-grey sm:text-[18px]">
            {brand.originStory}
          </p>

          <div className="hero-actions mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="#menu-ledger"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] bg-maroon px-6 py-3 text-sm font-semibold text-cream transition-transform duration-200 hover:-translate-y-0.5 hover:bg-maroon-deep"
            >
              Explore Menu
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="#branches-panel"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-maroon/30 bg-surface px-5 py-3 text-sm font-semibold text-maroon transition-transform duration-200 hover:-translate-y-0.5 hover:border-maroon"
            >
              <MapPin className="h-4 w-4" />
              Find a Branch
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border-warm pt-5 text-xs text-grey">
            {brand.reputationHighlights.map((highlight, idx) => (
              <span
                key={highlight}
                className={
                  idx === 0
                    ? "inline-flex items-center gap-1.5 font-semibold text-charcoal"
                    : undefined
                }
              >
                {idx === 0 && (
                  <Star className="h-3.5 w-3.5 fill-gold text-gold" />
                )}
                {highlight}
              </span>
            ))}
          </div>
        </div>

        {/* Right Hero Card */}
        <div className="lg:col-span-5">
          <div className="hero-card mfc-card-shadow flex aspect-[4/4.3] flex-col justify-between rounded-[20px] border border-border-warm bg-surface p-7 will-change-transform">
            <div className="flex items-center justify-between text-xs font-medium text-grey">
              <span>{flagship.shortName} Flagship</span>
              <span className="font-semibold text-maroon">
                Est. {brand.foundedYear}
              </span>
            </div>

            <div className="my-auto flex flex-col items-center text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-parchment text-maroon shadow-xs">
                <Camera className="h-6 w-6" />
              </div>
              <p className="font-serif text-2xl font-semibold text-charcoal">
                On-Site Photography Coming Soon
              </p>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-grey">
                We never use generic stock food photos. Real kitchen, sweet counter, and two-story dining photography will be added after our on-site shoot.
              </p>
            </div>

            <div className="border-t border-border-warm pt-4 text-xs text-grey">
              <p className="font-semibold text-charcoal">{flagship.address}</p>
              <p className="mt-1">{flagship.hoursSummary}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

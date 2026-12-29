"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Delegated GSAP tactile press & release micro-animation for all buttons,
 * role="button" controls, and [data-gsap-nav] links within a workspace shell.
 * Automatically respects prefers-reduced-motion and cleans up listeners on unmount.
 */
export function AdminMotionScope({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const scopeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = scopeRef.current;
    if (!root || prefersReducedMotion()) return;

    const matchTarget = (eventTarget: EventTarget | null): HTMLElement | null => {
      if (!(eventTarget instanceof Element)) return null;
      const el = eventTarget.closest(
        'button:not(:disabled), [role="button"]:not([aria-disabled="true"]), a[data-gsap-nav]'
      );
      if (!(el instanceof HTMLElement) || !root.contains(el)) return null;
      if (el.dataset.gsapIgnore === "true") return null;
      return el;
    };

    let activeEl: HTMLElement | null = null;

    const onPointerDown = (e: PointerEvent) => {
      const target = matchTarget(e.target);
      if (!target) return;
      activeEl = target;
      gsap.to(target, {
        scale: 0.96,
        duration: 0.12,
        ease: "power2.out",
        overwrite: "auto",
      });
    };

    const release = () => {
      if (!activeEl) return;
      const el = activeEl;
      activeEl = null;
      gsap.to(el, {
        scale: 1,
        duration: 0.28,
        ease: "back.out(2.2)",
        overwrite: "auto",
        clearProps: "transform",
      });
    };

    root.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("pointercancel", release, { passive: true });
    window.addEventListener("blur", release, { passive: true });

    return () => {
      root.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", release);
      if (activeEl) {
        gsap.killTweensOf(activeEl);
      }
    };
  }, []);

  return (
    <div ref={scopeRef} className={className}>
      {children}
    </div>
  );
}

/**
 * Smooth GSAP route/page entrance animation with staggered reveal for cards and sections.
 * Uses useGSAP with scoped refs and gsap.matchMedia() for reduced-motion support.
 */
export function AdminPageTransition({
  routeKey,
  children,
  className = "",
}: {
  routeKey: string;
  children: React.ReactNode;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = containerRef.current;
      if (!el) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(
          el,
          { autoAlpha: 0, y: 12 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.34,
            ease: "power2.out",
            clearProps: "transform,visibility",
          }
        );

        const staggerTargets = el.querySelectorAll<HTMLElement>(
          "[data-gsap-stagger]"
        );
        if (staggerTargets.length > 0) {
          gsap.fromTo(
            staggerTargets,
            { autoAlpha: 0, y: 10 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.32,
              stagger: { each: 0.04, from: "start" },
              delay: 0.04,
              ease: "power2.out",
              clearProps: "transform,visibility",
            }
          );
        }
      });

      return () => mm.revert();
    },
    { dependencies: [routeKey], scope: containerRef, revertOnUpdate: true }
  );

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}

/**
 * Subtle staggered mount entrance for workspace header bars and navigation pills.
 */
export function AdminNavBarMotion({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const navRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const el = navRef.current;
      if (!el) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const items = el.querySelectorAll<HTMLElement>("[data-gsap-nav]");
        if (items.length === 0) return;
        gsap.fromTo(
          items,
          { autoAlpha: 0, y: -6 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.28,
            stagger: { each: 0.022, from: "start" },
            ease: "power2.out",
            clearProps: "transform,visibility",
          }
        );
      });

      return () => mm.revert();
    },
    { scope: navRef }
  );

  return (
    <div ref={navRef} className={className}>
      {children}
    </div>
  );
}

/**
 * GSAP animated numeric counter for formatted KPI strings (e.g. "₹12,450", "158", "94.2%").
 * Falls back cleanly to raw text for non-numeric values or reduced-motion users.
 */
export function AdminAnimatedNumber({
  value,
  className = "",
}: {
  value: string;
  className?: string;
}) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const prevRef = useRef<number>(0);

  useGSAP(
    () => {
      const el = spanRef.current;
      if (!el) return;

      const match = String(value).match(/^([^\d-]*)(-?[\d,]+(?:\.\d+)?)(.*)$/);
      if (!match || prefersReducedMotion()) {
        el.textContent = value;
        return;
      }

      const [, prefix, numStr, suffix] = match;
      const target = Number(numStr.replaceAll(",", ""));
      if (!Number.isFinite(target)) {
        el.textContent = value;
        return;
      }

      const decimals = numStr.includes(".") ? numStr.split(".")[1].length : 0;
      const useCommas = numStr.includes(",");
      const state = { val: prevRef.current };
      prevRef.current = target;

      gsap.to(state, {
        val: target,
        duration: 0.55,
        ease: "power2.out",
        onUpdate: () => {
          const rounded =
            decimals > 0
              ? state.val.toFixed(decimals)
              : String(Math.round(state.val));
          const formatted = useCommas
            ? Number(rounded).toLocaleString("en-IN", {
                minimumFractionDigits: decimals,
                maximumFractionDigits: decimals,
              })
            : rounded;
          el.textContent = `${prefix}${formatted}${suffix}`;
        },
        onComplete: () => {
          el.textContent = value;
        },
      });
    },
    { dependencies: [value], scope: spanRef }
  );

  return (
    <span ref={spanRef} className={className}>
      {value}
    </span>
  );
}

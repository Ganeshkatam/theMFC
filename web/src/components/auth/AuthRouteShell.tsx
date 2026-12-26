"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";

/**
 * Smooth, reduced-motion-safe entrance wrapper for customer auth routes.
 * On desktop (`lg:`), constrains the outer container to the exact viewport height
 * so auth pages never introduce unwanted page scrollbars.
 */
export function AuthRouteShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      key={pathname}
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
      }
      className="flex min-h-screen flex-1 flex-col lg:h-dvh lg:max-h-dvh lg:overflow-hidden"
    >
      {children}
    </motion.div>
  );
}

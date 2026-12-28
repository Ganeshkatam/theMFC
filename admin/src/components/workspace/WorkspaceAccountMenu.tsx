"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ChevronDown,
  LogOut,
  Settings,
  User,
} from "lucide-react";
import { useAdmin } from "@/components/AdminProvider";
import { formatDisplayName, getInitials } from "@/lib/api";
import { resolveAdminAccess, type WorkspaceKey } from "@/lib/authz";

const WORKSPACE_LINKS: Record<
  Exclude<WorkspaceKey, "unassigned">,
  { href: string; label: string }
> = {
  owner: { href: "/owner/overview", label: "Owner Console" },
  manager: { href: "/manager/overview", label: "Branch Manager" },
  operations: { href: "/operations/orders", label: "Operations Desk" },
  kitchen: { href: "/kitchen/queue", label: "Kitchen Display" },
};

export function WorkspaceAccountMenu({
  tone = "light",
  profileHref = "/profile",
  settingsHref = "/settings",
}: {
  tone?: "light" | "dark";
  profileHref?: string;
  settingsHref?: string;
}) {
  const { user, logout } = useAdmin();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const access = resolveAdminAccess(user);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  const displayName = formatDisplayName(user.name);
  const initials = getInitials(user.name);
  const roleLabel = access.isOwner
    ? "Owner"
    : [...access.activeRoles].map((r) => r.replaceAll("_", " ")).join(", ") || user.role;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex h-9 items-center gap-2 rounded-full border pl-1 pr-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
          tone === "dark"
            ? "border-white/15 bg-white/10 text-white hover:bg-white/15"
            : "border-border bg-white text-ink hover:bg-subtle"
        }`}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
          {initials}
        </span>
        <span className="hidden max-w-[110px] truncate sm:inline">{displayName}</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-11 z-50 w-60 rounded-2xl border border-border bg-white p-1.5 text-ink shadow-[0_14px_34px_rgba(28,31,38,0.16)]"
        >
          <div className="border-b border-border/80 px-3 py-2">
            <p className="truncate text-xs font-bold text-ink">{displayName}</p>
            <p className="truncate text-[11px] text-muted">{user.email}</p>
            <span className="mt-1 inline-block rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold capitalize text-brand">
              {roleLabel}
            </span>
          </div>

          {access.availableWorkspaces.length > 1 && (
            <div className="border-b border-border/80 py-1">
              <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-muted">
                Switch Workspace
              </p>
              {access.availableWorkspaces.map((wk) => {
                if (wk === "unassigned") return null;
                const info = WORKSPACE_LINKS[wk];
                return (
                  <Link
                    key={wk}
                    href={info.href}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    {info.label}
                  </Link>
                );
              })}
            </div>
          )}

          <div className="py-1">
            <Link
              href={profileHref}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
            >
              <User className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              Profile
            </Link>
            <Link
              href={settingsHref}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
            >
              <Settings className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              Settings
            </Link>
          </div>

          <div className="border-t border-border/80 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                void logout();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-semibold text-error hover:bg-[#FCECED]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

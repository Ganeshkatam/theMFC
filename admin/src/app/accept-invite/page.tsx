"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { API_BASE } from "@/lib/api";

function AcceptInviteInner() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") || "").trim();
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const res = await fetch(`${API_BASE}/auth/invitations/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.ok) {
      setDone(true);
      setMsg("Invitation accepted! You can now sign in with your email and password.");
    } else {
      setMsg(data.error || "Invalid or expired invitation link.");
    }
  };

  return (
    <div className="mx-auto max-w-md py-12">
      <div className="rounded-2xl border border-border bg-card p-6">
        <h1 className="text-xl font-bold text-ink">Accept Staff Invitation</h1>
        {done ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-[#14663b]">{msg}</p>
            <Link
              href="/"
              className="inline-flex w-full justify-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
            >
              Go to Admin Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <p className="text-xs text-muted">
              Set your password (8+ characters) to activate your branch staff account.
            </p>
            <input
              type="password"
              required
              minLength={8}
              placeholder="Choose a password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-border bg-page px-3 py-2 text-sm"
            />
            {msg && <p className="text-xs text-error">{msg}</p>}
            <button
              type="submit"
              disabled={!token}
              className="w-full rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Activate Account
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<p className="py-12 text-center text-sm text-muted">Loading…</p>}>
      <AcceptInviteInner />
    </Suspense>
  );
}

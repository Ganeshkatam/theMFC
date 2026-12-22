"use client";

import React, { useCallback, useEffect, useState } from "react";
import { LogOut, MapPin, RefreshCw, Truck } from "lucide-react";
import { riderFetch, RiderDelivery, RiderProfile, setRiderToken } from "@/lib/api";

export default function RiderAppPage() {
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [deliveries, setDeliveries] = useState<RiderDelivery[]>([]);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const loadDeliveries = useCallback(async () => {
    try {
      const res = await riderFetch<{ deliveries: RiderDelivery[] }>("/rider/deliveries");
      setDeliveries(res.deliveries || []);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not load deliveries.");
    }
  }, []);

  const loadMe = useCallback(async () => {
    setChecking(true);
    try {
      const me = await riderFetch<{ rider: RiderProfile; activeBranches: string[] }>(
        "/rider/auth/me"
      );
      setRider(me.rider);
      setBranches(me.activeBranches || []);
      await loadDeliveries();
    } catch {
      setRider(null);
      setDeliveries([]);
    } finally {
      setChecking(false);
    }
  }, [loadDeliveries]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  useEffect(() => {
    if (!rider) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadDeliveries();
    }, 15_000);
    return () => window.clearInterval(id);
  }, [rider, loadDeliveries]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice("");
    setBusy(true);
    try {
      const res = await riderFetch<{ rider: RiderProfile; token?: string }>("/rider/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      if (res.token) setRiderToken(res.token);
      setRider(res.rider);
      setPassword("");
      await loadMe();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await riderFetch("/rider/auth/logout", { method: "POST" });
    } catch {}
    setRiderToken(null);
    setRider(null);
    setDeliveries([]);
    setNotice("");
  };

  const toggleAvailability = async () => {
    if (!rider) return;
    setNotice("");
    try {
      const res = await riderFetch<{ rider: RiderProfile }>("/rider/me/availability", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ available: !rider.available }),
      });
      setRider(res.rider);
      setNotice(res.rider.available ? "You are now Online." : "You are now Offline.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not update availability.");
    }
  };

  const runAction = async (
    delivery: RiderDelivery,
    action: "accept" | "pickup" | "deliver"
  ) => {
    setNotice("");
    const payload: Record<string, string> = { expectedStatus: delivery.status };
    if (action === "deliver") {
      const code = (codes[delivery.id] || "").trim();
      if (!/^\d{6}$/.test(code)) {
        setNotice("Enter the customer's 6-digit delivery verification code.");
        return;
      }
      payload.verificationCode = code;
    }
    try {
      await riderFetch(`/rider/deliveries/${encodeURIComponent(delivery.id)}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setNotice(`Delivery ${delivery.orderId} updated (${action}).`);
      await loadDeliveries();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Action failed.");
    }
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-sm text-muted">
        Checking rider session…
      </div>
    );
  }

  if (!rider) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white">
              <Truck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold text-ink">MFC Rider</h1>
              <p className="text-xs text-muted">Delivery Partner Console</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">Email</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-border bg-page px-3.5 text-sm outline-none focus:border-brand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-border bg-page px-3.5 text-sm outline-none focus:border-brand"
              />
            </div>
            {notice && (
              <p className="rounded-xl bg-[#FEE2E2] p-3 text-xs font-medium text-[#991B1B]">
                {notice}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="min-h-[46px] w-full rounded-xl bg-brand text-sm font-bold text-white disabled:opacity-50"
            >
              {busy ? "Signing in…" : "Sign In"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-6">
      <header className="flex items-center justify-between gap-3 rounded-2xl bg-brand-dark p-4 text-white">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-border">MFC Rider</p>
          <h1 className="text-lg font-bold">{rider.name}</h1>
          {branches.length > 0 && (
            <p className="text-xs text-border">Branch: {branches.join(", ")}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </button>
      </header>

      <section className="mt-4 flex items-center justify-between rounded-2xl border border-border bg-card p-4">
        <div>
          <p className="text-xs font-medium text-muted">Duty Status</p>
          <p className="text-sm font-bold text-ink">
            {rider.available ? "Online — Ready for Assignments" : "Offline"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void toggleAvailability()}
          className={`min-h-[40px] rounded-full px-4 text-xs font-bold text-white ${
            rider.available ? "bg-[#14663b]" : "bg-[#57534e]"
          }`}
        >
          {rider.available ? "Go Offline" : "Go Online"}
        </button>
      </section>

      {notice && (
        <p className="mt-3 rounded-xl border border-border bg-card p-3 text-xs font-medium text-ink">
          {notice}
        </p>
      )}

      <section className="mt-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink">
            My Deliveries ({deliveries.length})
          </h2>
          <button
            type="button"
            onClick={() => void loadDeliveries()}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-semibold text-ink"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>

        {deliveries.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-center text-xs text-muted">
            No deliveries assigned right now. Stay online to receive assignments from your branch.
          </div>
        ) : (
          <div className="space-y-3">
            {deliveries.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl border border-border bg-card p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-ink">{d.orderId}</span>
                  <span className="rounded-full bg-page px-2.5 py-0.5 text-[11px] font-bold text-brand-dark">
                    {d.status}
                  </span>
                </div>
                {d.customerName && (
                  <p className="mt-1.5 text-xs font-medium text-ink">
                    {d.customerName}
                    {d.customerPhone ? ` · ${d.customerPhone}` : ""}
                  </p>
                )}
                {d.deliveryAddress && (
                  <p className="mt-1 flex items-start gap-1.5 text-xs text-muted">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                    {d.deliveryAddress}
                  </p>
                )}

                {d.status === "ASSIGNED" && (
                  <button
                    type="button"
                    onClick={() => void runAction(d, "accept")}
                    className="mt-4 min-h-[42px] w-full rounded-xl bg-brand text-xs font-bold text-white"
                  >
                    Accept Delivery
                  </button>
                )}
                {d.status === "ACCEPTED" && (
                  <button
                    type="button"
                    onClick={() => void runAction(d, "pickup")}
                    className="mt-4 min-h-[42px] w-full rounded-xl bg-brand-dark text-xs font-bold text-white"
                  >
                    Mark Picked Up
                  </button>
                )}
                {d.status === "PICKED_UP" && (
                  <div className="mt-4 flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="6-digit code"
                      value={codes[d.id] || ""}
                      onChange={(e) =>
                        setCodes((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      className="min-h-[42px] flex-1 rounded-xl border border-border bg-page px-3 text-center font-mono text-sm tracking-widest outline-none focus:border-brand"
                    />
                    <button
                      type="button"
                      onClick={() => void runAction(d, "deliver")}
                      className="min-h-[42px] rounded-xl bg-[#14663b] px-4 text-xs font-bold text-white"
                    >
                      Complete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

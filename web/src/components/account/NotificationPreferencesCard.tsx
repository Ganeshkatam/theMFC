"use client";

import React from "react";
import { Bell } from "lucide-react";
import type { NotificationPrefs } from "./types";

interface NotificationPreferencesCardProps {
  prefs: NotificationPrefs;
  onTogglePref: (key: keyof NotificationPrefs, next: boolean) => Promise<void>;
  prefsBusy: boolean;
  pushSupported: boolean;
  pushConfigured: boolean;
  devicePushRegistered: boolean;
  pushBusy: boolean;
  onToggleBrowserPush: () => Promise<void>;
  disabled?: boolean;
  compact?: boolean;
}

const CHANNEL_ITEMS: {
  key: keyof NotificationPrefs;
  title: string;
  description: string;
}[] = [
  {
    key: "emailEnabled",
    title: "Email Notifications",
    description: "Order confirmations, receipts, and status updates sent to your email.",
  },
  {
    key: "inAppEnabled",
    title: "In-App Updates",
    description: "Show order and reservation alerts in the notification bell in your header.",
  },
  {
    key: "pushEnabled",
    title: "Device Alerts",
    description: "Allow real-time push alerts on devices where browser notifications are enabled.",
  },
];

const TOPIC_ITEMS: {
  key: keyof NotificationPrefs;
  title: string;
  description: string;
}[] = [
  {
    key: "orderUpdatesEnabled",
    title: "Order Updates",
    description: "Preparation, ready-for-pickup, out-for-delivery, and completion alerts.",
  },
  {
    key: "reservationUpdatesEnabled",
    title: "Reservation Updates",
    description: "Table reservation confirmations, status updates, and cancellations.",
  },
  {
    key: "promotionalOffersEnabled",
    title: "Promotional Offers",
    description: "Optional menu announcements and MFC restaurant offers. Off by default.",
  },
];

function PrefSwitchRow({
  idPrefix,
  itemKey,
  title,
  description,
  checked,
  disabled,
  onToggle,
}: {
  idPrefix: string;
  itemKey: keyof NotificationPrefs;
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (key: keyof NotificationPrefs, next: boolean) => Promise<void>;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <p id={`${idPrefix}-${itemKey}`} className="text-sm font-bold text-[#241309]">
          {title}
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-[#574E45]">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${idPrefix}-${itemKey}`}
        disabled={disabled}
        onClick={() => void onToggle(itemKey, !checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none ${
          checked ? "bg-[#EA580C]" : "bg-[#D6C5B3]"
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
            checked ? "translate-x-[22px]" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}

export function NotificationPreferencesCard({
  prefs,
  onTogglePref,
  prefsBusy,
  pushSupported,
  pushConfigured,
  devicePushRegistered,
  pushBusy,
  onToggleBrowserPush,
  disabled = false,
  compact = false,
}: NotificationPreferencesCardProps) {
  const switchDisabled = prefsBusy || disabled;

  return (
    <section
      aria-labelledby="notification-settings-heading"
      className="rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6"
    >
      <div className="flex items-center gap-2.5 border-b border-[#EFE1D2] pb-3.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#C2410C]">
          <Bell className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
        </span>
        <div>
          <h2
            id="notification-settings-heading"
            className={
              compact
                ? "font-serif text-xl font-bold text-[#241309]"
                : "font-serif text-2xl font-bold text-[#241309]"
            }
          >
            Notification Preferences
          </h2>
          <p className="text-xs text-[#574E45]">
            Choose what updates you receive and how MFC reaches you.
          </p>
        </div>
      </div>

      {/* Topic Controls */}
      <div className="mt-4">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6B5B4E]">
          Alert Topics
        </p>
        <div className="divide-y divide-[#F2E5D6] overflow-hidden rounded-2xl border border-[#EFE1D2] bg-white">
          {TOPIC_ITEMS.map((item) => (
            <PrefSwitchRow
              key={item.key}
              idPrefix={compact ? "cmp-topic" : "topic"}
              itemKey={item.key}
              title={item.title}
              description={item.description}
              checked={prefs[item.key]}
              disabled={switchDisabled}
              onToggle={onTogglePref}
            />
          ))}
        </div>
      </div>

      {/* Channel Controls */}
      <div className="mt-4">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6B5B4E]">
          Delivery Channels
        </p>
        <div className="divide-y divide-[#F2E5D6] overflow-hidden rounded-2xl border border-[#EFE1D2] bg-white">
          {CHANNEL_ITEMS.map((item) => (
            <PrefSwitchRow
              key={item.key}
              idPrefix={compact ? "cmp-pref" : "pref"}
              itemKey={item.key}
              title={item.title}
              description={item.description}
              checked={prefs[item.key]}
              disabled={switchDisabled}
              onToggle={onTogglePref}
            />
          ))}
        </div>
      </div>

      {/* This Device Push Registration */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#EFE1D2] bg-[#FCF4E8]/80 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FBEADC] text-[#D94F04]"
          >
            <Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#241309]">This Device</p>
            <p className="mt-0.5 text-xs text-[#574E45]">
              {!pushSupported || !pushConfigured
                ? "Browser alerts aren't available on this browser right now."
                : devicePushRegistered
                  ? "Browser alerts are enabled on this device."
                  : "Enable browser alerts for instant updates while away from this tab."}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={pushBusy || !pushSupported || !pushConfigured || disabled}
          onClick={() => void onToggleBrowserPush()}
          className={`min-h-[40px] shrink-0 rounded-full px-5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
            devicePushRegistered
              ? "border border-[#DECBB8] bg-white text-[#241309] hover:bg-[#FCF6EA]"
              : "bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] text-white shadow-[0_4px_12px_rgba(194,65,12,0.2)] hover:opacity-95"
          }`}
        >
          {pushBusy
            ? "Updating…"
            : !pushSupported || !pushConfigured
              ? "Alerts unavailable"
              : devicePushRegistered
                ? "Disable on this device"
                : "Enable on this device"}
        </button>
      </div>
    </section>
  );
}

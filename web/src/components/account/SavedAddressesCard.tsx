"use client";

import React from "react";
import {
  Briefcase,
  ChevronRight,
  Home,
  MapPin,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import {
  formatAddressSummary,
  formatIndianPhoneDisplay,
  type SavedAddress,
} from "./types";

interface SavedAddressesCardProps {
  addresses: SavedAddress[];
  onAddNew: () => void;
  onEdit: (addr: SavedAddress) => void;
  onDelete: (id: string) => void;
  onSetDefault: (id: string) => void;
  onViewAll?: () => void;
  compact?: boolean;
  disabled?: boolean;
}

export function SavedAddressesCard({
  addresses,
  onAddNew,
  onEdit,
  onDelete,
  onSetDefault,
  onViewAll,
  compact = false,
  disabled = false,
}: SavedAddressesCardProps) {
  const visible = compact ? addresses.slice(0, 2) : addresses;

  const renderTagIcon = (tag: SavedAddress["tag"]) => {
    if (tag === "Work") return Briefcase;
    if (tag === "Other") return MapPin;
    return Home;
  };

  return (
    <section
      aria-labelledby="saved-addresses-heading"
      className="rounded-[22px] border border-[#EEDEC9] bg-[#FFFCF8] p-5 shadow-[0_4px_18px_rgba(36,19,9,0.04)] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE1D2] pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDF2E7] text-[#C2410C]">
            <MapPin className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
          </span>
          <div>
            <h2
              id="saved-addresses-heading"
              className="font-serif text-xl font-bold text-[#241309]"
            >
              Saved Addresses
            </h2>
            {!compact && (
              <p className="text-xs text-[#574E45]">
                Manage delivery addresses for faster checkout.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onAddNew}
          className={
            compact
              ? "inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-xs font-bold text-[#C2410C] transition hover:bg-[#FFF0E0] disabled:opacity-50"
              : "inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[linear-gradient(90deg,#EA580C_0%,#C2410C_100%)] px-4 text-xs font-bold text-white shadow-[0_6px_16px_rgba(194,65,12,0.22)] transition hover:opacity-95 disabled:opacity-50"
          }
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add New
        </button>
      </div>

      <div className="mt-4 space-y-2.5">
        {addresses.length === 0 ? (
          <EmptyState
            variant="addresses"
            flat
            title="No Saved Addresses"
            description="Add a delivery address for faster checkout at Thagarapuvalasa or Sangivalasa."
            actionLabel="Add Address"
            onAction={onAddNew}
            actionVariant="outline"
          />
        ) : (
          visible.map((addr) => {
            const TagIcon = renderTagIcon(addr.tag);
            const summary = formatAddressSummary(addr);
            const contact = formatIndianPhoneDisplay(addr.contactNumber);

            return (
              <div
                key={addr.id}
                className={`rounded-2xl border p-3.5 transition ${
                  addr.isDefault
                    ? "border-[#F0CBA8] bg-[#FFF5EC]"
                    : "border-[#EFE1D2] bg-white"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        addr.isDefault
                          ? "bg-[#FBE2CA] text-[#C2410C]"
                          : "bg-[#FAF2E7] text-[#6B5B4E]"
                      }`}
                    >
                      <TagIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#241309]">
                          {addr.tag}
                        </span>
                        {addr.isDefault && (
                          <span className="rounded-full bg-[#FDE4CE] px-2 py-0.5 text-[10.5px] font-bold text-[#C2410C]">
                            Default
                          </span>
                        )}
                      </div>
                      {(addr.recipientName || contact) && (
                        <p className="mt-0.5 text-xs font-medium text-[#3D2E25]">
                          {addr.recipientName}
                          {addr.recipientName && contact ? " · " : ""}
                          {contact && <span className="tabular-nums">{contact}</span>}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs leading-relaxed text-[#574E45]">
                        {summary}
                      </p>
                      {addr.deliveryInstructions && !compact && (
                        <p className="mt-1 text-[11.5px] italic text-[#6B5B4E]">
                          Note: {addr.deliveryInstructions}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFE1D2]/80 pt-2.5">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onSetDefault(addr.id)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#DECBB8] bg-white px-3 text-[11.5px] font-semibold text-[#4E433A] hover:border-saffron hover:text-[#C2410C] disabled:opacity-50"
                    >
                      <Star className="h-3 w-3" aria-hidden="true" />
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`Edit ${addr.tag} address`}
                    onClick={() => onEdit(addr)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#DECBB8] bg-white px-3 text-[11.5px] font-semibold text-[#241309] hover:border-saffron hover:text-[#C2410C] disabled:opacity-50"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`Delete ${addr.tag} address`}
                    onClick={() => onDelete(addr.id)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#F3C8CD] bg-white px-3 text-[11.5px] font-semibold text-[#991B1B] hover:bg-[#FCECED] disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {compact && onViewAll && addresses.length > 0 && (
        <button
          type="button"
          onClick={onViewAll}
          className="mt-3 flex min-h-[38px] w-full items-center justify-between rounded-xl px-2 text-xs font-bold text-[#3D2E25] transition hover:bg-[#FAF2E7] hover:text-[#C2410C]"
        >
          <span>View All Addresses ({addresses.length})</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

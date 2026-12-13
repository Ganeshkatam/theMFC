import React from "react";

export type BadgeStatus = "Success" | "Warning" | "Error" | "Neutral";

const STATUS_CLASSES: Record<BadgeStatus, string> = {
  Success: "bg-[#14663b] text-white",
  Warning: "bg-[#9e5705] text-white",
  Error: "bg-[#b81429] text-white",
  Neutral: "bg-[#404754] text-white",
};

export function StatusBadge({
  status = "Success",
  label,
  className = "",
}: {
  status?: BadgeStatus;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full px-[10px] py-[6px] font-sans text-[13px] font-medium leading-normal whitespace-nowrap ${STATUS_CLASSES[status]} ${className}`}
    >
      {label}
    </span>
  );
}

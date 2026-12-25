import React from "react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "Primary" | "Secondary" | "Tertiary";
  size?: "Small" | "Medium";
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps["variant"]>, string> = {
  Primary:
    "bg-saffron text-cream hover:bg-saffron-deep border border-transparent",
  Secondary:
    "bg-surface text-saffron border border-saffron/40 hover:border-saffron hover:bg-parchment",
  Tertiary:
    "bg-surface text-charcoal border border-border-warm hover:border-charcoal/40",
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps["size"]>, string> = {
  Small: "min-h-[36px] px-[12px] py-[8px] text-[14px]",
  Medium: "min-h-[44px] px-[18px] py-[12px] text-[16px]",
};

export function Button({
  variant = "Primary",
  size = "Medium",
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-[12px] font-sans font-semibold leading-normal transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

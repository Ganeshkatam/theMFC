"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface CustomDropdownOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface CustomDropdownProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: CustomDropdownOption[];
  placeholder?: string;
  leadingIcon?: React.ReactNode;
  disabled?: boolean;
  variant?: "field" | "pill";
  align?: "left" | "right";
  emptyText?: string;
  maxHeightClass?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  className?: string;
  buttonClassName?: string;
}

export function CustomDropdown({
  id,
  name,
  value,
  onChange,
  options,
  placeholder = "Select an option",
  leadingIcon,
  disabled = false,
  variant = "field",
  align = "left",
  emptyText = "No options available",
  maxHeightClass = "max-h-64",
  ariaLabel,
  ariaInvalid = false,
  ariaDescribedBy,
  className = "",
  buttonClassName = "",
}: CustomDropdownProps) {
  const reactId = useId();
  const triggerId = id || `mfc-dropdown-${reactId}`;
  const listboxId = `${triggerId}-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeaheadRef = useRef<{ query: string; timer: number | null }>({
    query: "",
    timer: null,
  });

  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const isDisabled = disabled;

  const findNextEnabled = (start: number, step: 1 | -1): number => {
    if (options.length === 0) return -1;
    let idx = start;
    for (let i = 0; i < options.length; i++) {
      idx = (idx + step + options.length) % options.length;
      if (!options[idx].disabled) return idx;
    }
    return -1;
  };

  const openMenu = (preferredIndex?: number) => {
    if (isDisabled) return;
    // Viewport-aware vertical placement
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 260 && spaceAbove > spaceBelow);
    } else {
      setOpenUpward(false);
    }

    const initialIdx =
      typeof preferredIndex === "number" && preferredIndex >= 0
        ? preferredIndex
        : options.findIndex((o) => o.value === value && !o.disabled);
    const fallbackIdx =
      initialIdx >= 0 ? initialIdx : options.findIndex((o) => !o.disabled);
    setActiveIndex(fallbackIdx);
    setOpen(true);
  };

  const closeMenu = (returnFocus = false) => {
    setOpen(false);
    setActiveIndex(-1);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  };

  const commitOption = (opt: CustomDropdownOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    closeMenu(true);
  };

  // Close when clicking outside or losing focus outside the widget
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        closeMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu(true);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Keep active option visible in scrollable listbox
  useEffect(() => {
    if (!open || activeIndex < 0 || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-index="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  // Clear pending typeahead timer on unmount
  useEffect(() => {
    return () => {
      if (typeaheadRef.current.timer !== null) {
        window.clearTimeout(typeaheadRef.current.timer);
      }
    };
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (isDisabled) return;

    if (!open) {
      if (
        e.key === "ArrowDown" ||
        e.key === "Enter" ||
        e.key === " "
      ) {
        e.preventDefault();
        openMenu();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const last = [...options]
          .map((o, i) => ({ o, i }))
          .reverse()
          .find((entry) => !entry.o.disabled)?.i;
        openMenu(last);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => findNextEnabled(prev < 0 ? -1 : prev, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        findNextEnabled(prev < 0 ? options.length : prev, -1)
      );
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(options.findIndex((o) => !o.disabled));
    } else if (e.key === "End") {
      e.preventDefault();
      const last = [...options]
        .map((o, i) => ({ o, i }))
        .reverse()
        .find((entry) => !entry.o.disabled)?.i;
      setActiveIndex(last ?? -1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const opt = options[activeIndex];
      if (opt && !opt.disabled) commitOption(opt);
    } else if (e.key === "Tab") {
      closeMenu(false);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const state = typeaheadRef.current;
      state.query = `${state.query}${e.key.toLowerCase()}`;
      if (state.timer !== null) window.clearTimeout(state.timer);
      state.timer = window.setTimeout(() => {
        state.query = "";
        state.timer = null;
      }, 500);
      const idx = options.findIndex(
        (o) => !o.disabled && o.label.toLowerCase().startsWith(state.query)
      );
      if (idx >= 0) setActiveIndex(idx);
    }
  };

  const triggerBase =
    variant === "pill"
      ? `min-h-[42px] rounded-full border bg-[#FFFCF8] px-4 text-[13.5px] font-semibold ${
          open
            ? "border-saffron ring-2 ring-saffron/15"
            : "border-[#E3D0BC] hover:border-saffron/70"
        }`
      : `min-h-[48px] w-full rounded-xl border bg-white px-3.5 text-sm font-medium ${
          ariaInvalid
            ? "border-[#C82333] ring-2 ring-[#C82333]/10"
            : open
              ? "border-saffron ring-2 ring-saffron/15"
              : "border-[#DFD2C5] hover:border-[#C7B39F]"
        }`;

  const activeDescendantId =
    open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div ref={containerRef} className={`relative ${variant === "pill" ? "inline-block" : "w-full"} ${className}`}>
      {name && <input type="hidden" name={name} value={value} />}

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        disabled={isDisabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeDescendantId}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`flex items-center justify-between gap-2 text-left outline-none transition focus-visible:border-saffron focus-visible:ring-2 focus-visible:ring-saffron/25 disabled:cursor-not-allowed disabled:bg-[#FAF6F2] disabled:text-[#8E7B6D] ${triggerBase} ${buttonClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {leadingIcon && (
            <span
              aria-hidden="true"
              className={`shrink-0 ${
                isDisabled ? "text-[#9A897B]" : "text-[#6E5C50]"
              }`}
            >
              {leadingIcon}
            </span>
          )}
          <span
            className={`truncate ${
              selectedOption ? "text-[#241309]" : "text-[#7A685B]"
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-[#6E5C50] transition-transform duration-200 motion-reduce:transition-none ${
            open ? "rotate-180 text-saffron" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          tabIndex={-1}
          aria-label={ariaLabel || placeholder}
          className={`absolute z-50 ${
            openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
          } ${
            align === "right" ? "right-0 min-w-full" : "left-0 min-w-full"
          } ${maxHeightClass} overflow-y-auto overscroll-contain rounded-2xl border border-[#E9D8C7] bg-white p-1.5 shadow-[0_14px_34px_rgba(36,19,9,0.14)] focus:outline-none motion-safe:animate-[mfc-dropdown-in_0.16s_ease-out]`}
        >
          {options.length === 0 ? (
            <li className="px-3 py-2.5 text-center text-xs font-medium text-[#7A685B]">
              {emptyText}
            </li>
          ) : (
            options.map((opt, idx) => {
              const selected = opt.value === value;
              const active = idx === activeIndex;
              return (
                <li
                  key={`${opt.value}-${idx}`}
                  id={`${listboxId}-opt-${idx}`}
                  data-index={idx}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={opt.disabled || undefined}
                  onMouseEnter={() => {
                    if (!opt.disabled) setActiveIndex(idx);
                  }}
                  onMouseDown={(e) => {
                    // Prevent button blur before option click commits
                    e.preventDefault();
                  }}
                  onClick={() => commitOption(opt)}
                  className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
                    opt.disabled
                      ? "cursor-not-allowed text-[#A8978A]"
                      : selected
                        ? "bg-[#FFF1E6] font-bold text-[#241309]"
                        : active
                          ? "bg-[#FAF2EA] font-medium text-[#241309]"
                          : "font-medium text-[#3D2E25] hover:bg-[#FAF2EA]"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{opt.label}</span>
                    {opt.description && (
                      <span className="mt-0.5 block truncate text-[11.5px] font-normal text-[#6E5C50]">
                        {opt.description}
                      </span>
                    )}
                  </span>
                  {selected && (
                    <Check
                      className="h-4 w-4 shrink-0 text-saffron"
                      strokeWidth={2.75}
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

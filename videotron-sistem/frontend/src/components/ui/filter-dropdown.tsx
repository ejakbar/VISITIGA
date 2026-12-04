"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Filter } from "lucide-react";

export interface FilterDropdownOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}

export function FilterDropdown<T extends string>({
  value,
  onChange,
  options,
  icon: Icon = Filter,
  ariaLabel = "Filter",
  size = "sm",
  className = "",
}: {
  value: T;
  onChange: (next: T) => void;
  options: ReadonlyArray<FilterDropdownOption<T>>;
  icon?: React.ComponentType<{ className?: string }>;
  ariaLabel?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selected = options.find((o) => o.value === value) ?? options[0];
  const ActiveIcon = selected?.icon ?? Icon;

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#e4e7ec] bg-white font-semibold text-[#141c27] transition-colors hover:border-[#f25f22]/60 focus:border-[#f25f22] focus:outline-none ${
          size === "md" ? "h-9 px-3 text-xs" : "h-8 px-2.5 text-[11.5px]"
        }`}
      >
        <span className="flex items-center gap-1.5 truncate">
          <ActiveIcon className="h-3.5 w-3.5 shrink-0 text-[#f25f22]" />
          <span className="truncate">{selected?.label ?? value}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? "rotate-180 text-[#f25f22]" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 z-40 mt-1.5 min-w-[180px] overflow-hidden rounded-xl border border-[#e4e7ec] bg-white p-1 shadow-lg"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            const OptIcon = opt.icon ?? Icon;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                  isSelected
                    ? "bg-[#fff4ef] font-semibold text-[#f25f22]"
                    : "font-medium text-[#141c27] hover:bg-[#f8f9ff]"
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <OptIcon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isSelected ? "text-[#f25f22]" : "text-slate-400"
                    }`}
                  />
                  <span className="truncate">{opt.label}</span>
                </span>
                {isSelected && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#f25f22]" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

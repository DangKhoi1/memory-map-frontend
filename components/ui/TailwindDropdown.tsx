"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
}

interface TailwindDropdownProps {
  id?: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  surface?: "paper" | "cinema";
  compact?: boolean;
  align?: "left" | "right";
  menuDirection?: "down" | "up";
  className?: string;
}

export function TailwindDropdown({
  id,
  value,
  options,
  onChange,
  placeholder = "Chọn…",
  ariaLabel,
  surface = "paper",
  compact = false,
  align = "left",
  menuDirection = "down",
  className = "",
}: TailwindDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const triggerSurface =
    surface === "cinema"
      ? "border-white/15 bg-white/10 text-[var(--on-accent)] hover:bg-white/15 focus-visible:ring-white/30"
      : "border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:border-[var(--ink-muted)]/60 focus-visible:ring-[var(--accent-pine)]/25";

  const triggerSize = compact
    ? "h-8 rounded-lg px-2.5 text-[11px] font-semibold sm:text-xs"
    : "h-9 rounded-xl px-3 text-xs font-semibold";

  const menuSurface =
    surface === "cinema"
      ? "border-white/15 bg-[#0f172a]/95 text-white backdrop-blur-xl"
      : "border-[var(--line-soft)] bg-[var(--paper-card)] text-[var(--ink-primary)]";

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full cursor-pointer items-center justify-between gap-1.5 border transition-colors focus-visible:ring-2 focus-visible:outline-none ${triggerSurface} ${triggerSize}`}
      >
        <span className="min-w-0 truncate text-left">
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          } ${surface === "cinema" ? "text-white/70" : "text-[var(--ink-muted)]"}`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute z-50 max-h-56 w-max min-w-full max-w-[260px] overflow-y-auto rounded-xl border p-1 shadow-xl ${
            menuDirection === "up" ? "bottom-full mb-1.5" : "top-full mt-1.5"
          } ${align === "right" ? "right-0" : "left-0"} ${menuSurface}`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                    isSelected
                      ? surface === "cinema"
                        ? "bg-white/15 font-semibold text-white"
                        : "bg-[var(--accent-pine-bg)] font-semibold text-[var(--accent-pine)]"
                      : surface === "cinema"
                        ? "text-white/80 hover:bg-white/10 hover:text-white"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

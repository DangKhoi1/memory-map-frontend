"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

interface TailwindDatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD or ""
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  allowClear?: boolean;
  compact?: boolean;
  align?: "left" | "right";
  className?: string;
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function parseIsoDate(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDisplayDDMMYY(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return "";
  const dd = String(parsed.getDate()).padStart(2, "0");
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const yy = String(parsed.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

export function TailwindDatePicker({
  id,
  value,
  onChange,
  placeholder = "Chọn ngày",
  ariaLabel,
  allowClear = false,
  compact = false,
  align = "left",
  className = "",
}: TailwindDatePickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedDate = useMemo(() => parseIsoDate(value), [value]);
  const [viewYear, setViewYear] = useState(() => selectedDate?.getFullYear() ?? 2026);
  const [viewMonth, setViewMonth] = useState(() => selectedDate?.getMonth() ?? 0);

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

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: toIsoDate(new Date(viewYear, viewMonth, d)),
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  const displayText = formatDisplayDDMMYY(value);

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel ?? placeholder}
        onClick={() => {
          if (!open) {
            const base = parseIsoDate(value) ?? new Date();
            setViewYear(base.getFullYear());
            setViewMonth(base.getMonth());
          }
          setOpen((prev) => !prev);
        }}
        className={`flex w-full cursor-pointer items-center justify-between gap-1.5 border border-[var(--line-soft)] bg-[var(--paper-bg)] text-left transition-colors hover:border-[var(--ink-muted)]/60 focus-visible:border-[var(--accent-pine)] focus-visible:ring-2 focus-visible:ring-[var(--accent-pine)]/25 focus-visible:outline-none ${
          compact ? "h-8 rounded-lg px-2 text-[11px]" : "h-9 rounded-xl px-2.5 text-xs"
        }`}
      >
        <span
          className={`min-w-0 truncate tabular-nums ${
            displayText ? "font-medium text-[var(--ink-primary)]" : "text-[var(--ink-muted)]"
          }`}
        >
          {displayText || placeholder}
        </span>
        <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={ariaLabel ?? "Chọn ngày"}
          className={`absolute top-full z-50 mt-1.5 w-[256px] rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-3 text-[var(--ink-primary)] shadow-2xl ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Tháng trước"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-soft)] text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs font-bold tabular-nums">
              Tháng {viewMonth + 1}/{viewYear}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Tháng sau"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-soft)] text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[var(--ink-muted)]">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="mt-0.5 grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-7" />;
              }
              const isSelected = cell.iso === value;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso!);
                    setOpen(false);
                  }}
                  className={`flex h-7 w-full cursor-pointer items-center justify-center rounded-lg text-[11px] font-medium tabular-nums transition-colors ${
                    isSelected
                      ? "bg-[var(--accent-pine)] font-bold text-[var(--on-accent)]"
                      : "text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[var(--line-soft)] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(toIsoDate(new Date()));
                setOpen(false);
              }}
              className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold text-[var(--accent-pine)] hover:bg-[var(--accent-pine-bg)]"
            >
              Hôm nay
            </button>
            {allowClear && value ? (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
              >
                <X className="h-3 w-3" />
                Xóa lọc
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
              >
                Đóng
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

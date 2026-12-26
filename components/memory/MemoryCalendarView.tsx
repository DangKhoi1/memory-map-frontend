"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, ChevronLeft, ChevronRight, Clock, MapPin } from "lucide-react";
import { formatDateDDMMYY, getTripLibraryData, type MemoryPhoto, type TripRecord } from "@/lib/db";
import { buildCalendarDayMap } from "@/lib/memoryViews";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

export function MemoryCalendarView() {
  const [library, setLibrary] = useState<Array<{ trip: TripRecord; photos: MemoryPhoto[] }>>([]);
  const [loaded, setLoaded] = useState(false);

  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(11); // 0..11
  const [selectedIso, setSelectedIso] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    const now = new Date();
    const todayY = now.getFullYear();
    const todayM = now.getMonth();
    const todayIso = `${todayY}-${String(todayM + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    void getTripLibraryData()
      .then((data) => {
        if (cancelled) return;
        setLibrary(data);
        const dayMap = buildCalendarDayMap(data);
        const keys = Array.from(dayMap.keys()).sort();
        if (keys.length > 0) {
          const latest = keys[keys.length - 1];
          const [y, m] = latest.split("-").map(Number);
          if (y && m) {
            setViewYear(y);
            setViewMonth(m - 1);
            setSelectedIso(latest);
            return;
          }
        }
        setViewYear(todayY);
        setViewMonth(todayM);
        setSelectedIso(todayIso);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dayMap = useMemo(() => buildCalendarDayMap(library), [library]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Thứ Hai = 0 ... Chủ Nhật = 6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(viewMonth + 1).padStart(2, "0");
      const dStr = String(d).padStart(2, "0");
      cells.push({ day: d, iso: `${viewYear}-${mStr}-${dStr}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedBucket = dayMap.get(selectedIso) ?? null;

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  return (
    <div className="journal-backdrop min-h-dvh text-[var(--ink-primary)]">
      <header className="ios-safe-top sticky top-0 z-[35] border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)] sm:h-8 sm:w-8"
              aria-label="Quay lại Trang chủ"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold leading-tight">Lịch ký ức</h1>
              <p className="hidden text-xs text-[var(--ink-muted)] sm:block">
                Khám phá lại những ngày có kỷ niệm theo tháng và năm
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/timeline"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:h-8 sm:text-xs"
            >
              <Clock className="h-4 w-4 text-[var(--accent-pine)] sm:h-3.5 sm:w-3.5" />
              Dòng thời gian
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 pb-3">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)]"
              aria-label="Tháng trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-center">
              <p className="text-base font-bold tabular-nums">
                Tháng {viewMonth + 1} / {viewYear}
              </p>
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)]"
              aria-label="Tháng sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[var(--ink-muted)]">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1.5">
                {wd}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} className="aspect-square" />;
              const bucket = dayMap.get(cell.iso);
              const count = bucket?.entries.length ?? 0;
              const isSelected = selectedIso === cell.iso;
              const thumbEntry = bucket?.entries.find(
                (e) => e.photo.thumbnailUrl || e.photo.storyUrl
              );
              const thumbSrc = thumbEntry
                ? thumbEntry.photo.thumbnailUrl ?? thumbEntry.photo.storyUrl
                : null;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedIso(cell.iso)}
                  className={`relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border text-sm font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? "border-[var(--accent-pine)] ring-2 ring-[var(--accent-pine)]/40 bg-[var(--accent-pine)] text-[var(--on-accent)]"
                      : count > 0
                        ? "border-[var(--accent-amber)]/50 bg-[var(--accent-amber-bg)]/70 text-[var(--ink-primary)] hover:border-[var(--accent-pine)]"
                        : "border-transparent bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
                  }`}
                >
                  {thumbSrc && (
                    <>
                      <img
                        src={thumbSrc}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                      />
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 ${
                          isSelected ? "bg-[var(--accent-pine)]/55" : "bg-black/35"
                        }`}
                      />
                    </>
                  )}
                  <span
                    className={`relative z-10 leading-none ${
                      thumbSrc ? "text-white drop-shadow" : ""
                    }`}
                  >
                    {cell.day}
                  </span>
                  {count > 0 && (
                    <span
                      className={`relative z-10 mt-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        thumbSrc
                          ? "bg-black/65 text-[var(--accent-mustard)]"
                          : isSelected
                            ? "text-[var(--on-accent)]"
                            : "text-[var(--accent-amber)]"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-[var(--line-soft)] pb-3">
            <Calendar className="h-4 w-4 text-[var(--accent-amber)]" />
            <h2 className="text-sm font-bold tabular-nums">
              {selectedIso.split("-").reverse().join("/")}
            </h2>
          </div>

          {!loaded ? (
            <p className="py-10 text-center text-xs text-[var(--ink-muted)]">
              Đang tải dữ liệu lịch…
            </p>
          ) : !selectedBucket ? (
            <div className="flex flex-col items-center py-8 text-center">
              <img
                src="/assets/illustrations/empty-search.jpg"
                alt="Không có ký ức ngày này"
                className="w-24 rounded-2xl border border-[var(--line-soft)] object-cover"
              />
              <p className="mt-3 text-sm font-medium text-[var(--ink-secondary)]">
                Chưa có ký ức nào vào ngày này.
              </p>
            </div>
          ) : (
            <div key={selectedIso} className="ui-fade-in mt-3 space-y-2.5">
              <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                {selectedBucket.entries.length} điểm · {selectedBucket.groupCount} mục
              </p>
              {selectedBucket.entries.map((entry) => (
                <Link
                  key={`${entry.tripId}-${entry.photo.id}`}
                  href={`/trips/${entry.tripId}?focus=${encodeURIComponent(entry.photo.id)}`}
                  className="flex items-center gap-3 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-2.5 transition-colors hover:border-[var(--accent-pine)]"
                >
                  {entry.photo.thumbnailUrl ? (
                    <img
                      src={entry.photo.thumbnailUrl}
                      alt={entry.photo.placeName || entry.photo.fileName}
                      className="h-14 w-14 shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[var(--paper-muted)] text-[10px] font-bold text-[var(--ink-muted)]">
                      ĐIỂM
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[var(--ink-primary)]">
                      {entry.photo.placeName || entry.photo.caption || entry.photo.fileName}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                      {entry.tripTitle} · {entry.photo.groupName ?? "Chuyến đi chính"}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[var(--accent-pine)] tabular-nums">
                      <MapPin className="h-3 w-3" />
                      {entry.photo.provinceNew ?? formatDateDDMMYY(entry.photo.capturedAtMs)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

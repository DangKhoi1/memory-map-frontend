"use client";

import { type CSSProperties, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, CloudSun, MapPin, Search, X } from "lucide-react";
import {
  formatDateDDMMYY,
  formatDateTimeDDMMYY,
  getCategoryLabel,
  getTripLibraryData,
  type MemoryPhoto,
  type TripRecord,
} from "@/lib/db";
import { filterTimelineEntries } from "@/lib/memoryViews";
import { TailwindDatePicker } from "@/components/ui/TailwindDatePicker";
import { TailwindDropdown } from "@/components/ui/TailwindDropdown";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export function MemoryTimelineView() {
  const [library, setLibrary] = useState<Array<{ trip: TripRecord; photos: MemoryPhoto[] }>>([]);
  const [loaded, setLoaded] = useState(false);

  const [query, setQuery] = useState("");
  const [tripFilter, setTripFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");

  useEffect(() => {
    let cancelled = false;
    void getTripLibraryData()
      .then((data) => {
        if (!cancelled) setLibrary(data);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const entries = useMemo(
    () =>
      filterTimelineEntries(library, {
        query,
        tripId: tripFilter,
        dateFrom,
        dateTo,
        sortOrder,
      }),
    [library, query, tripFilter, dateFrom, dateTo, sortOrder]
  );

  const totalCount = useMemo(
    () =>
      library.reduce(
        (sum, { photos }) => sum + photos.filter((photo) => !photo.isDuplicate).length,
        0
      ),
    [library]
  );

  const hasActiveFilters = Boolean(
    query.trim() || tripFilter !== "all" || dateFrom || dateTo
  );

  function resetFilters() {
    setQuery("");
    setTripFilter("all");
    setDateFrom("");
    setDateTo("");
  }

  const groupedByDay = useMemo(() => {
    const map = new Map<string, typeof entries>();
    for (const item of entries) {
      const dayLabel = formatDateDDMMYY(item.photo.capturedAtMs) || item.photo.dayKey;
      const list = map.get(dayLabel) ?? [];
      list.push(item);
      map.set(dayLabel, list);
    }
    return Array.from(map.entries()).map(([dayLabel, items]) => ({ dayLabel, items }));
  }, [entries]);

  return (
    <div className="journal-backdrop min-h-dvh text-[var(--ink-primary)]">
      <header className="ios-safe-top sticky top-0 z-[35] border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/explore"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)] sm:h-8 sm:w-8"
              aria-label="Quay lại Khám phá"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold leading-tight">Dòng thời gian ký ức</h1>
              <p className="hidden text-xs text-[var(--ink-muted)] sm:block">
                Đọc lại toàn bộ hành trình theo trình tự thời gian
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/calendar"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:h-8 sm:text-xs"
            >
              <Calendar className="h-4 w-4 text-[var(--accent-amber)] sm:h-3.5 sm:w-3.5" />
              Lịch
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
        <section className="space-y-2.5 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 focus-within:border-[var(--accent-pine)] sm:h-9">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm địa điểm, chú thích, tỉnh thành…"
                className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none sm:text-xs"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Xóa từ khóa"
                  className="cursor-pointer rounded-full p-1 text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {library.length > 0 && (
              <TailwindDropdown
                value={tripFilter}
                options={[
                  { value: "all", label: "Tất cả hành trình" },
                  ...library.map(({ trip }) => ({ value: trip.id, label: trip.title })),
                ]}
                onChange={setTripFilter}
                ariaLabel="Lọc theo hành trình"
                className="sm:w-56"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TailwindDatePicker
              compact
              allowClear
              placeholder="Từ ngày"
              ariaLabel="Từ ngày"
              value={dateFrom}
              onChange={setDateFrom}
              className="min-w-[130px] flex-1"
            />
            <span className="text-xs text-[var(--ink-muted)]">–</span>
            <TailwindDatePicker
              compact
              allowClear
              align="right"
              placeholder="Đến ngày"
              ariaLabel="Đến ngày"
              value={dateTo}
              onChange={setDateTo}
              className="min-w-[130px] flex-1"
            />
            <TailwindDropdown
              value={sortOrder}
              options={[
                { value: "desc", label: "Mới nhất" },
                { value: "asc", label: "Cũ nhất" },
              ]}
              onChange={(value) => setSortOrder(value === "asc" ? "asc" : "desc")}
              ariaLabel="Sắp xếp theo thời gian"
              compact
              align="right"
              className="w-32 shrink-0"
            />
          </div>

          {loaded && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-soft)] pt-2 text-xs text-[var(--ink-muted)]">
              <span className="font-medium tabular-nums">
                {hasActiveFilters
                  ? `${entries.length} / ${totalCount} ký ức`
                  : `${entries.length} ký ức · ${groupedByDay.length} ngày`}
              </span>
              {hasActiveFilters && entries.length > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-[var(--accent-pine)] hover:bg-[var(--accent-pine-bg)]"
                >
                  <X className="h-3 w-3" />
                  Xóa bộ lọc
                </button>
              )}
            </div>
          )}
        </section>

        {!loaded ? (
          <p className="py-12 text-center text-sm text-[var(--ink-muted)]">
            Đang tải dòng thời gian…
          </p>
        ) : groupedByDay.length === 0 ? (
          <div className="animate-card-in flex flex-col items-center rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-8 text-center">
            <img
              src="/assets/illustrations/empty-search.jpg"
              alt="Không có ký ức phù hợp"
              className="w-28 rounded-2xl border border-[var(--line-soft)] object-cover"
            />
            <p className="mt-3 text-sm font-semibold text-[var(--ink-secondary)]">
              Chưa có ký ức nào phù hợp bộ lọc hiện tại.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--accent-pine)] bg-[var(--accent-pine-bg)] px-4 text-xs font-semibold text-[var(--accent-pine)] hover:bg-[var(--paper-muted)]"
              >
                <X className="h-3.5 w-3.5" />
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByDay.map((day, dayIndex) => (
              <section
                key={day.dayLabel}
                style={{ "--stagger": Math.min(dayIndex, 10) } as CSSProperties}
                className="animate-card-in space-y-3"
              >
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-1 text-xs font-bold tabular-nums">
                  <Calendar className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                  Ngày {day.dayLabel}
                </div>

                <div className="space-y-3 border-l-2 border-[var(--line-soft)] pl-4">
                  {day.items.map(({ tripId, tripTitle, photo }, itemIndex) => {
                    const imgSrc = photo.storyUrl ?? photo.thumbnailUrl;
                    return (
                      <Link
                        key={`${tripId}-${photo.id}`}
                        href={`/trips/${tripId}?focus=${encodeURIComponent(photo.id)}`}
                        style={{ "--stagger": Math.min(dayIndex * 2 + itemIndex, 12) } as CSSProperties}
                        className="animate-card-in surface-interactive flex flex-col gap-3 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-3.5 hover:border-[var(--accent-pine)] sm:flex-row sm:items-center"
                      >
                        {imgSrc && (
                          <img
                            src={imgSrc}
                            alt={photo.placeName || photo.fileName}
                            loading="lazy"
                            decoding="async"
                            className="h-44 w-full shrink-0 rounded-xl object-cover sm:h-24 sm:w-28"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-[var(--accent-pine-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-pine)]">
                              {getCategoryLabel(photo.category)}
                            </span>
                            <span className="truncate text-xs font-medium text-[var(--ink-muted)]">
                              {tripTitle} · {photo.groupName ?? "Chuyến đi chính"}
                            </span>
                          </div>
                          <h2 className="truncate text-base font-bold text-[var(--ink-primary)]">
                            {photo.placeName || photo.caption?.trim() || photo.fileName}
                          </h2>
                          {photo.caption?.trim() && photo.placeName && (
                            <p className="line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                              {photo.caption}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-[var(--ink-muted)] tabular-nums">
                            <span>{formatDateTimeDDMMYY(photo.capturedAtMs)}</span>
                            {photo.provinceNew && (
                              <span className="inline-flex items-center gap-1 text-[var(--accent-pine)]">
                                <MapPin className="h-3.5 w-3.5" />
                                {photo.provinceNew}
                              </span>
                            )}
                            {photo.weatherLabel && (
                              <span className="inline-flex items-center gap-1 text-[var(--accent-amber)]">
                                <CloudSun className="h-3.5 w-3.5" />
                                {photo.weatherLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

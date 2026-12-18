"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, Columns2, MapPin, Search, X } from "lucide-react";
import { formatDateDDMMYY, getTripLibraryData, type MemoryPhoto, type TripRecord } from "@/lib/db";
import { aggregateMyPlaces } from "@/lib/myPlaces";
import { ThemeToggle } from "./ThemeToggle";

export function MyPlacesView() {
  const [library, setLibrary] = useState<Array<{ trip: TripRecord; photos: MemoryPhoto[] }>>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [onlyRevisited, setOnlyRevisited] = useState(false);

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

  const places = useMemo(() => aggregateMyPlaces(library), [library]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return places.filter((place) => {
      if (onlyRevisited && place.visitCount < 2) return false;
      if (!q) return true;
      const haystack = [place.name, place.provinceNew ?? ""].join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [places, query, onlyRevisited]);

  return (
    <div className="min-h-dvh bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <header className="ios-safe-top sticky top-0 z-20 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/explore"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)] sm:h-8 sm:w-8"
              aria-label="Quay lại Khám phá"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold leading-tight">Những nơi từng đến</h1>
              <p className="hidden text-xs text-[var(--ink-muted)] sm:block">
                Tổng hợp địa điểm, số lần quay lại và ký ức liên kết (giữ nguyên tuyến độc lập)
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 sm:flex-row sm:items-center">
          <div className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 focus-within:border-[var(--accent-pine)] sm:h-9">
            <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên địa điểm hoặc tỉnh thành…"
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

          <button
            type="button"
            onClick={() => setOnlyRevisited((v) => !v)}
            className={`cursor-pointer rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors sm:py-1.5 sm:text-xs ${
              onlyRevisited
                ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
            }`}
          >
            Đã quay lại ≥ 2 lần
          </button>
        </div>

        {!loaded ? (
          <p className="py-12 text-center text-sm text-[var(--ink-muted)]">
            Đang tổng hợp các địa điểm…
          </p>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-8 text-center">
            <img
              src="/assets/illustrations/empty-search.jpg"
              alt="Chưa có địa điểm phù hợp"
              className="w-28 rounded-2xl border border-[var(--line-soft)] object-cover"
            />
            <p className="mt-3 text-sm font-medium text-[var(--ink-secondary)]">
              Chưa có địa điểm nào phù hợp bộ lọc này.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filtered.map((place) => {
              const firstPhoto = place.visits.find((v) => v.photo.thumbnailUrl || v.photo.storyUrl);
              const lastPhoto = [...place.visits]
                .reverse()
                .find((v) => v.photo.thumbnailUrl || v.photo.storyUrl);
              const firstSrc = firstPhoto?.photo.thumbnailUrl ?? firstPhoto?.photo.storyUrl;
              const lastSrc = lastPhoto?.photo.thumbnailUrl ?? lastPhoto?.photo.storyUrl;

              return (
                <article
                  key={place.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-bold text-[var(--ink-primary)]">
                          {place.name}
                        </h2>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--accent-pine)]">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          {place.provinceNew ?? "Ngoài Việt Nam / Chưa rõ tỉnh"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[var(--accent-amber-bg)] px-2.5 py-1 text-xs font-bold text-[var(--accent-amber)] tabular-nums">
                        {place.visitCount} lần ghé
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-[var(--ink-muted)] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                        Đầu tiên: {formatDateDDMMYY(place.firstVisitedMs)}
                      </span>
                      {place.visitCount > 1 && (
                        <span>Gần nhất: {formatDateDDMMYY(place.lastVisitedMs)}</span>
                      )}
                    </div>

                    {place.hasThenAndNow && firstSrc && lastSrc && (
                      <div className="mt-3 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-2">
                        <p className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
                          <Columns2 className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                          Xưa &amp; Nay tại địa điểm này
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <img
                            src={firstSrc}
                            alt="Lần đầu"
                            className="h-24 w-full rounded-lg object-cover"
                          />
                          <img
                            src={lastSrc}
                            alt="Gần nhất"
                            className="h-24 w-full rounded-lg object-cover"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--line-soft)] pt-3">
                    {place.visits.slice(0, 4).map((v) => (
                      <Link
                        key={`${v.tripId}-${v.photo.id}`}
                        href={`/trips/${v.tripId}?focus=${encodeURIComponent(v.photo.id)}`}
                        className="rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent-pine)]"
                      >
                        {v.tripTitle} ({formatDateDDMMYY(v.capturedAtMs)})
                      </Link>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

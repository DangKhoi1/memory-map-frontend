"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Calendar, MapPin, Printer } from "lucide-react";
import {
  DEFAULT_TRIP_SETTINGS,
  formatDateDDMMYY,
  getPhotosByTripId,
  getTripById,
  tripRecordToSettings,
  type MemoryPhoto,
  type TripSettings,
} from "@/lib/db";
import { generateEditorialStoryDraft, type StoryDraftStyle } from "@/lib/storyPrompts";
import { calculateTotalDistanceKm } from "@/lib/tripAutomation";
import { TripSubNav } from "@/components/trips/TripSubNav";

export function MemoryBookView({ tripId }: { tripId: string }) {
  const [photos, setPhotos] = useState<MemoryPhoto[]>([]);
  const [settings, setSettings] = useState<TripSettings>({
    ...DEFAULT_TRIP_SETTINGS,
    id: tripId,
  });
  const [loaded, setLoaded] = useState(false);
  const [paperSize, setPaperSize] = useState<"A4" | "A3">("A4");
  const [columns, setColumns] = useState<1 | 2>(2);
  const [draftStyle, setDraftStyle] = useState<StoryDraftStyle>("journal");
  const [customIntro, setCustomIntro] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const [trip, list] = await Promise.all([
        getTripById(tripId),
        getPhotosByTripId(tripId),
      ]);
      if (cancelled) return;
      if (trip) setSettings(tripRecordToSettings(trip));
      setPhotos(list.filter((p) => !p.isDuplicate));
      setLoaded(true);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  const generatedIntro = useMemo(
    () =>
      generateEditorialStoryDraft({
        tripTitle: settings.tripTitle,
        items: photos,
        style: draftStyle,
      }),
    [settings.tripTitle, photos, draftStyle]
  );

  const introText = customIntro ?? generatedIntro;

  const dayChapters = useMemo(() => {
    const map = new Map<string, MemoryPhoto[]>();
    const sorted = [...photos].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
    for (const p of sorted) {
      const day = formatDateDDMMYY(p.capturedAtMs) || p.dayKey;
      const arr = map.get(day) ?? [];
      arr.push(p);
      map.set(day, arr);
    }
    return Array.from(map.entries()).map(([dayDisplay, items]) => ({ dayDisplay, items }));
  }, [photos]);

  const totalKm = useMemo(() => calculateTotalDistanceKm(photos), [photos]);
  const provinceCount = useMemo(
    () =>
      new Set(
        photos
          .map((p) => p.provinceNew)
          .filter((n): n is string => Boolean(n && n !== "Ngoài Việt Nam"))
      ).size,
    [photos]
  );

  if (!loaded) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
        Đang dàn trang Sách ký ức…
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--paper-bg)] text-[var(--ink-primary)] print:bg-white print:text-[#2b2a33]">
      <div className="print:hidden">
        <TripSubNav tripId={tripId} />
      </div>
      <header className="ios-safe-top sticky top-0 z-[35] border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <Link
              href={`/trips/${tripId}/summary`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)] sm:h-8 sm:w-8"
              aria-label="Quay lại Tổng kết"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold leading-tight">Sách ký ức (PDF)</h1>
              <p className="text-xs text-[var(--ink-muted)]">
                Xem trước và in / lưu PDF khổ {paperSize}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] p-0.5 text-xs font-semibold">
              {(["A4", "A3"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 ${
                    paperSize === sz
                      ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                      : "text-[var(--ink-secondary)]"
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] p-0.5 text-xs font-semibold">
              {([1, 2] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setColumns(col)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 ${
                    columns === col
                      ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                      : "text-[var(--ink-secondary)]"
                  }`}
                >
                  {col} cột
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] sm:py-1.5 sm:text-xs"
            >
              <Printer className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              Xuất / In PDF
            </button>
          </div>
        </div>
      </header>

      <main
        className={`mx-auto px-4 py-8 print:max-w-none print:p-0 ${
          paperSize === "A3" ? "max-w-5xl" : "max-w-3xl"
        }`}
      >
        <section className="rounded-3xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-6 shadow-sm print:rounded-none print:border-0 print:shadow-none sm:p-10">
          <div className="border-b border-[var(--line-soft)] pb-6">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-pine)]">
              <BookOpen className="h-3.5 w-3.5" />
              Memory Book · {paperSize}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {settings.tripTitle}
            </h2>
            <p className="mt-2 text-xs text-[var(--ink-muted)] tabular-nums">
              {dayChapters.length} ngày · {photos.length} kỷ niệm · {provinceCount} tỉnh thành ·{" "}
              {totalKm} km (ước tính)
            </p>

            <div className="mt-4 space-y-2 print:hidden">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-[var(--ink-secondary)]">Lời mở đầu:</span>
                {(
                  [
                    { id: "journal", label: "Nhật ký" },
                    { id: "travelogue", label: "Du ký" },
                    { id: "nostalgic", label: "Hồi ức" },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setDraftStyle(st.id);
                      setCustomIntro(null);
                    }}
                    className={`cursor-pointer rounded-full px-2.5 py-1 font-semibold ${
                      draftStyle === st.id && customIntro === null
                        ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                        : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={introText}
                onChange={(e) => setCustomIntro(e.target.value)}
                aria-label="Chỉnh sửa lời mở đầu sách"
                className="w-full resize-none rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-2.5 text-xs leading-relaxed focus:border-[var(--accent-pine)] focus:outline-none"
              />
            </div>

            {introText && (
              <p className="mt-4 hidden text-sm leading-relaxed text-[var(--ink-secondary)] print:block">
                {introText}
              </p>
            )}
          </div>

          <div className="mt-6 space-y-8">
            {dayChapters.map((chapter) => (
              <section key={chapter.dayDisplay} className="space-y-4">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-amber-bg)] px-3 py-1 text-xs font-bold text-[var(--accent-amber)] tabular-nums">
                  <Calendar className="h-3.5 w-3.5" />
                  Ngày {chapter.dayDisplay}
                </div>

                <div
                  className={`grid gap-4 ${
                    columns === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {chapter.items.map((item) => {
                    const img = item.storyUrl ?? item.thumbnailUrl;
                    return (
                      <article
                        key={item.id}
                        className="break-inside-avoid overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-3"
                      >
                        {img && (
                          <div className="mb-2.5 overflow-hidden rounded-xl bg-[var(--paper-card)]">
                            <img
                              src={img}
                              alt={item.placeName || item.fileName}
                              className="max-h-64 w-full object-contain"
                            />
                          </div>
                        )}
                        <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                          {item.placeName || item.fileName}
                        </h3>
                        <p className="mt-0.5 text-[11px] font-medium text-[var(--accent-pine)]">
                          {item.groupName ?? "Chuyến đi chính"}
                          {item.provinceNew ? ` · ${item.provinceNew}` : ""}
                        </p>
                        {item.caption?.trim() && (
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                            {item.caption}
                          </p>
                        )}
                        {item.weatherLabel && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
                            <MapPin className="h-3 w-3" />
                            {item.weatherLabel}
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

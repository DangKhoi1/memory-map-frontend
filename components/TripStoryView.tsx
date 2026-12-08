"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Layers, Play, Video } from "lucide-react";
import {
  formatDateDDMMYY,
  getAllTrips,
  getPhotosByTripId,
  getTripById,
  type MemoryPhoto,
  type TripRecord,
} from "@/lib/db";
import { getLightIndexFromHour, SeaAtmosphereCanvas } from "./SeaAtmosphereCanvas";
import { StoryPlayer } from "./StoryPlayer";
import { TailwindDropdown } from "./TailwindDropdown";

export function TripStoryView({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("Hành trình ký ức");
  const [allTrips, setAllTrips] = useState<TripRecord[]>([]);
  const [slides, setSlides] = useState<MemoryPhoto[]>([]);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [cleanRecordMode, setCleanRecordMode] = useState(false);
  const [viewMode, setViewMode] = useState<"player" | "chapters">("player");

  const chapters = useMemo(() => {
    const map = new Map<string, { title: string; items: MemoryPhoto[] }>();
    for (const p of slides) {
      const key = p.chapter || formatDateDDMMYY(p.capturedAtMs) || p.dayKey;
      const entry = map.get(key) ?? { title: key, items: [] };
      entry.items.push(p);
      map.set(key, entry);
    }
    return Array.from(map.values());
  }, [slides]);

  useEffect(() => {
    let cancelled = false;
    async function loadStory() {
      const [trip, photos, trips] = await Promise.all([
        getTripById(tripId),
        getPhotosByTripId(tripId),
        getAllTrips(),
      ]);
      if (cancelled) return;
      if (trip) setTitle(trip.title);
      setAllTrips(trips);
      setSlides(photos.filter((p) => !p.isDuplicate && (p.storyUrl || p.thumbnailUrl)));
      setLoaded(true);
    }
    void loadStory();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  if (!loaded) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
        Đang chuẩn bị trình chiếu…
      </div>
    );
  }

  if (slides.length === 0) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--paper-bg)] px-4 text-center text-[var(--ink-primary)]">
        <p className="text-sm font-medium">Chưa có ảnh nào để kể chuyện trong hành trình này.</p>
        {allTrips.length > 1 && (
          <div className="flex flex-col items-center gap-1.5">
            <label htmlFor="empty-story-trip-select" className="text-xs text-[var(--ink-muted)]">
              Hoặc chọn hành trình khác để xem:
            </label>
            <TailwindDropdown
              id="empty-story-trip-select"
              ariaLabel="Chọn hành trình để xem"
              value={tripId}
              options={allTrips.map((t) => ({ value: t.id, label: t.title }))}
              onChange={(nextId) => router.push(`/trips/${nextId}/story`)}
              className="w-56"
            />
          </div>
        )}
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại bản đồ
        </Link>
      </div>
    );
  }

  if (cleanRecordMode) {
    const current = slides[index] ?? slides[0];
    return (
      <div
        onClick={() => setCleanRecordMode(false)}
        className="flex min-h-dvh cursor-pointer items-center justify-center bg-black p-0 sm:p-4"
        title="Chạm vào màn hình để thoát chế độ quay sạch"
      >
        <div className="relative flex h-dvh w-full max-w-[420px] flex-col overflow-hidden bg-[#0b0f17] text-white sm:h-[746px] sm:rounded-3xl">
          <div className="flex gap-1 px-4 pt-4">
            {slides.map((s, idx) => (
              <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
                <div
                  className={`h-full ${idx <= index ? "w-full bg-amber-400" : "w-0"}`}
                />
              </div>
            ))}
          </div>
          <div className="px-4 py-3">
            <p className="truncate text-sm font-bold">{title}</p>
            <p className="truncate text-xs text-slate-400">
              {current.groupName ?? current.dayKey}
            </p>
          </div>
          <div className="mx-4 flex-1 overflow-hidden rounded-2xl">
            <img
              src={current.storyUrl ?? current.thumbnailUrl!}
              alt={current.placeName || current.fileName}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="p-4">
            <p className="text-base font-semibold">
              {current.caption?.trim() || current.placeName || current.fileName}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {current.provinceNew ?? ""} · {index + 1}/{slides.length}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeSlide = slides[index] ?? slides[0];
  const activeLightIndex = activeSlide
    ? getLightIndexFromHour(new Date(activeSlide.capturedAtMs).getHours())
    : undefined;

  return (
    <div
      className={`relative flex flex-col bg-[var(--cinema-surface)] ${
        viewMode === "player" ? "h-dvh overflow-hidden" : "min-h-dvh overflow-x-hidden"
      }`}
    >
      <SeaAtmosphereCanvas lightTarget={activeLightIndex} swell={0.45} className="opacity-55" />

      <header className="relative z-30 flex flex-nowrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#07101f]/82 px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-sm sm:gap-2 sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          <Link
            href={`/trips/${tripId}`}
            className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2 text-xs font-semibold text-[var(--on-accent)] hover:bg-white/15 sm:px-3"
            aria-label="Quay lại bản đồ"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Quay lại bản đồ</span>
          </Link>

          {allTrips.length > 0 && (
            <TailwindDropdown
              id="story-trip-select"
              surface="cinema"
              compact
              ariaLabel="Chọn hành trình để kể chuyện"
              value={tripId}
              options={allTrips.map((t) => ({ value: t.id, label: t.title }))}
              onChange={(nextId) => {
                setIndex(0);
                router.push(`/trips/${nextId}/story`);
              }}
              className="max-w-[126px] flex-1 sm:max-w-[220px]"
            />
          )}

          <Link
            href="/story"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 text-[11px] font-semibold whitespace-nowrap text-[var(--on-accent)] hover:bg-white/15 sm:px-2.5 sm:text-xs"
            title="Lướt chọn hành trình bằng Swiper Slicer"
          >
            <span className="hidden sm:inline">Lướt chọn hành trình</span>
            <span className="sm:hidden">Tất cả</span>
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === "player" ? "chapters" : "player"))}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 text-[11px] font-semibold whitespace-nowrap text-[var(--on-accent)] hover:bg-white/15 sm:rounded-xl sm:px-3 sm:text-xs"
          >
            {viewMode === "player" ? (
              <>
                <Layers className="h-3.5 w-3.5" />
                <span className="sm:hidden">Chương</span>
                <span className="hidden sm:inline">Xem theo chương</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span className="sm:hidden">9:16</span>
                <span className="hidden sm:inline">Trình chiếu 9:16</span>
              </>
            )}
          </button>

          {viewMode === "player" && (
            <button
              type="button"
              onClick={() => setCleanRecordMode(true)}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent-amber)] px-2 text-[11px] font-semibold whitespace-nowrap text-[var(--on-accent)] shadow-lg hover:opacity-95 sm:rounded-xl sm:px-3 sm:text-xs"
              title="Ẩn toàn bộ nút bấm để quay màn hình dọc 9:16"
            >
              <Video className="h-3.5 w-3.5" />
              <span className="sm:hidden">Quay</span>
              <span className="hidden sm:inline">Quay màn hình sạch</span>
            </button>
          )}
        </div>
      </header>

      {viewMode === "player" ? (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          <StoryPlayer
            variant="page"
            tripTitle={title}
            slides={slides}
            currentIndex={index}
            onChangeIndex={setIndex}
            onClose={() => router.push(`/trips/${tripId}`)}
          />
        </div>
      ) : (
        <main className="relative z-10 mx-auto w-full max-w-xl flex-1 px-4 py-8 pb-24">
          <div className="mb-6 text-center text-white">
            <h1 className="text-xl font-bold">{title}</h1>
            <p className="mt-1 text-xs text-white/75">
              Cuộn xuống để xem từng chương xếp chồng ({chapters.length} chương)
            </p>
          </div>

          <div className="flex flex-col gap-6">
            {chapters.map((chap, chapIdx) => {
              const cover = chap.items[0];
              const coverUrl = cover.storyUrl ?? cover.thumbnailUrl;
              return (
                <article
                  key={chap.title}
                  style={{ top: `${72 + Math.min(chapIdx, 5) * 14}px` }}
                  className="sticky overflow-hidden rounded-3xl border border-white/20 bg-[#0b1324]/90 text-white shadow-2xl backdrop-blur-xl"
                >
                  {coverUrl && (
                    <div className="relative h-64 w-full bg-black/40">
                      <img
                        src={coverUrl}
                        alt={chap.title}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute top-3 left-3 rounded-full bg-black/55 px-3 py-1 text-[11px] font-semibold tabular-nums backdrop-blur-md">
                        Chương {chapIdx + 1} · {chap.items.length} ảnh
                      </span>
                    </div>
                  )}
                  <div className="p-4">
                    <h2 className="text-base font-bold">{chap.title}</h2>
                    <p className="mt-1 text-xs text-white/80">
                      {cover.placeName || cover.caption || "Chạm để mở trình chiếu từ chương này"}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const firstIdx = slides.findIndex((s) => s.id === cover.id);
                        if (firstIdx >= 0) setIndex(firstIdx);
                        setViewMode("player");
                      }}
                      className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-amber)] px-3.5 py-2 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Phát từ chương này
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </main>
      )}
    </div>
  );
}

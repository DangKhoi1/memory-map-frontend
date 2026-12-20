"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FolderOpen, Play } from "lucide-react";
import { FreeMode, Keyboard, Navigation } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/free-mode";
import "swiper/css/navigation";
import {
  expandPhotosToStorySlides,
  formatDateDDMMYY,
  getAllTrips,
  getPhotosByTripId,
  getTripById,
  type MemoryPhoto,
  type TripRecord,
} from "@/lib/db";
import { getLightIndexFromHour, SeaAtmosphereCanvas } from "@/components/story/SeaAtmosphereCanvas";
import { StoryPlayer } from "@/components/story/StoryPlayer";
import { TailwindDropdown } from "@/components/ui/TailwindDropdown";

export function TripStoryView({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("Hành trình ký ức");
  const [allTrips, setAllTrips] = useState<TripRecord[]>([]);
  const [slides, setSlides] = useState<MemoryPhoto[]>([]);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [playerScope, setPlayerScope] = useState<
    { kind: "all" } | { kind: "group"; dayDisplay: string; groupName: string } | null
  >(null);
  const [activeDayIndex, setActiveDayIndex] = useState(0);

  const daySections = useMemo(() => {
    const dayMap = new Map<
      string,
      {
        dayDisplay: string;
        totalPhotos: number;
        groups: Map<string, MemoryPhoto[]>;
      }
    >();

    for (const p of slides) {
      const dayDisplay = formatDateDDMMYY(p.capturedAtMs) || p.dayKey;
      const groupName = (p.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";

      let dayEntry = dayMap.get(dayDisplay);
      if (!dayEntry) {
        dayEntry = {
          dayDisplay,
          totalPhotos: 0,
          groups: new Map<string, MemoryPhoto[]>(),
        };
        dayMap.set(dayDisplay, dayEntry);
      }

      const list = dayEntry.groups.get(groupName) ?? [];
      list.push(p);
      dayEntry.groups.set(groupName, list);
      dayEntry.totalPhotos += 1;
    }

    return Array.from(dayMap.values()).map((day) => ({
      dayDisplay: day.dayDisplay,
      totalPhotos: day.totalPhotos,
      groups: Array.from(day.groups.entries()).map(([groupName, items]) => ({
        groupName,
        items,
      })),
    }));
  }, [slides]);

  const activePlayerSlides = useMemo(() => {
    if (!playerScope) return [];
    if (playerScope.kind === "all") return slides;
    const day = daySections.find((d) => d.dayDisplay === playerScope.dayDisplay);
    const grp = day?.groups.find((g) => g.groupName === playerScope.groupName);
    return grp?.items ?? [];
  }, [playerScope, slides, daySections]);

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
      const chronological = [...photos].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
      setSlides(expandPhotosToStorySlides(chronological));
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
        <div className="w-32 overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[#f6efe3]">
          <img
            src="/assets/illustrations/empty-trip.jpg"
            alt="Chưa có ảnh kể chuyện"
            className="aspect-square w-full object-cover"
          />
        </div>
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
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] sm:py-2 sm:text-xs"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại bản đồ
        </Link>
      </div>
    );
  }

  const activeSlide = slides[index] ?? slides[0];
  const activeLightIndex = activeSlide
    ? getLightIndexFromHour(new Date(activeSlide.capturedAtMs).getHours())
    : undefined;
  const safeDayIndex =
    daySections.length > 0 ? Math.min(activeDayIndex, daySections.length - 1) : 0;
  const activeDaySection = daySections[safeDayIndex] ?? null;

  const activePlayerTitle =
    playerScope?.kind === "group" ? `${title} · ${playerScope.groupName}` : title;

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[var(--cinema-surface)]">
      <SeaAtmosphereCanvas lightTarget={activeLightIndex} swell={0.45} className="opacity-55" />

      <header className="relative z-30 flex flex-nowrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#07101f]/95 px-3 py-2.5 sm:gap-2 sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          <Link
            href={`/trips/${tripId}`}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 text-sm font-semibold text-[var(--on-accent)] hover:bg-white/15 sm:h-8 sm:px-3 sm:text-xs"
            aria-label="Quay lại bản đồ"
          >
            <ArrowLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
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
                setActiveDayIndex(0);
                setPlayerScope(null);
                router.push(`/trips/${nextId}/story`);
              }}
              className="max-w-[140px] flex-1 sm:max-w-[240px]"
            />
          )}

          <Link
            href="/story"
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs font-semibold whitespace-nowrap text-[var(--on-accent)] hover:bg-white/15 sm:h-8"
            title="Lướt chọn hành trình bằng Swiper Slicer"
          >
            <span className="hidden sm:inline">Lướt chọn hành trình</span>
            <span className="sm:hidden">Tất cả</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => {
            setIndex(0);
            setPlayerScope({ kind: "all" });
          }}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent-amber)] px-3 text-xs font-semibold whitespace-nowrap text-[var(--on-accent)] shadow-md hover:opacity-95 sm:h-8"
          title="Phát tổng hợp toàn bộ các ngày"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span className="sm:hidden">Tổng hợp</span>
          <span className="hidden sm:inline">Xem tổng hợp</span>
        </button>
      </header>

      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col justify-center px-4 py-4 sm:px-6">
        <div className="mb-4 flex flex-col gap-0.5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="truncate text-lg font-bold text-white sm:text-xl">{title}</h1>
            <p className="text-xs text-white/75 tabular-nums">
              {daySections.length} ngày · {slides.length} ảnh theo từng mục
            </p>
          </div>
          <span className="text-[11px] text-white/60">
            Kéo mốc ngày phía trên để đổi ngày · Kéo thẻ mục bên dưới
          </span>
        </div>

        {/* Mốc ngày kéo lướt ngang bằng Swiper */}
        <div className="relative mb-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[18px] right-0 left-0 h-px bg-white/15"
          />
          <Swiper
            key={`days-${tripId}`}
            modules={[FreeMode, Keyboard]}
            slidesPerView="auto"
            centeredSlides={true}
            slideToClickedSlide={true}
            spaceBetween={18}
            grabCursor={true}
            keyboard={{ enabled: true }}
            onSlideChange={(s) => setActiveDayIndex(s.activeIndex)}
            className="w-full py-1"
          >
            {daySections.map((day, dayIdx) => {
              const isSelected = safeDayIndex === dayIdx;
              return (
                <SwiperSlide key={day.dayDisplay} className="!w-auto">
                  <button
                    type="button"
                    onClick={() => setActiveDayIndex(dayIdx)}
                    className="group flex cursor-pointer flex-col items-center gap-1.5 px-2 py-1 select-none"
                  >
                    <span
                      className={`h-3.5 w-3.5 rounded-full border-2 transition-all ${
                        isSelected
                          ? "scale-125 border-white bg-[var(--accent-amber)] shadow-[0_0_12px_rgba(245,158,11,0.75)]"
                          : "border-white/40 bg-[#0b1324] group-hover:border-white/80"
                      }`}
                    />
                    <span
                      className={`rounded-full px-3.5 py-1.5 text-sm font-semibold tabular-nums transition-colors sm:px-3 sm:py-1 sm:text-xs ${
                        isSelected
                          ? "bg-[var(--accent-amber)] text-[var(--on-accent)] shadow-md"
                          : "bg-white/10 text-white/75 group-hover:bg-white/15 group-hover:text-white"
                      }`}
                    >
                      Ngày {day.dayDisplay}
                    </span>
                    <span className="text-[10px] text-white/55 tabular-nums">
                      {day.groups.length} mục · {day.totalPhotos} ảnh
                    </span>
                  </button>
                </SwiperSlide>
              );
            })}
          </Swiper>
        </div>

        {activeDaySection && (
          <section className="flex flex-col items-center gap-3">
            <div className="flex flex-col items-center gap-1 text-center">
              <div
                aria-hidden="true"
                className="-mt-3 h-4 w-px bg-gradient-to-b from-[var(--accent-amber)] to-white/20"
              />
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs text-white/85 tabular-nums backdrop-blur-sm">
                <span className="font-semibold text-white">
                  Ngày {activeDaySection.dayDisplay}
                </span>
                <span className="opacity-40">·</span>
                <span>
                  {activeDaySection.groups.length} mục · {activeDaySection.totalPhotos} ảnh
                </span>
              </div>
            </div>

            {/* Hàng kéo ngang các mục căn giữa ngay dưới mốc ngày đang chọn */}
            <Swiper
              key={`groups-${activeDaySection.dayDisplay}`}
              modules={[FreeMode, Navigation, Keyboard]}
              slidesPerView="auto"
              centerInsufficientSlides={true}
              spaceBetween={14}
              freeMode={true}
              grabCursor={true}
              navigation={true}
              keyboard={{ enabled: true }}
              className="w-full py-1"
            >
              {activeDaySection.groups.map((group) => {
                const cover = group.items[0];
                const coverUrl = cover.storyUrl ?? cover.thumbnailUrl;
                return (
                  <SwiperSlide
                    key={`${activeDaySection.dayDisplay}::${group.groupName}`}
                    className="!w-[200px] sm:!w-[230px]"
                  >
                    <article
                      onClick={() => {
                        setIndex(0);
                        setPlayerScope({
                          kind: "group",
                          dayDisplay: activeDaySection.dayDisplay,
                          groupName: group.groupName,
                        });
                      }}
                      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b1324] text-white shadow-xl transition-transform duration-200 hover:-translate-y-1 hover:border-white/35"
                    >
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#060b16]">
                        {coverUrl ? (
                          <>
                            <img
                              src={coverUrl}
                              alt=""
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-lg"
                            />
                            <img
                              src={coverUrl}
                              alt={group.groupName}
                              className="relative z-10 h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          </>
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-white/60">
                            Không có ảnh
                          </div>
                        )}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-24 bg-gradient-to-t from-[#0b1324] via-[#0b1324]/60 to-transparent" />
                        <span className="absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-semibold tabular-nums backdrop-blur-sm">
                          <FolderOpen className="h-3 w-3 text-[var(--accent-amber)]" />
                          {group.items.length} ảnh
                        </span>
                        <span className="absolute right-2.5 bottom-2.5 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-amber)] text-[var(--on-accent)] shadow-lg transition-transform group-hover:scale-110">
                          <Play className="h-3.5 w-3.5 fill-current" />
                        </span>
                      </div>

                      <div className="p-3">
                        <h2 className="truncate text-sm font-bold">{group.groupName}</h2>
                        <p className="mt-0.5 truncate text-[11px] text-white/75">
                          {cover.placeName || cover.caption || "Bấm để xem mục này"}
                        </p>
                      </div>
                    </article>
                  </SwiperSlide>
                );
              })}
            </Swiper>
          </section>
        )}
      </main>

      {playerScope && activePlayerSlides.length > 0 && (
        <StoryPlayer
          variant="modal"
          tripTitle={activePlayerTitle}
          slides={activePlayerSlides}
          currentIndex={Math.min(index, activePlayerSlides.length - 1)}
          onChangeIndex={setIndex}
          onClose={() => setPlayerScope(null)}
        />
      )}
    </div>
  );
}

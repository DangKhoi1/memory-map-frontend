"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  List,
  MapPin,
  Pause,
  Play,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import {
  formatDateDDMMYY,
  getTripLibraryData,
  updatePhotoFields,
  type MemoryPhoto,
  type PlaceCategory,
  type TripRecord,
} from "@/lib/db";
import { AppShell } from "@/components/layout/AppShell";
import { JourneyMap } from "@/components/map/JourneyMap";
import { TailwindDropdown } from "@/components/ui/TailwindDropdown";

export function GlobalMapView() {
  const [libraryData, setLibraryData] = useState<
    Array<{ trip: TripRecord; photos: MemoryPhoto[] }>
  >([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [yearFilter, setYearFilter] = useState("all");
  const [tripFilter, setTripFilter] = useState("all");
  const [dayFilter, setDayFilter] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [isReplaying, setIsReplaying] = useState(false);
  const [mobileListOpen, setMobileListOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await getTripLibraryData();
      setLibraryData(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Không thể tải dữ liệu bản đồ."
      );
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const data = await getTripLibraryData();
        if (cancelled) return;
        setLibraryData(data);
        setLoadError(null);
      } catch (err) {
        if (cancelled) return;
        setLoadError(
          err instanceof Error ? err.message : "Không thể tải dữ liệu bản đồ."
        );
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const allPhotos = useMemo(
    () =>
      libraryData.flatMap((entry) =>
        entry.photos.filter(
          (p) => !p.isDuplicate && p.latitude !== null && p.longitude !== null
        )
      ),
    [libraryData]
  );

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const p of allPhotos) {
      years.add(new Date(p.capturedAtMs).getFullYear());
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [allPhotos]);

  const availableDays = useMemo(() => {
    const days = new Set<string>();
    for (const p of allPhotos) {
      if (tripFilter !== "all" && p.tripId !== tripFilter) continue;
      if (yearFilter !== "all" && String(new Date(p.capturedAtMs).getFullYear()) !== yearFilter)
        continue;
      days.add(formatDateDDMMYY(p.capturedAtMs) || p.dayKey);
    }
    return Array.from(days);
  }, [allPhotos, tripFilter, yearFilter]);

  const availableGroups = useMemo(() => {
    const groups = new Set<string>();
    for (const p of allPhotos) {
      if (tripFilter !== "all" && p.tripId !== tripFilter) continue;
      if (yearFilter !== "all" && String(new Date(p.capturedAtMs).getFullYear()) !== yearFilter)
        continue;
      const day = formatDateDDMMYY(p.capturedAtMs) || p.dayKey;
      if (dayFilter !== "all" && day !== dayFilter) continue;
      groups.add((p.groupName?.trim() || "Chuyến đi chính"));
    }
    return Array.from(groups).sort((a, b) => a.localeCompare(b, "vi"));
  }, [allPhotos, tripFilter, yearFilter, dayFilter]);

  const filteredPhotos = useMemo(() => {
    const list = allPhotos.filter((p) => {
      if (yearFilter !== "all" && String(new Date(p.capturedAtMs).getFullYear()) !== yearFilter) {
        return false;
      }
      if (tripFilter !== "all" && p.tripId !== tripFilter) {
        return false;
      }
      const day = formatDateDDMMYY(p.capturedAtMs) || p.dayKey;
      if (dayFilter !== "all" && day !== dayFilter) {
        return false;
      }
      const group = p.groupName?.trim() || "Chuyến đi chính";
      if (groupFilter !== "all" && group !== groupFilter) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
  }, [allPhotos, yearFilter, tripFilter, dayFilter, groupFilter]);

  const activeIndex = useMemo(() => {
    if (!activePhotoId) return -1;
    return filteredPhotos.findIndex((p) => p.id === activePhotoId);
  }, [filteredPhotos, activePhotoId]);

  useEffect(() => {
    if (!isReplaying || filteredPhotos.length === 0) return;
    const timer = window.setInterval(() => {
      setActivePhotoId((prevId) => {
        const idx = filteredPhotos.findIndex((p) => p.id === prevId);
        const nextIdx = (idx + 1) % filteredPhotos.length;
        return filteredPhotos[nextIdx].id;
      });
    }, 2200);
    return () => window.clearInterval(timer);
  }, [isReplaying, filteredPhotos]);

  function stepReplay(delta: -1 | 1) {
    if (filteredPhotos.length === 0) return;
    setIsReplaying(false);
    const current = activeIndex >= 0 ? activeIndex : 0;
    const nextIdx = (current + delta + filteredPhotos.length) % filteredPhotos.length;
    setActivePhotoId(filteredPhotos[nextIdx].id);
  }

  function toggleReplay() {
    if (filteredPhotos.length === 0) return;
    if (!isReplaying && activeIndex < 0) {
      setActivePhotoId(filteredPhotos[0].id);
    }
    setIsReplaying((prev) => !prev);
  }

  const hasActiveFilter =
    yearFilter !== "all" ||
    tripFilter !== "all" ||
    dayFilter !== "all" ||
    groupFilter !== "all";

  function clearFilters() {
    setYearFilter("all");
    setTripFilter("all");
    setDayFilter("all");
    setGroupFilter("all");
  }

  return (
    <AppShell fullHeight>
      <div className="flex h-[calc(100dvh-72px-env(safe-area-inset-bottom,0px))] flex-col overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)] lg:h-dvh">
        <header className="ios-safe-top sticky top-0 z-[35] shrink-0 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-bold leading-tight sm:text-lg">Bản đồ ký ức</h1>
              <p className="text-xs text-[var(--ink-muted)]">
                Hiển thị {filteredPhotos.length} điểm · Chỉ nối tuyến trong cùng ngày &amp; cùng
                mục
              </p>
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent-pine)] active:scale-[0.98]"
              >
                <X className="h-3.5 w-3.5" />
                Xóa bộ lọc
              </button>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <TailwindDropdown
              compact
              value={yearFilter}
              ariaLabel="Lọc theo năm"
              onChange={(val) => {
                setYearFilter(val);
                setDayFilter("all");
                setGroupFilter("all");
              }}
              options={[
                { value: "all", label: "Tất cả năm" },
                ...availableYears.map((yr) => ({
                  value: String(yr),
                  label: `Năm ${yr}`,
                })),
              ]}
            />

            <TailwindDropdown
              compact
              align="right"
              value={tripFilter}
              ariaLabel="Lọc theo hành trình"
              className="sm:max-w-[190px]"
              onChange={(val) => {
                setTripFilter(val);
                setDayFilter("all");
                setGroupFilter("all");
              }}
              options={[
                { value: "all", label: "Tất cả hành trình" },
                ...libraryData.map(({ trip }) => ({
                  value: trip.id,
                  label: trip.title,
                })),
              ]}
            />

            <TailwindDropdown
              compact
              value={dayFilter}
              ariaLabel="Lọc theo ngày"
              onChange={(val) => {
                setDayFilter(val);
                setGroupFilter("all");
              }}
              options={[
                { value: "all", label: "Tất cả ngày" },
                ...availableDays.map((day) => ({
                  value: day,
                  label: day,
                })),
              ]}
            />

            <TailwindDropdown
              compact
              align="right"
              value={groupFilter}
              ariaLabel="Lọc theo mục"
              className="sm:max-w-[170px]"
              onChange={setGroupFilter}
              options={[
                { value: "all", label: "Tất cả mục" },
                ...availableGroups.map((g) => ({
                  value: g,
                  label: g,
                })),
              ]}
            />
          </div>
        </header>

        <main className="relative z-0 min-h-0 flex-1 isolate">
          {!loaded ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--ink-muted)]">
              Đang tải bản đồ ký ức…
            </div>
          ) : loadError ? (
            <div className="flex h-full items-center justify-center p-4">
              <div className="max-w-sm rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-6 text-center">
                <AlertCircle className="mx-auto h-8 w-8 text-[var(--danger)]" />
                <p className="mt-2 text-sm font-bold">Không tải được bản đồ</p>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadData()}
                  className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Thử lại
                </button>
              </div>
            </div>
          ) : filteredPhotos.length === 0 ? (
            <div className="flex h-full items-center justify-center p-4">
              <div className="max-w-md rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-6 text-center">
                <MapPin className="mx-auto h-8 w-8 text-[var(--accent-pine)]" />
                <h2 className="mt-3 text-sm font-bold">Chưa có điểm ký ức nào trên bản đồ</h2>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  {hasActiveFilter
                    ? "Không có địa điểm nào khớp bộ lọc hiện tại."
                    : "Hãy tạo hành trình hoặc lưu nhanh một ký ức có vị trí GPS để xem trên bản đồ."}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  {hasActiveFilter ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="cursor-pointer rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      Xóa bộ lọc
                    </button>
                  ) : (
                    <Link
                      href="/trips"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Mở Hành trình
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-0 w-full">
              {/* Desktop Living Memory Map sidebar */}
              <aside className="hidden w-72 shrink-0 flex-col border-r border-[var(--line-soft)] bg-[var(--paper-card)] lg:flex">
                <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-3.5 py-2.5">
                  <span className="text-xs font-bold text-[var(--ink-primary)]">
                    Dòng ký ức ({filteredPhotos.length})
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                    Theo thời gian
                  </span>
                </div>
                <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
                  {filteredPhotos.map((photo, idx) => {
                    const isActive = photo.id === activePhotoId;
                    const thumb = photo.thumbnailUrl ?? photo.storyUrl;
                    return (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => {
                          setIsReplaying(false);
                          setActivePhotoId(photo.id);
                        }}
                        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${
                          isActive
                            ? "border-[var(--accent-pine)] bg-[var(--accent-pine-bg)]/60"
                            : "border-transparent bg-[var(--paper-bg)] hover:border-[var(--line-soft)]"
                        }`}
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--paper-card)] text-[10px] font-bold text-[var(--ink-secondary)] tabular-nums">
                          {idx + 1}
                        </span>
                        {thumb && (
                          <img
                            src={thumb}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-10 w-10 shrink-0 rounded-lg object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                            {photo.placeName || photo.caption || photo.fileName}
                          </p>
                          <p className="truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
                            {formatDateDDMMYY(photo.capturedAtMs)} · {photo.groupName?.trim() || "Chuyến đi chính"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>

              {/* Map + Journey Replay bar */}
              <div className="relative flex min-h-0 flex-1 flex-col">
                <div className="relative min-h-0 flex-1">
                  <JourneyMap
                    photos={filteredPhotos}
                    activePhotoId={activePhotoId}
                    pinTargetLabel={null}
                    hideDuplicates={true}
                    homeLocation={null}
                    privacyBlurEnabled={false}
                    blurRadiusKm={1}
                    onSelectPhoto={(id) => {
                      setIsReplaying(false);
                      setActivePhotoId(id);
                    }}
                    onPickLocation={() => {}}
                    onUpdateCaption={(photoId, caption) => {
                      void updatePhotoFields(photoId, { caption }).then(loadData);
                    }}
                    onUpdateCategory={(photoId, category: PlaceCategory) => {
                      void updatePhotoFields(photoId, { category }).then(loadData);
                    }}
                    onUpdateGroupName={(photoId, groupName) => {
                      void updatePhotoFields(photoId, { groupName }).then(loadData);
                    }}
                    onAddPhotosToPlace={() => {}}
                    allowAddPhotos={false}
                    onUpdateWeather={(photoId, weatherLabel) => {
                      void updatePhotoFields(photoId, { weatherLabel }).then(loadData);
                    }}
                    onUpdateAudio={(photoId, audioUrl) => {
                      void updatePhotoFields(photoId, { audioUrl }).then(loadData);
                    }}
                  />

                  {/* Mobile collapsible bottom sheet */}
                  {mobileListOpen && (
                    <div className="absolute inset-x-2 bottom-2 z-30 flex max-h-[46dvh] flex-col overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] shadow-lg lg:hidden">
                      <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-3.5 py-2">
                        <span className="text-xs font-bold">
                          Danh sách ký ức ({filteredPhotos.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setMobileListOpen(false)}
                          aria-label="Đóng danh sách"
                          className="cursor-pointer rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
                        {filteredPhotos.map((photo, idx) => {
                          const isActive = photo.id === activePhotoId;
                          const thumb = photo.thumbnailUrl ?? photo.storyUrl;
                          return (
                            <button
                              key={photo.id}
                              type="button"
                              onClick={() => {
                                setIsReplaying(false);
                                setActivePhotoId(photo.id);
                                setMobileListOpen(false);
                              }}
                              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${
                                isActive
                                  ? "border-[var(--accent-pine)] bg-[var(--accent-pine-bg)]/60"
                                  : "border-transparent bg-[var(--paper-bg)]"
                              }`}
                            >
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--paper-card)] text-[10px] font-bold tabular-nums">
                                {idx + 1}
                              </span>
                              {thumb && (
                                <img
                                  src={thumb}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  className="h-9 w-9 shrink-0 rounded-lg object-cover"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold">
                                  {photo.placeName || photo.caption || photo.fileName}
                                </p>
                                <p className="truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
                                  {formatDateDDMMYY(photo.capturedAtMs)}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Journey Replay Bar (Mobile + Desktop) */}
                <div className="flex shrink-0 flex-col gap-2 border-t border-[var(--line-soft)] bg-[var(--paper-card)] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center justify-between gap-2 sm:order-2 sm:min-w-0 sm:flex-1 sm:px-2">
                    <p className="min-w-0 truncate text-xs font-semibold text-[var(--ink-primary)]">
                      {activeIndex >= 0
                        ? filteredPhotos[activeIndex].placeName ||
                          filteredPhotos[activeIndex].caption ||
                          filteredPhotos[activeIndex].fileName
                        : "Chọn điểm hoặc nhấn Phát lại"}
                    </p>
                    <p className="shrink-0 text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {activeIndex >= 0
                        ? `${activeIndex + 1}/${filteredPhotos.length} · ${formatDateDDMMYY(filteredPhotos[activeIndex].capturedAtMs)}`
                        : `${filteredPhotos.length} điểm`}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:order-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => stepReplay(-1)}
                        aria-label="Điểm trước"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:h-8 sm:w-8"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={toggleReplay}
                        aria-label={isReplaying ? "Tạm dừng phát lại" : "Phát lại hành trình"}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent-pine)] px-3.5 text-xs font-semibold text-[var(--on-accent)] hover:opacity-95 sm:h-8 sm:px-3"
                      >
                        {isReplaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>{isReplaying ? "Dừng" : "Phát lại"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => stepReplay(1)}
                        aria-label="Điểm tiếp theo"
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:h-8 sm:w-8"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setMobileListOpen((v) => !v)}
                      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 text-xs font-semibold text-[var(--ink-primary)] lg:hidden"
                    >
                      <List className="h-3.5 w-3.5" />
                      Danh sách
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </AppShell>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, MapPin, Plus, RotateCcw, X } from "lucide-react";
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
      groups.add((p.groupName || "Chung").trim());
    }
    return Array.from(groups).sort((a, b) => a.localeCompare(b, "vi"));
  }, [allPhotos, tripFilter, yearFilter, dayFilter]);

  const filteredPhotos = useMemo(() => {
    return allPhotos.filter((p) => {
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
      const group = (p.groupName || "Chung").trim();
      if (groupFilter !== "all" && group !== groupFilter) {
        return false;
      }
      return true;
    });
  }, [allPhotos, yearFilter, tripFilter, dayFilter, groupFilter]);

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
        <header className="ios-safe-top sticky top-0 z-20 shrink-0 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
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

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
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
              value={tripFilter}
              ariaLabel="Lọc theo hành trình"
              className="max-w-[190px]"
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
              value={groupFilter}
              ariaLabel="Lọc theo mục"
              className="max-w-[170px]"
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

        <main className="relative min-h-0 flex-1">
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
            <JourneyMap
              photos={filteredPhotos}
              activePhotoId={activePhotoId}
              pinTargetLabel={null}
              hideDuplicates={true}
              homeLocation={null}
              privacyBlurEnabled={false}
              blurRadiusKm={1}
              onSelectPhoto={setActivePhotoId}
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
              onUpdateWeather={(photoId, weatherLabel) => {
                void updatePhotoFields(photoId, { weatherLabel }).then(loadData);
              }}
              onUpdateAudio={(photoId, audioUrl) => {
                void updatePhotoFields(photoId, { audioUrl }).then(loadData);
              }}
            />
          )}
        </main>
      </div>
    </AppShell>
  );
}

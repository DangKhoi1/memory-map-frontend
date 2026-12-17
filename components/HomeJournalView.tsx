"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Film,
  History,
  MapPin,
  Plus,
  RotateCcw,
  Settings,
  Zap,
} from "lucide-react";
import {
  formatDateDDMMYY,
  getTripLibraryData,
  type MemoryPhoto,
  type TripRecord,
} from "@/lib/db";
import { AppShell } from "./AppShell";
import { QuickMemoryModal } from "./QuickMemoryModal";
import { ThemeToggle } from "./ThemeToggle";
import { TripWizardModal } from "./TripWizardModal";

interface RecentMemoryItem {
  tripId: string;
  tripTitle: string;
  photo: MemoryPhoto;
}

export function HomeJournalView() {
  const router = useRouter();
  const [libraryData, setLibraryData] = useState<
    Array<{ trip: TripRecord; photos: MemoryPhoto[] }>
  >([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quickMemoryOpen, setQuickMemoryOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await getTripLibraryData();
      setLibraryData(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Không thể tải dữ liệu từ trình duyệt."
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
          err instanceof Error ? err.message : "Không thể tải dữ liệu từ trình duyệt."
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

  const summary = useMemo(() => {
    const now = new Date();
    const todayMonth = now.getMonth();
    const todayDate = now.getDate();
    const todayYear = now.getFullYear();

    const allActivePhotos: RecentMemoryItem[] = [];
    const provinces = new Set<string>();
    const activeDaysThisMonth = new Set<number>();
    let onThisDay: {
      tripId: string;
      tripTitle: string;
      photo: MemoryPhoto;
      yearsAgo: number;
    } | null = null;

    for (const { trip, photos } of libraryData) {
      const active = photos.filter((p) => !p.isDuplicate);
      for (const p of active) {
        allActivePhotos.push({ tripId: trip.id, tripTitle: trip.title, photo: p });
        if (p.provinceNew && p.provinceNew !== "Ngoài Việt Nam") {
          provinces.add(p.provinceNew);
        }
        const d = new Date(p.capturedAtMs);
        if (d.getMonth() === todayMonth && d.getFullYear() === todayYear) {
          activeDaysThisMonth.add(d.getDate());
        }
        if (
          !onThisDay &&
          (p.storyUrl || p.thumbnailUrl) &&
          d.getMonth() === todayMonth &&
          d.getDate() === todayDate &&
          d.getFullYear() < todayYear
        ) {
          onThisDay = {
            tripId: trip.id,
            tripTitle: trip.title,
            photo: p,
            yearsAgo: todayYear - d.getFullYear(),
          };
        }
      }
    }

    const recentMemories = [...allActivePhotos]
      .sort((a, b) => b.photo.capturedAtMs - a.photo.capturedAtMs)
      .filter((item) => Boolean(item.photo.thumbnailUrl || item.photo.storyUrl))
      .slice(0, 4);

    const recentTrips = libraryData.slice(0, 3).map(({ trip, photos }) => {
      const active = photos.filter((p) => !p.isDuplicate);
      const cover = active.find((p) => p.thumbnailUrl || p.storyUrl);
      const sorted = [...active].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
      const dateRange =
        sorted.length > 0
          ? `${formatDateDDMMYY(sorted[0].capturedAtMs)}${
              sorted.length > 1 &&
              formatDateDDMMYY(sorted[0].capturedAtMs) !==
                formatDateDDMMYY(sorted[sorted.length - 1].capturedAtMs)
                ? ` – ${formatDateDDMMYY(sorted[sorted.length - 1].capturedAtMs)}`
                : ""
            }`
          : formatDateDDMMYY(trip.createdAtMs);
      return {
        trip,
        count: active.length,
        coverUrl: cover?.thumbnailUrl ?? cover?.storyUrl ?? null,
        dateRange,
      };
    });

    return {
      totalTrips: libraryData.length,
      totalPhotos: allActivePhotos.length,
      totalProvinces: provinces.size,
      onThisDay,
      recentMemories,
      recentTrips,
      activeDaysThisMonth,
      currentMonthLabel: `Tháng ${todayMonth + 1}/${todayYear}`,
    };
  }, [libraryData]);

  return (
    <AppShell>
      <div className="min-h-dvh bg-[var(--paper-bg)] text-[var(--ink-primary)]">
        <header className="sticky top-0 z-20 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Image
                src="/logo.png"
                alt="Logo Memory Map"
                width={34}
                height={34}
                className="h-8 w-8 shrink-0 rounded-xl border border-[var(--line-soft)] bg-white object-contain p-0.5 shadow-xs lg:hidden"
                priority
              />
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold leading-tight sm:text-lg">
                  Trang chủ
                </h1>
                <p className="hidden truncate text-xs text-[var(--ink-muted)] sm:block">
                  Nhật ký ký ức cá nhân — lưu giữ khoảnh khắc theo thời gian &amp; địa điểm
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
              <Link
                href="/settings"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] lg:hidden"
                title="Cài đặt & Dữ liệu"
                aria-label="Cài đặt & Dữ liệu"
              >
                <Settings className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setQuickMemoryOpen(true)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent-pine)] px-3.5 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 sm:text-sm"
              >
                <Zap className="h-4 w-4" />
                Lưu nhanh
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
          {!loaded ? (
            <div className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-6 py-12 text-center text-sm text-[var(--ink-muted)]">
              Đang mở nhật ký ký ức của bạn…
            </div>
          ) : loadError ? (
            <div className="mx-auto max-w-md rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-6 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--danger-bg)] text-[var(--danger)]">
                <AlertCircle className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-sm font-bold">Không tải được dữ liệu</h2>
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
          ) : (
            <>
              {/* Welcome & Quick Action */}
              <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-pine)]">
                  Không gian của bạn
                </p>
                <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
                  Chào bạn! Mỗi địa điểm đều giữ một câu chuyện.
                </h2>
                <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-secondary)]">
                  Thêm nhanh một khoảnh khắc mới hoặc mở lại hành trình để xem tuyến đường, câu
                  chuyện và bản đồ kỷ niệm của riêng bạn.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setQuickMemoryOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95"
                  >
                    <Zap className="h-4 w-4" />
                    Lưu ký ức nhanh
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
                  >
                    <Plus className="h-4 w-4" />
                    Tạo hành trình mới
                  </button>
                  <Link
                    href="/story"
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber-bg)]/60 px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-amber)]"
                  >
                    <Film className="h-4 w-4 text-[var(--accent-amber)]" />
                    Kể chuyện
                  </Link>
                </div>
              </section>

              {/* On This Day */}
              {summary.onThisDay && (
                <section>
                  <Link
                    href={`/trips/${summary.onThisDay.tripId}`}
                    className="flex items-center gap-4 rounded-2xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber-bg)]/55 p-4 transition-colors hover:border-[var(--accent-amber)]"
                  >
                    <img
                      src={
                        summary.onThisDay.photo.thumbnailUrl ??
                        summary.onThisDay.photo.storyUrl!
                      }
                      alt={
                        summary.onThisDay.photo.placeName || summary.onThisDay.photo.fileName
                      }
                      className="h-16 w-16 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-amber)]">
                        <History className="h-3.5 w-3.5" />
                        Ngày này {summary.onThisDay.yearsAgo} năm trước
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-[var(--ink-primary)]">
                        {summary.onThisDay.photo.placeName ||
                          summary.onThisDay.photo.caption ||
                          summary.onThisDay.tripTitle}
                      </p>
                      <p className="truncate text-xs text-[var(--ink-secondary)]">
                        Trong chuyến: {summary.onThisDay.tripTitle}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                  </Link>
                </section>
              )}

              {/* Recent Memories */}
              {summary.recentMemories.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold">Ký ức gần đây</h2>
                    <Link
                      href="/timeline"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-pine)] hover:underline"
                    >
                      Dòng thời gian
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {summary.recentMemories.map((item) => (
                      <Link
                        key={item.photo.id}
                        href={`/trips/${item.tripId}?focus=${encodeURIComponent(item.photo.id)}`}
                        className="group overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] transition-colors hover:border-[var(--accent-pine)]"
                      >
                        <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--paper-muted)]">
                          <img
                            src={item.photo.thumbnailUrl ?? item.photo.storyUrl!}
                            alt={item.photo.placeName || item.photo.fileName}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-2.5">
                          <p className="truncate text-xs font-bold text-[var(--ink-primary)]">
                            {item.photo.placeName || item.photo.caption || item.tripTitle}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)]">
                            {formatDateDDMMYY(item.photo.capturedAtMs)} · {item.tripTitle}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* Recent Trips */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Hành trình gần đây</h2>
                  <Link
                    href="/trips"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-pine)] hover:underline"
                  >
                    Xem tất cả ({summary.totalTrips})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {summary.recentTrips.map((item) => (
                    <Link
                      key={item.trip.id}
                      href={`/trips/${item.trip.id}`}
                      className="flex items-center gap-3 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-3 transition-colors hover:border-[var(--accent-pine)]"
                    >
                      <img
                        src={item.coverUrl ?? "/assets/illustrations/default-trip-cover.svg"}
                        alt={item.trip.title}
                        className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[var(--ink-primary)]">
                          {item.trip.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
                          {item.dateRange}
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-pine)]">
                          <MapPin className="h-3 w-3" />
                          {item.count} ký ức
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>

              {/* Calendar Preview + Compact Personal Summary */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Link
                  href="/calendar"
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 transition-colors hover:border-[var(--accent-pine)]"
                >
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-amber)]">
                      <Calendar className="h-3.5 w-3.5" />
                      Lịch ký ức · {summary.currentMonthLabel}
                    </p>
                    <p className="mt-1 text-sm font-bold text-[var(--ink-primary)]">
                      {summary.activeDaysThisMonth.size > 0
                        ? `${summary.activeDaysThisMonth.size} ngày có ký ức trong tháng này`
                        : "Xem ký ức theo từng ngày & năm"}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      Nhấn để mở lịch ký ức đầy đủ
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                </Link>

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 text-center">
                  <div>
                    <p className="text-lg font-bold tabular-nums">{summary.totalTrips}</p>
                    <p className="text-[11px] text-[var(--ink-muted)]">Hành trình</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold tabular-nums">{summary.totalPhotos}</p>
                    <p className="text-[11px] text-[var(--ink-muted)]">Ký ức</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-[var(--accent-pine)] tabular-nums">
                      {summary.totalProvinces}/34
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)]">Tỉnh thành</p>
                  </div>
                </div>
              </section>
            </>
          )}
        </main>
      </div>

      {quickMemoryOpen && (
        <QuickMemoryModal
          trips={libraryData.map((d) => d.trip)}
          onClose={() => setQuickMemoryOpen(false)}
          onSaved={(tripId, photoId) => {
            setQuickMemoryOpen(false);
            router.push(`/trips/${tripId}?focus=${encodeURIComponent(photoId)}`);
          }}
        />
      )}

      {wizardOpen && (
        <TripWizardModal
          onClose={() => setWizardOpen(false)}
          onCreated={(tripId) => {
            setWizardOpen(false);
            router.push(`/trips/${tripId}`);
          }}
        />
      )}
    </AppShell>
  );
}

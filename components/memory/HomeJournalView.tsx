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
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  formatDateDDMMYY,
  getTripLibraryData,
  type MemoryPhoto,
  type TripRecord,
} from "@/lib/db";
import {
  buildRediscoveryCandidates,
  pickRediscoveryMemory,
} from "@/lib/memoryViews";
import { AppShell } from "@/components/layout/AppShell";
import { QuickMemoryModal } from "@/components/memory/QuickMemoryModal";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { TripWizardModal } from "@/components/trips/TripWizardModal";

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
  const [rediscoveryOffset, setRediscoveryOffset] = useState(0);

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

    const rediscoveryCandidates = buildRediscoveryCandidates(libraryData);
    const rediscoverySeed =
      todayYear * 10000 + (todayMonth + 1) * 100 + todayDate;

    return {
      totalTrips: libraryData.length,
      totalPhotos: allActivePhotos.length,
      totalProvinces: provinces.size,
      onThisDay,
      rediscoveryCandidates,
      rediscoverySeed,
      recentMemories,
      recentTrips,
      activeDaysThisMonth,
      currentMonthLabel: `Tháng ${todayMonth + 1}/${todayYear}`,
    };
  }, [libraryData]);

  const activeRediscovery = !summary.onThisDay
    ? pickRediscoveryMemory(
        summary.rediscoveryCandidates,
        summary.rediscoverySeed + rediscoveryOffset
      )
    : null;

  return (
    <AppShell>
      <div className="min-h-full text-[var(--ink-primary)]">
        <header className="ios-safe-top sticky top-0 z-[35] border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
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
                className="hidden h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent-pine)] px-3.5 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 sm:inline-flex sm:text-sm"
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
              <section className="animate-card-in relative overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 shadow-xs sm:p-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[var(--accent-pine)] via-[var(--accent-mustard)] to-[var(--accent-terracotta)] opacity-85"
                />
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[var(--accent-pine)] uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                  Nhật ký ký ức cá nhân
                </p>
                <h2 className="font-editorial mt-1.5 text-xl font-bold leading-snug tracking-tight sm:text-2xl">
                  Chào bạn! Mỗi địa điểm đều giữ một câu chuyện.
                </h2>
                <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-secondary)]">
                  Thêm nhanh một khoảnh khắc mới hoặc mở lại hành trình để xem tuyến đường, câu
                  chuyện và bản đồ kỷ niệm của riêng bạn.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={() => setQuickMemoryOpen(true)}
                    className="cta-shimmer col-span-2 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] shadow-xs transition-opacity hover:opacity-95 active:scale-[0.98] sm:col-span-1 sm:w-auto"
                  >
                    <Zap className="h-4 w-4 shrink-0" />
                    Lưu ký ức nhanh
                  </button>
                  <button
                    type="button"
                    onClick={() => setWizardOpen(true)}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] sm:px-4"
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    <span>Hành trình mới</span>
                  </button>
                  <Link
                    href="/story"
                    className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber-bg)]/60 px-3 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-amber)] sm:px-4"
                  >
                    <Film className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
                    <span>Kể chuyện</span>
                  </Link>
                </div>
              </section>

              {/* On This Day / Memory Rediscovery */}
              {summary.onThisDay ? (
                <section className="pt-2">
                  <Link
                    href={`/trips/${summary.onThisDay.tripId}`}
                    className="washi-tape surface-interactive flex items-center gap-4 rounded-2xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber-bg)]/55 p-4 hover:border-[var(--accent-amber)]"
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
              ) : activeRediscovery ? (
                <section className="pt-2">
                  <div className="washi-tape surface-interactive flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber-bg)]/55 p-4 hover:border-[var(--accent-amber)] sm:flex-nowrap sm:gap-4">
                    <Link
                      href={`/trips/${activeRediscovery.tripId}?focus=${encodeURIComponent(activeRediscovery.photo.id)}`}
                      className="flex min-w-0 flex-1 items-center gap-4"
                    >
                      <img
                        src={
                          activeRediscovery.photo.thumbnailUrl ??
                          activeRediscovery.photo.storyUrl!
                        }
                        alt={
                          activeRediscovery.photo.placeName ||
                          activeRediscovery.photo.fileName
                        }
                        className="h-16 w-16 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--accent-amber)]">
                          <Sparkles className="h-3.5 w-3.5" />
                          Nhắc lại kỷ niệm
                        </p>
                        <p className="mt-0.5 truncate text-sm font-bold text-[var(--ink-primary)]">
                          {activeRediscovery.photo.placeName ||
                            activeRediscovery.photo.caption ||
                            activeRediscovery.tripTitle}
                        </p>
                        <p className="truncate text-xs text-[var(--ink-secondary)] tabular-nums">
                          {(() => {
                            const title =
                              activeRediscovery.photo.placeName ||
                              activeRediscovery.photo.caption ||
                              activeRediscovery.tripTitle;
                            const dateStr = Number.isFinite(activeRediscovery.photo.capturedAtMs)
                              ? formatDateDDMMYY(activeRediscovery.photo.capturedAtMs)
                              : "";
                            if (title === activeRediscovery.tripTitle) {
                              return dateStr || activeRediscovery.tripTitle;
                            }
                            return dateStr
                              ? `${dateStr} · ${activeRediscovery.tripTitle}`
                              : activeRediscovery.tripTitle;
                          })()}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
                    </Link>
                    {summary.rediscoveryCandidates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRediscoveryOffset((prev) => prev + 1)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-amber)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Gợi ý khác
                      </button>
                    )}
                  </div>
                </section>
              ) : null}

              {/* Recent Memories */}
              {summary.recentMemories.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-base font-bold">Ký ức gần đây</h2>
                    <Link
                      href="/timeline"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-pine)] hover:underline"
                    >
                      Dòng thời gian
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                  <div
                    className={
                      summary.recentMemories.length === 1
                        ? "grid grid-cols-1 max-w-xs sm:max-w-sm"
                        : "grid grid-cols-2 gap-4 sm:grid-cols-4"
                    }
                  >
                    {summary.recentMemories.map((item, idx) => {
                      const tilts = ["-1.4deg", "0.9deg", "-0.7deg", "1.2deg"];
                      return (
                        <Link
                          key={item.photo.id}
                          href={`/trips/${item.tripId}?focus=${encodeURIComponent(item.photo.id)}`}
                          style={
                            {
                              "--stagger": idx,
                              "--tilt": tilts[idx % tilts.length],
                            } as React.CSSProperties
                          }
                          className="polaroid-card animate-card-in group overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-2 pb-3 shadow-xs hover:border-[var(--accent-pine)]"
                        >
                          <div className="aspect-[4/3] w-full overflow-hidden rounded-lg bg-[var(--paper-muted)]">
                            <img
                              src={item.photo.thumbnailUrl ?? item.photo.storyUrl!}
                              alt={item.photo.placeName || item.photo.fileName}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="px-0.5 pt-2.5">
                            <p className="truncate text-xs font-bold text-[var(--ink-primary)]">
                              {item.photo.placeName || item.photo.caption || item.tripTitle}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
                              {formatDateDDMMYY(item.photo.capturedAtMs)} · {item.tripTitle}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Recent Trips */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-editorial text-base font-bold">Hành trình gần đây</h2>
                  <Link
                    href="/trips"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-pine)] hover:underline"
                  >
                    Xem tất cả ({summary.totalTrips})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {summary.recentTrips.map((item, idx) => (
                    <Link
                      key={item.trip.id}
                      href={`/trips/${item.trip.id}`}
                      style={{ "--stagger": idx } as React.CSSProperties}
                      className="animate-card-in surface-interactive flex items-center gap-3 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-3 hover:border-[var(--accent-pine)]"
                    >
                      <img
                        src={item.coverUrl ?? "/assets/illustrations/default-trip-cover.svg"}
                        alt={item.trip.title}
                        loading="lazy"
                        decoding="async"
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

              {/* Calendar Preview + Interactive Personal Summary */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Link
                  href="/calendar"
                  className="surface-interactive flex items-center justify-between gap-4 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 hover:border-[var(--accent-pine)]"
                >
                  <div className="min-w-0">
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
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--paper-bg)] text-[var(--ink-muted)]">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </Link>

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-3 text-center">
                  <Link
                    href="/trips"
                    className="stamp-badge surface-interactive flex flex-col justify-center rounded-xl px-2 py-2.5 hover:border-[var(--accent-pine)]"
                  >
                    <p className="text-lg font-bold leading-tight tabular-nums">{summary.totalTrips}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--ink-muted)]">Hành trình</p>
                  </Link>
                  <Link
                    href="/timeline"
                    className="stamp-badge surface-interactive flex flex-col justify-center rounded-xl px-2 py-2.5 hover:border-[var(--accent-pine)]"
                  >
                    <p className="text-lg font-bold leading-tight tabular-nums">{summary.totalPhotos}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--ink-muted)]">Ký ức</p>
                  </Link>
                  <Link
                    href="/provinces"
                    className="stamp-badge surface-interactive flex flex-col justify-center rounded-xl px-2 py-2.5 hover:border-[var(--accent-pine)]"
                  >
                    <p className="text-lg font-bold leading-tight text-[var(--accent-pine)] tabular-nums">
                      {summary.totalProvinces}/34
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium text-[var(--ink-muted)]">Tỉnh thành</p>
                  </Link>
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

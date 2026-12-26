"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  Copy,
  Film,
  MapPin,
  MoreVertical,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  createTrip,
  deleteTripAndPhotos,
  formatDateDDMMYY,
  getPhotosByTripId,
  getTripLibraryData,
  savePhotosBatch,
  type MemoryPhoto,
  type TripRecord,
} from "@/lib/db";
import { createSampleDalatTrip } from "@/lib/sampleTrip";
import { AppShell } from "@/components/layout/AppShell";
import { TailwindDropdown } from "@/components/ui/TailwindDropdown";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { TripWizardModal } from "@/components/trips/TripWizardModal";

interface TripCardData {
  trip: TripRecord;
  photoCount: number;
  locatedCount: number;
  provinceCount: number;
  dateRange: string;
  year: number;
  latestMs: number;
  coverUrl: string | null;
}

const IOS_TIP_EVENT = "memory-map-ios-tip-change";

function subscribeIosTip(callback: () => void): () => void {
  window.addEventListener(IOS_TIP_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(IOS_TIP_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getIosTipSnapshot(): boolean {
  const ua = window.navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in window.navigator &&
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);
  const dismissed = window.localStorage.getItem("memory-map-ios-tip-dismissed") === "1";
  return isIos && !isStandalone && !dismissed;
}

function buildTripCards(
  libraryData: Array<{ trip: TripRecord; photos: MemoryPhoto[] }>
): TripCardData[] {
  return libraryData.map(({ trip, photos }) => {
    const active = photos.filter((p) => !p.isDuplicate);
    const located = active.filter((p) => p.latitude !== null && p.longitude !== null);
    const provinces = new Set(
      active
        .map((p) => p.provinceNew)
        .filter((name): name is string => Boolean(name && name !== "Ngoài Việt Nam"))
    );

    const sortedByTime = [...active].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
    let dateRange = formatDateDDMMYY(trip.createdAtMs);
    let latestMs = trip.createdAtMs;
    if (sortedByTime.length > 0) {
      const first = formatDateDDMMYY(sortedByTime[0].capturedAtMs);
      const last = formatDateDDMMYY(sortedByTime[sortedByTime.length - 1].capturedAtMs);
      dateRange = first === last ? first : `${first} – ${last}`;
      latestMs = sortedByTime[sortedByTime.length - 1].capturedAtMs;
    }

    const cover =
      active.find((p) => p.thumbnailUrl || p.storyUrl)?.thumbnailUrl ??
      active.find((p) => p.storyUrl)?.storyUrl ??
      null;

    return {
      trip,
      photoCount: active.length,
      locatedCount: located.length,
      provinceCount: provinces.size,
      dateRange,
      year: new Date(latestMs).getFullYear(),
      latestMs,
      coverUrl: cover,
    };
  });
}

export function TripsLibrary() {
  const router = useRouter();
  const [cards, setCards] = useState<TripCardData[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "most-points">("newest");
  const [openMenuTripId, setOpenMenuTripId] = useState<string | null>(null);

  const showIosInstallTip = useSyncExternalStore(
    subscribeIosTip,
    getIosTipSnapshot,
    () => false
  );
  const [pendingDeleteTrip, setPendingDeleteTrip] = useState<{ id: string; title: string } | null>(
    null
  );
  const [deletingTrip, setDeletingTrip] = useState(false);

  const loadTrips = useCallback(async () => {
    setLoadError(null);
    try {
      const libraryData = await getTripLibraryData();
      setCards(buildTripCards(libraryData));
    } catch {
      setLoadError("Không thể tải danh sách hành trình từ trình duyệt.");
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const libraryData = await getTripLibraryData();
        if (cancelled) return;
        setCards(buildTripCards(libraryData));
        setLoadError(null);
      } catch {
        if (cancelled) return;
        setLoadError("Không thể tải danh sách hành trình từ trình duyệt.");
      } finally {
        if (!cancelled) setIsLoaded(true);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!openMenuTripId) return;
    function closeMenu() {
      setOpenMenuTripId(null);
    }
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, [openMenuTripId]);

  useEffect(() => {
    if (!pendingDeleteTrip) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !deletingTrip) {
        setPendingDeleteTrip(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingDeleteTrip, deletingTrip]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const c of cards) years.add(c.year);
    return Array.from(years).sort((a, b) => b - a);
  }, [cards]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = cards.filter((c) => {
      if (yearFilter !== "all" && String(c.year) !== yearFilter) return false;
      if (!q) return true;
      return (
        c.trip.title.toLowerCase().includes(q) ||
        c.dateRange.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === "oldest") return a.latestMs - b.latestMs;
      if (sortBy === "most-points") return b.photoCount - a.photoCount;
      return b.latestMs - a.latestMs;
    });
  }, [cards, searchQuery, yearFilter, sortBy]);

  async function handleCreateSampleTrip() {
    if (creating) return;
    setCreating(true);
    try {
      const trip = await createTrip("Đà Lạt 2 ngày 1 đêm");
      const samplePhotos = createSampleDalatTrip(trip.id);
      await savePhotosBatch(samplePhotos);
      router.push(`/trips/${trip.id}`);
    } finally {
      setCreating(false);
    }
  }

  async function handleDuplicateTrip(trip: TripRecord) {
    setOpenMenuTripId(null);
    if (creating) return;
    setCreating(true);
    try {
      const newTrip = await createTrip(`${trip.title} (Bản sao)`);
      const existingPhotos = await getPhotosByTripId(trip.id);
      if (existingPhotos.length > 0) {
        const cloned: MemoryPhoto[] = existingPhotos.map((p, idx) => ({
          ...p,
          id: `${newTrip.id}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          tripId: newTrip.id,
        }));
        await savePhotosBatch(cloned);
      }
      await loadTrips();
    } finally {
      setCreating(false);
    }
  }

  function requestDeleteTrip(tripId: string, title: string, e: React.MouseEvent) {
    e.stopPropagation();
    setOpenMenuTripId(null);
    setPendingDeleteTrip({ id: tripId, title });
  }

  async function confirmDeleteTrip() {
    if (!pendingDeleteTrip || deletingTrip) return;
    setDeletingTrip(true);
    try {
      await deleteTripAndPhotos(pendingDeleteTrip.id);
      setPendingDeleteTrip(null);
      await loadTrips();
    } finally {
      setDeletingTrip(false);
    }
  }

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
                  Hành trình của tôi
                </h1>
                <p className="hidden truncate text-xs text-[var(--ink-muted)] sm:block">
                  Quản lý các chuyến đi, bản đồ ký ức và câu chuyện trên máy của bạn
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
                disabled={creating}
                onClick={() => setWizardOpen(true)}
                className="cta-shimmer inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent-pine)] px-3.5 text-xs font-semibold text-[var(--on-accent)] shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50 sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                Hành trình mới
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
          {!isLoaded ? (
            <div className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-6 py-12 text-center">
              <p className="text-sm font-medium text-[var(--ink-secondary)]">
                Đang tải danh sách hành trình…
              </p>
            </div>
          ) : loadError ? (
            <div className="mx-auto max-w-md rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-6 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--danger-bg)] text-[var(--danger)]">
                <AlertCircle className="h-5 w-5" />
              </div>
              <h2 className="mt-3 text-sm font-bold text-[var(--ink-primary)]">
                Không tải được dữ liệu
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadTrips()}
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] sm:py-2 sm:text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Thử lại
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {showIosInstallTip && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-3 text-xs">
                  <p className="text-[var(--ink-secondary)]">
                    Trên iPhone, bấm nút <strong>Chia sẻ</strong> rồi chọn{" "}
                    <strong>Thêm vào MH chính</strong> để mở Memory Map như app và xem lại khi mất
                    mạng.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      window.localStorage.setItem("memory-map-ios-tip-dismissed", "1");
                      window.dispatchEvent(new Event(IOS_TIP_EVENT));
                    }}
                    className="shrink-0 cursor-pointer rounded-lg border border-[var(--line-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                  >
                    Đã hiểu
                  </button>
                </div>
              )}

              {cards.length > 0 && (
                <section className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm theo tên hành trình hoặc ngày…"
                      aria-label="Tìm kiếm hành trình"
                      className="w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] py-2 pr-9 pl-9 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-pine)] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        aria-label="Xóa từ khóa tìm kiếm"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                    <TailwindDropdown
                      value={yearFilter}
                      ariaLabel="Lọc theo năm"
                      onChange={setYearFilter}
                      options={[
                        { value: "all", label: "Tất cả năm" },
                        ...availableYears.map((yr) => ({
                          value: String(yr),
                          label: `Năm ${yr}`,
                        })),
                      ]}
                    />

                    <TailwindDropdown
                      value={sortBy}
                      align="right"
                      ariaLabel="Sắp xếp hành trình"
                      onChange={(val) =>
                        setSortBy(val as "newest" | "oldest" | "most-points")
                      }
                      options={[
                        { value: "newest", label: "Mới nhất" },
                        { value: "oldest", label: "Cũ nhất" },
                        { value: "most-points", label: "Nhiều ký ức nhất" },
                      ]}
                    />
                  </div>
                </section>
              )}

              {cards.length === 0 ? (
                <section className="flex flex-col items-center rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-6 text-center">
                  <div className="mb-4 w-36 overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-bg)]">
                    <Image
                      src="/assets/illustrations/empty-library.jpg"
                      alt="Chưa có hành trình nào"
                      width={288}
                      height={288}
                      className="aspect-square w-full object-cover"
                    />
                  </div>
                  <h2 className="text-base font-bold text-[var(--ink-primary)]">
                    Chưa có hành trình nào được lưu
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--ink-muted)] sm:text-sm">
                    Hãy tạo hành trình mới để nạp ảnh có GPS, tự ghim điểm trên bản đồ, hoặc mở
                    chuyến Đà Lạt mẫu để xem thử.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => setWizardOpen(true)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      Tạo hành trình mới
                    </button>
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => void handleCreateSampleTrip()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] disabled:opacity-50"
                    >
                      <Sparkles className="h-4 w-4 text-[var(--accent-amber)]" />
                      Thêm chuyến Đà Lạt mẫu
                    </button>
                  </div>
                </section>
              ) : filteredCards.length === 0 ? (
                <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-8 text-center">
                  <p className="text-sm font-bold text-[var(--ink-primary)]">
                    Không tìm thấy hành trình phù hợp
                  </p>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    Hãy thử đổi từ khóa hoặc xóa bộ lọc năm hiện tại.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setYearFilter("all");
                    }}
                    className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                  >
                    Xóa bộ lọc
                  </button>
                </section>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredCards.map((card, idx) => {
                    const isMenuOpen = openMenuTripId === card.trip.id;
                    return (
                      <article
                        key={card.trip.id}
                        onClick={() => router.push(`/trips/${card.trip.id}`)}
                        style={{ "--stagger": idx } as React.CSSProperties}
                        className="animate-card-in surface-interactive group relative flex min-h-[220px] cursor-pointer flex-col rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] hover:border-[var(--accent-pine)]"
                      >
                        <div className="relative h-36 w-full rounded-t-2xl bg-[var(--paper-muted)]">
                          <img
                            src={
                              card.coverUrl ?? "/assets/illustrations/default-trip-cover.svg"
                            }
                            alt={card.trip.title}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full rounded-t-2xl object-cover"
                          />
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h2 className="truncate text-sm font-bold text-[var(--ink-primary)]">
                                {card.trip.title}
                              </h2>
                              <p className="stamp-badge mt-1.5 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] tabular-nums">
                                <Calendar className="h-3 w-3 text-[var(--accent-amber)]" />
                                {card.dateRange}
                              </p>
                            </div>

                            <div
                              className="relative"
                              onClick={(e) => e.stopPropagation()}
                              onMouseDown={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuTripId((prev) =>
                                    prev === card.trip.id ? null : card.trip.id
                                  );
                                }}
                                aria-label={`Tùy chọn cho ${card.trip.title}`}
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[var(--ink-muted)] hover:border-[var(--line-soft)] hover:bg-[var(--paper-bg)] hover:text-[var(--ink-primary)]"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>

                              {isMenuOpen && (
                                <div className="absolute top-9 right-0 z-30 w-44 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-1.5 shadow-md">
                                  <Link
                                    href={`/trips/${card.trip.id}/story`}
                                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                                  >
                                    <Film className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                                    Xem câu chuyện
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => void handleDuplicateTrip(card.trip)}
                                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                                  >
                                    <Copy className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                                    Nhân bản hành trình
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) =>
                                      requestDeleteTrip(card.trip.id, card.trip.title, e)
                                    }
                                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Xóa hành trình
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--line-soft)] pt-2.5 text-xs text-[var(--ink-secondary)] tabular-nums">
                            <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-pine)]">
                              <MapPin className="h-3.5 w-3.5" />
                              {card.locatedCount}/{card.photoCount} điểm
                            </span>
                            <span>{card.provinceCount} tỉnh</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {pendingDeleteTrip && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-trip-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs"
          onClick={() => !deletingTrip && setPendingDeleteTrip(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="delete-trip-title" className="text-sm font-bold text-[var(--ink-primary)]">
              Xóa hành trình &ldquo;{pendingDeleteTrip.title}&rdquo;?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
              Toàn bộ địa điểm, thứ tự ngày và ảnh thu nhỏ của chuyến đi này sẽ bị xóa khỏi trình
              duyệt. Hành động này không thể hoàn tác.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingTrip}
                onClick={() => setPendingDeleteTrip(null)}
                className="cursor-pointer rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingTrip}
                onClick={() => void confirmDeleteTrip()}
                className="cursor-pointer rounded-xl bg-[var(--danger)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                {deletingTrip ? "Đang xóa…" : "Xóa hành trình"}
              </button>
            </div>
          </div>
        </div>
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

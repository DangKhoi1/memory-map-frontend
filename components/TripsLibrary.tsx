"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  Film,
  History,
  Map as MapIcon,
  MapPin,
  MoreVertical,
  Plus,
  RotateCcw,
  Settings,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  createTrip,
  deleteTripAndPhotos,
  formatDateDDMMYY,
  getTripLibraryData,
  savePhotosBatch,
  type MemoryPhoto,
  type TripRecord,
} from "@/lib/db";
import { createSampleDalatTrip } from "@/lib/sampleTrip";
import { calculateTotalDistanceKm } from "@/lib/tripAutomation";
import { ThemeToggle } from "./ThemeToggle";
import { TripWizardModal } from "./TripWizardModal";

interface TripCardData {
  trip: TripRecord;
  photoCount: number;
  locatedCount: number;
  provinceCount: number;
  dateRange: string;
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

interface LibraryOverview {
  cards: TripCardData[];
  totalPhotos: number;
  totalProvinces: number;
  totalDistanceKm: number;
  onThisDay: {
    tripId: string;
    tripTitle: string;
    photo: MemoryPhoto;
    yearsAgo: number;
  } | null;
  rouletteTargets: Array<{ tripId: string; photoId: string }>;
}

function buildLibraryOverview(
  libraryData: Array<{ trip: TripRecord; photos: MemoryPhoto[] }>
): LibraryOverview {
  const allProvinces = new Set<string>();
  const rouletteTargets: Array<{ tripId: string; photoId: string }> = [];
  let totalPhotos = 0;
  let totalDistanceKm = 0;
  let onThisDay: LibraryOverview["onThisDay"] = null;

  const now = new Date();
  const todayMonth = now.getMonth();
  const todayDate = now.getDate();
  const todayYear = now.getFullYear();

  const cards = libraryData.map(({ trip, photos }) => {
    const active = photos.filter((p) => !p.isDuplicate);
    const located = active.filter((p) => p.latitude !== null && p.longitude !== null);
    const provinces = new Set(
      active
        .map((p) => p.provinceNew)
        .filter((name): name is string => Boolean(name && name !== "Ngoài Việt Nam"))
    );

    totalPhotos += active.length;
    totalDistanceKm += calculateTotalDistanceKm(active);
    provinces.forEach((p) => allProvinces.add(p));
    for (const p of located) {
      rouletteTargets.push({ tripId: trip.id, photoId: p.id });
    }

    if (!onThisDay) {
      for (const p of active) {
        if (!p.storyUrl && !p.thumbnailUrl) continue;
        const d = new Date(p.capturedAtMs);
        if (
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
          break;
        }
      }
    }

    let dateRange = formatDateDDMMYY(trip.createdAtMs);
    if (active.length > 0) {
      const first = formatDateDDMMYY(active[0].capturedAtMs);
      const last = formatDateDDMMYY(active[active.length - 1].capturedAtMs);
      dateRange = first === last ? first : `${first} – ${last}`;
    }

    const cover =
      active.find((p) => p.storyUrl || p.thumbnailUrl)?.storyUrl ??
      active.find((p) => p.thumbnailUrl)?.thumbnailUrl ??
      null;

    return {
      trip,
      photoCount: active.length,
      locatedCount: located.length,
      provinceCount: provinces.size,
      dateRange,
      coverUrl: cover,
    };
  });

  return {
    cards,
    totalPhotos,
    totalProvinces: allProvinces.size,
    totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
    onThisDay,
    rouletteTargets,
  };
}

export function TripsLibrary() {
  const router = useRouter();
  const [overview, setOverview] = useState<LibraryOverview>({
    cards: [],
    totalPhotos: 0,
    totalProvinces: 0,
    totalDistanceKm: 0,
    onThisDay: null,
    rouletteTargets: [],
  });
  const cards = overview.cards;
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [cardMenuId, setCardMenuId] = useState<string | null>(null);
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
      setOverview(buildLibraryOverview(libraryData));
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
        setOverview(buildLibraryOverview(libraryData));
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
    if (!cardMenuId) return;
    function onPointerDown() {
      setCardMenuId(null);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setCardMenuId(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [cardMenuId]);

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

  function requestDeleteTrip(tripId: string, title: string, e: React.MouseEvent) {
    e.stopPropagation();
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
    <div className="min-h-dvh bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-3 sm:px-6 sm:py-3.5">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Image
              src="/logo.png"
              alt="Logo Bản đồ Ký ức"
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 rounded-xl border border-[var(--line-soft)] bg-white object-contain p-0.5 shadow-xs"
              priority
            />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight">Thư viện hành trình</h1>
              <p className="hidden truncate text-xs text-[var(--ink-muted)] sm:block">
                Mỗi chuyến đi lưu riêng trên máy của bạn
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            {overview.rouletteTargets.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const list = overview.rouletteTargets;
                  const pick = list[Math.floor(Math.random() * list.length)];
                  if (pick) {
                    router.push(`/trips/${pick.tripId}?focus=${encodeURIComponent(pick.photoId)}`);
                  }
                }}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
                title="Du hành ngẫu nhiên tới 1 kỷ niệm bất kỳ"
              >
                <Shuffle className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                <span className="hidden sm:inline">Ngẫu nhiên</span>
              </button>
            )}
            <Link
              href="/provinces"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
              title="Bản đồ các tỉnh Việt Nam đã đi qua"
            >
              <MapIcon className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
              <span className="hidden sm:inline">Bản đồ VN</span>
            </Link>
            <Link
              href="/story"
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
              title="Mục kể chuyện hành trình"
            >
              <Film className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
              <span className="hidden sm:inline">Kể chuyện</span>
            </Link>
            <Link
              href="/settings"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
              title="Cài đặt & Riêng tư"
              aria-label="Cài đặt"
            >
              <Settings className="h-4 w-4" />
            </Link>
            <button
              type="button"
              disabled={creating}
              onClick={() => setWizardOpen(true)}
              className="hidden h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-pine)] px-3 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-50 sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              Hành trình mới
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {!isLoaded ? (
          <div className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-6 py-12 text-center">
            <p className="text-sm font-medium text-[var(--ink-secondary)]">
              Đang tải thư viện hành trình…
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
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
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
                  <strong>Thêm vào MH chính</strong> để mở Bản đồ Ký ức như app và xem lại khi mất
                  mạng.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    window.localStorage.setItem("memory-map-ios-tip-dismissed", "1");
                    window.dispatchEvent(new Event(IOS_TIP_EVENT));
                  }}
                  className="shrink-0 cursor-pointer rounded-lg border border-[var(--line-soft)] px-2.5 py-1 font-semibold text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                >
                  Đã hiểu
                </button>
              </div>
            )}

            {cards.length > 0 && (
              <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-3">
                  <p className="text-[11px] font-medium text-[var(--ink-muted)]">Hành trình</p>
                  <p className="mt-0.5 text-lg font-bold text-[var(--ink-primary)] tabular-nums">
                    {cards.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-3">
                  <p className="text-[11px] font-medium text-[var(--ink-muted)]">Điểm &amp; Ảnh</p>
                  <p className="mt-0.5 text-lg font-bold text-[var(--ink-primary)] tabular-nums">
                    {overview.totalPhotos}
                  </p>
                </div>
                <Link
                  href="/provinces"
                  className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-3 transition-colors hover:border-[var(--accent-pine)]"
                >
                  <p className="text-[11px] font-medium text-[var(--ink-muted)]">Tỉnh đã qua</p>
                  <p className="mt-0.5 text-lg font-bold text-[var(--accent-pine)] tabular-nums">
                    {overview.totalProvinces}/34
                  </p>
                </Link>
                <div className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-3">
                  <p className="text-[11px] font-medium text-[var(--ink-muted)]">Tổng quãng đường</p>
                  <p className="mt-0.5 text-lg font-bold text-[var(--accent-amber)] tabular-nums">
                    {overview.totalDistanceKm} km
                  </p>
                </div>
              </section>
            )}

            {overview.onThisDay && (
              <Link
                href={`/trips/${overview.onThisDay.tripId}`}
                className="flex items-center gap-3 rounded-2xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-bg)]/55 p-3 transition-colors hover:border-[var(--accent-amber)]"
              >
                <img
                  src={
                    overview.onThisDay.photo.thumbnailUrl ??
                    overview.onThisDay.photo.storyUrl!
                  }
                  alt={overview.onThisDay.photo.placeName || overview.onThisDay.photo.fileName}
                  className="h-14 w-14 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-amber)]">
                    <History className="h-3.5 w-3.5" />
                    Ngày này {overview.onThisDay.yearsAgo} năm trước
                  </p>
                  <p className="mt-0.5 truncate text-xs font-bold text-[var(--ink-primary)]">
                    {overview.onThisDay.photo.placeName ||
                      overview.onThisDay.photo.caption ||
                      overview.onThisDay.tripTitle}
                  </p>
                  <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                    Trong chuyến: {overview.onThisDay.tripTitle}
                  </p>
                </div>
              </Link>
            )}

            {cards.length === 0 && (
              <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 sm:p-6">
                <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                  Chưa có hành trình nào được lưu
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Hãy tạo một hành trình mới để tải ảnh có GPS, tự ghim điểm trên bản đồ, hoặc mở
                  chuyến Đà Lạt mẫu để xem thử cách ghép tuyến theo từng ngày.
                </p>
              </section>
            )}

            <button
              type="button"
              disabled={creating}
              onClick={() => setWizardOpen(true)}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 py-3 text-sm font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-60 sm:hidden"
            >
              <Plus className="h-4 w-4" />
              Hành trình mới
            </button>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {cards.map((card) => (
                <article
                  key={card.trip.id}
                  onClick={() => {
                    setCardMenuId(null);
                    router.push(`/trips/${card.trip.id}`);
                  }}
                  className="holo-card group relative flex min-h-[220px] cursor-pointer flex-col overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] hover:border-[var(--accent-pine)]"
                >
                  <div className="relative h-32 w-full bg-[var(--paper-muted)]">
                    {card.coverUrl ? (
                      <img
                        src={card.coverUrl}
                        alt={card.trip.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[var(--ink-muted)]">
                        Chưa có ảnh bìa
                      </div>
                    )}

                    <div
                      className="absolute top-2.5 right-2.5 z-10"
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCardMenuId((prev) => (prev === card.trip.id ? null : card.trip.id))
                        }
                        aria-label={`Menu cho ${card.trip.title}`}
                        aria-expanded={cardMenuId === card.trip.id}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[var(--cinema-toast)] text-[var(--on-accent)] transition-opacity hover:opacity-95"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>

                      {cardMenuId === card.trip.id && (
                        <div
                          role="menu"
                          className="absolute top-full right-0 mt-1.5 w-40 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-1 text-xs shadow-xl"
                        >
                          <Link
                            href={`/trips/${card.trip.id}/story`}
                            onClick={() => setCardMenuId(null)}
                            className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                          >
                            <Film className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                            Xem Story
                          </Link>
                          <button
                            type="button"
                            onClick={(e) => {
                              setCardMenuId(null);
                              requestDeleteTrip(card.trip.id, card.trip.title, e);
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa hành trình
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <h2 className="truncate text-sm font-bold text-[var(--ink-primary)]">
                        {card.trip.title}
                      </h2>
                      <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)] tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                        {card.dateRange}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--line-soft)] pt-2.5 text-xs text-[var(--ink-secondary)] tabular-nums">
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-pine)]">
                        <MapPin className="h-3.5 w-3.5" />
                        {card.locatedCount}/{card.photoCount} điểm
                      </span>
                      <span>{card.provinceCount} tỉnh</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreateSampleTrip()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                Thêm chuyến Đà Lạt mẫu để xem thử
              </button>
            </div>
          </div>
        )}
      </main>

      {pendingDeleteTrip && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-trip-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs"
          onClick={() => !deletingTrip && setPendingDeleteTrip(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 shadow-2xl"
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
                className="cursor-pointer rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingTrip}
                onClick={() => void confirmDeleteTrip()}
                className="cursor-pointer rounded-xl bg-[var(--danger)] px-3.5 py-2 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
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
    </div>
  );
}

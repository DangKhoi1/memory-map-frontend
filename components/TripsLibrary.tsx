"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  Compass,
  Film,
  MapPin,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  createTrip,
  deleteTripAndPhotos,
  formatDateDDMMYY,
  getAllTrips,
  getPhotosByTripId,
  savePhotosBatch,
  type TripRecord,
} from "@/lib/db";
import { createSampleDalatTrip } from "@/lib/sampleTrip";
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

export function TripsLibrary() {
  const router = useRouter();
  const [cards, setCards] = useState<TripCardData[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [showIosInstallTip, setShowIosInstallTip] = useState(false);
  const [pendingDeleteTrip, setPendingDeleteTrip] = useState<{ id: string; title: string } | null>(
    null
  );
  const [deletingTrip, setDeletingTrip] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in window.navigator &&
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true);
    const dismissed = window.localStorage.getItem("memory-map-ios-tip-dismissed") === "1";
    if (isIos && !isStandalone && !dismissed) {
      setShowIosInstallTip(true);
    }
  }, []);

  const loadTrips = useCallback(async () => {
    setLoadError(null);
    try {
      const trips = await getAllTrips();
      const enriched = await Promise.all(
        trips.map(async (trip) => {
          const photos = await getPhotosByTripId(trip.id);
          const active = photos.filter((p) => !p.isDuplicate);
          const located = active.filter((p) => p.latitude !== null && p.longitude !== null);
          const provinces = new Set(
            active
              .map((p) => p.provinceNew)
              .filter((name): name is string => Boolean(name && name !== "Ngoài Việt Nam"))
          );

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
        })
      );
      setCards(enriched);
    } catch {
      setLoadError("Không thể tải danh sách hành trình từ trình duyệt.");
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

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

  async function handleCreateNewTrip() {
    if (creating) return;
    setCreating(true);
    try {
      const trip = await createTrip(`Hành trình ${formatDateDDMMYY(Date.now())}`);
      router.push(`/trips/${trip.id}`);
    } finally {
      setCreating(false);
    }
  }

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
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-pine)] text-[var(--on-accent)]">
              <Compass className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight">Thư viện hành trình</h1>
              <p className="hidden truncate text-xs text-[var(--ink-muted)] sm:block">
                Mỗi chuyến đi lưu riêng trên máy của bạn
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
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
              onClick={() => void handleCreateSampleTrip()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] disabled:opacity-50 sm:px-3"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
              <span className="sm:hidden">Mẫu Đà Lạt</span>
              <span className="hidden sm:inline">Thêm chuyến Đà Lạt mẫu</span>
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
                    setShowIosInstallTip(false);
                    window.localStorage.setItem("memory-map-ios-tip-dismissed", "1");
                  }}
                  className="shrink-0 cursor-pointer rounded-lg border border-[var(--line-soft)] px-2.5 py-1 font-semibold text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                >
                  Đã hiểu
                </button>
              </div>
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Thẻ đầu tiên: Tạo hành trình mới */}
              <button
                type="button"
                disabled={creating}
                onClick={() => setWizardOpen(true)}
                className="flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[var(--line-soft)] bg-[var(--paper-card)] p-6 text-center transition-colors hover:border-[var(--accent-pine)] hover:bg-[var(--paper-muted)] disabled:opacity-60"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-pine-bg)] text-[var(--accent-pine)]">
                  <Plus className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[var(--ink-primary)]">Hành trình mới</div>
                  <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                    Tạo bản đồ riêng từ ảnh hoặc tự ghim điểm
                  </div>
                </div>
              </button>

              {cards.map((card) => (
                <article
                  key={card.trip.id}
                  onClick={() => router.push(`/trips/${card.trip.id}`)}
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

                    <button
                      type="button"
                      onClick={(e) => requestDeleteTrip(card.trip.id, card.trip.title, e)}
                      className="absolute top-2.5 right-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[var(--cinema-toast)] text-[var(--on-accent)] opacity-85 transition-opacity hover:bg-[var(--danger)] focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                      title={`Xóa hành trình "${card.trip.title}"`}
                      aria-label={`Xóa hành trình ${card.trip.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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

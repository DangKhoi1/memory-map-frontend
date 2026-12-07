"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Compass,
  MapPin,
  Plus,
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
  const [creating, setCreating] = useState(false);

  const loadTrips = useCallback(async () => {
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
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    void loadTrips();
  }, [loadTrips]);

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

  async function handleDeleteTrip(tripId: string, e: React.MouseEvent) {
    e.stopPropagation();
    await deleteTripAndPhotos(tripId);
    await loadTrips();
  }

  return (
    <div className="min-h-dvh bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-pine)] text-[var(--on-accent)]">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight">Thư viện hành trình</h1>
              <p className="text-xs text-[var(--ink-muted)]">
                Mỗi chuyến đi lưu riêng trên máy của bạn
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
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
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
              Thêm chuyến Đà Lạt mẫu
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {!isLoaded ? (
          <p className="py-12 text-center text-sm text-[var(--ink-muted)]">
            Đang tải thư viện hành trình…
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Thẻ đầu tiên: Tạo hành trình mới */}
            <button
              type="button"
              disabled={creating}
              onClick={() => void handleCreateNewTrip()}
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
                    onClick={(e) => void handleDeleteTrip(card.trip.id, e)}
                    className="absolute top-2.5 right-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[var(--cinema-toast)] text-[var(--on-accent)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--danger)]"
                    title="Xóa hành trình này"
                    aria-label="Xóa hành trình"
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
        )}
      </main>
    </div>
  );
}

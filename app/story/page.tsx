"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SeaAtmosphereCanvas } from "@/components/story/SeaAtmosphereCanvas";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { TripSlicerSlider, type SlicerTripItem } from "@/components/story/TripSlicerSlider";
import { formatDateDDMMYY, getAllTrips, getPhotosByTripId } from "@/lib/db";

export default function StoryPickerPage() {
  const router = useRouter();
  const [options, setOptions] = useState<SlicerTripItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void getAllTrips()
      .then(async (trips) => {
        const enriched = await Promise.all(
          trips.map(async (trip) => {
            const photos = await getPhotosByTripId(trip.id);
            const active = photos.filter((p) => !p.isDuplicate);
            const slides = active.filter((p) => p.storyUrl || p.thumbnailUrl);
            const located = active.filter((p) => p.latitude !== null && p.longitude !== null);

            let dateRange = formatDateDDMMYY(trip.createdAtMs);
            if (slides.length > 0) {
              const first = formatDateDDMMYY(slides[0].capturedAtMs);
              const last = formatDateDDMMYY(slides[slides.length - 1].capturedAtMs);
              dateRange = first === last ? first : `${first} – ${last}`;
            }

            const cover = slides[0]?.storyUrl ?? slides[0]?.thumbnailUrl ?? null;
            return {
              id: trip.id,
              title: trip.title,
              slideCount: slides.length,
              locatedCount: located.length,
              coverUrl: cover,
              dateRange,
            };
          })
        );
        setOptions(enriched);
      })
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#081224] text-white">
      <SeaAtmosphereCanvas swell={0.5} className="opacity-65" />

      <header className="relative z-10 border-b border-white/10 bg-[#07101f]/95 px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/trips"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/15"
              aria-label="Quay lại Thư viện"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold leading-tight">Kể chuyện hành trình</h1>
              <p className="text-xs text-white/70">
                Lướt ngang bằng Swiper Slicer để chọn chuyến đi muốn xem
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
        {!loaded ? (
          <p className="py-12 text-center text-sm text-white/75">Đang tải danh sách hành trình…</p>
        ) : options.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-white/15 bg-[#07101f]/65 p-6 text-center backdrop-blur-[22px]">
            <div className="w-28 overflow-hidden rounded-2xl border border-white/15 bg-[#f6efe3]">
              <img
                src="/assets/illustrations/empty-library.jpg"
                alt="Chưa có hành trình nào"
                className="aspect-square w-full object-cover"
              />
            </div>
            <h2 className="mt-4 text-base font-bold">Chưa có hành trình nào</h2>
            <p className="mt-1 text-xs text-white/75">
              Hãy tạo hành trình mới hoặc mở chuyến Đà Lạt mẫu trong thư viện trước.
            </p>
            <Link
              href="/trips"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] sm:py-2 sm:text-xs"
            >
              Mở thư viện hành trình
            </Link>
          </div>
        ) : (
          <TripSlicerSlider
            items={options}
            onSelectTrip={(id) => router.push(`/trips/${id}/story`)}
          />
        )}
      </main>
    </div>
  );
}

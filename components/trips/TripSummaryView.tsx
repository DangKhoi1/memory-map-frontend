"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  DEFAULT_TRIP_SETTINGS,
  getPhotosByTripId,
  getTripById,
  tripRecordToSettings,
  updateTripRecord,
  type MemoryPhoto,
  type TripSettings,
} from "@/lib/db";
import { ShareExportPanel } from "@/components/trips/ShareExportPanel";
import { TripSubNav } from "@/components/trips/TripSubNav";

export function TripSummaryView({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<MemoryPhoto[]>([]);
  const [settings, setSettings] = useState<TripSettings>({
    ...DEFAULT_TRIP_SETTINGS,
    id: tripId,
  });
  const [loaded, setLoaded] = useState(false);

  const loadData = useCallback(async () => {
    const [trip, tripPhotos] = await Promise.all([
      getTripById(tripId),
      getPhotosByTripId(tripId),
    ]);
    if (trip) setSettings(tripRecordToSettings(trip));
    setPhotos(tripPhotos);
    setLoaded(true);
  }, [tripId]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const [trip, tripPhotos] = await Promise.all([
        getTripById(tripId),
        getPhotosByTripId(tripId),
      ]);
      if (cancelled) return;
      if (trip) setSettings(tripRecordToSettings(trip));
      setPhotos(tripPhotos);
      setLoaded(true);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  if (!loaded) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
        Đang tổng hợp hành trình…
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--paper-bg)]">
      <TripSubNav tripId={tripId} />
      <div className="mx-auto max-w-2xl px-4 pt-4 pb-3">
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:px-3 sm:py-1.5 sm:text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại bản đồ
        </Link>
      </div>

      <ShareExportPanel
        variant="page"
        tripId={tripId}
        photos={photos}
        settings={settings}
        onTogglePrivacyBlur={(enabled) => {
          void updateTripRecord(tripId, { privacyBlurEnabled: enabled }).then((updated) => {
            if (updated) setSettings(tripRecordToSettings(updated));
          });
        }}
        onRestored={loadData}
        onClose={() => router.push(`/trips/${tripId}`)}
      />
    </div>
  );
}

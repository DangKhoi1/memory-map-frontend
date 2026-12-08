"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Sparkles } from "lucide-react";
import {
  assignLocationToDay,
  assignLocationToPhoto,
  formatDateDDMMYY,
  getPhotosByTripId,
  getTripById,
  tripRecordToSettings,
  DEFAULT_TRIP_SETTINGS,
  type MemoryPhoto,
  type TripSettings,
} from "@/lib/db";
import { lookupVietnamProvince } from "@/lib/provinces";
import { JourneyMap } from "./JourneyMap";

export function TripFixView({ tripId }: { tripId: string }) {
  const [photos, setPhotos] = useState<MemoryPhoto[]>([]);
  const [settings, setSettings] = useState<TripSettings>({
    ...DEFAULT_TRIP_SETTINGS,
    id: tripId,
  });
  const [loaded, setLoaded] = useState(false);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [fixedCount, setFixedCount] = useState(0);

  const loadData = useCallback(async () => {
    const [trip, list] = await Promise.all([
      getTripById(tripId),
      getPhotosByTripId(tripId),
    ]);
    if (trip) setSettings(tripRecordToSettings(trip));
    setPhotos(list);

    const firstMissing = list.find((p) => p.latitude === null || p.longitude === null);
    setSelectedPhotoId((prev) =>
      prev && list.some((p) => p.id === prev && (p.latitude === null || p.longitude === null))
        ? prev
        : firstMissing?.id ?? null
    );
    setLoaded(true);
  }, [tripId]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const [trip, list] = await Promise.all([
        getTripById(tripId),
        getPhotosByTripId(tripId),
      ]);
      if (cancelled) return;
      if (trip) setSettings(tripRecordToSettings(trip));
      setPhotos(list);
      const firstMissing = list.find((p) => p.latitude === null || p.longitude === null);
      setSelectedPhotoId((prev) =>
        prev && list.some((p) => p.id === prev && (p.latitude === null || p.longitude === null))
          ? prev
          : firstMissing?.id ?? null
      );
      setLoaded(true);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  const missingPhotos = useMemo(
    () => photos.filter((p) => p.latitude === null || p.longitude === null),
    [photos]
  );

  // Gom ảnh thiếu theo ngày và tìm ảnh gợi ý cùng ngày đã có GPS
  const groupedMissing = useMemo(() => {
    const map = new Map<
      string,
      {
        dayDisplay: string;
        items: MemoryPhoto[];
        nearestGps: { lat: number; lng: number; provinceNew: string | null } | null;
      }
    >();

    for (const p of missingPhotos) {
      const dayDisplay = formatDateDDMMYY(p.capturedAtMs) || p.dayKey;
      let group = map.get(dayDisplay);
      if (!group) {
        const sameDayLocated = photos.find(
          (other) =>
            (formatDateDDMMYY(other.capturedAtMs) || other.dayKey) === dayDisplay &&
            other.latitude !== null &&
            other.longitude !== null
        );
        group = {
          dayDisplay,
          items: [],
          nearestGps: sameDayLocated
            ? {
                lat: sameDayLocated.latitude!,
                lng: sameDayLocated.longitude!,
                provinceNew: sameDayLocated.provinceNew ?? null,
              }
            : null,
        };
        map.set(dayDisplay, group);
      }
      group.items.push(p);
    }

    return Array.from(map.values());
  }, [missingPhotos, photos]);

  const pinLabel = useMemo(() => {
    if (selectedDayKey) return `Cả ngày ${selectedDayKey}`;
    const target = missingPhotos.find((p) => p.id === selectedPhotoId);
    return target ? target.placeName || target.fileName : null;
  }, [selectedDayKey, selectedPhotoId, missingPhotos]);

  async function handlePickOnMap(lat: number, lng: number) {
    const prov = lookupVietnamProvince(lat, lng);
    if (selectedDayKey) {
      const count = await assignLocationToDay(
        tripId,
        selectedDayKey,
        lat,
        lng,
        true,
        prov?.provinceNew ?? null,
        prov?.provinceOld ?? null
      );
      setFixedCount((c) => c + count);
      setSelectedDayKey(null);
      await loadData();
      return;
    }

    if (selectedPhotoId) {
      await assignLocationToPhoto(
        selectedPhotoId,
        lat,
        lng,
        prov?.provinceNew ?? null,
        prov?.provinceOld ?? null
      );
      setFixedCount((c) => c + 1);
      await loadData();
    }
  }

  async function handleApplyDaySuggestion(
    dayDisplay: string,
    lat: number,
    lng: number
  ) {
    const prov = lookupVietnamProvince(lat, lng);
    const count = await assignLocationToDay(
      tripId,
      dayDisplay,
      lat,
      lng,
      true,
      prov?.provinceNew ?? null,
      prov?.provinceOld ?? null
    );
    setFixedCount((c) => c + count);
    await loadData();
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href={`/trips/${tripId}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
            aria-label="Quay lại bản đồ"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold">Gắn vị trí nhanh</h1>
            <p className="truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
              {settings.tripTitle} · Còn {missingPhotos.length} ảnh chưa có GPS
            </p>
          </div>
        </div>

        <Link
          href={`/trips/${tripId}`}
          className="shrink-0 rounded-lg bg-[var(--accent-pine)] px-3.5 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
        >
          Xong
        </Link>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="workspace-sidebar flex min-h-0 flex-col border-b border-[var(--line-soft)] bg-[var(--paper-card)] md:border-r md:border-b-0">
          <div className="flex-1 overflow-y-auto p-3.5">
            {!loaded ? (
              <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
                Đang tải danh sách ảnh…
              </p>
            ) : missingPhotos.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <CheckCircle2 className="h-10 w-10 text-[var(--accent-pine)]" />
                <h2 className="mt-3 text-base font-bold">
                  {fixedCount > 0
                    ? `Đã gắn xong ${fixedCount} ảnh`
                    : "Tất cả ảnh đều đã có vị trí"}
                </h2>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  Hành trình của bạn đã sẵn sàng trên bản đồ.
                </p>
                <Link
                  href={`/trips/${tripId}`}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Quay lại bản đồ
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {groupedMissing.map((group) => (
                  <section key={group.dayDisplay} className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--line-soft)] pb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                        Ngày {group.dayDisplay} ({group.items.length})
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPhotoId(null);
                          setSelectedDayKey(group.dayDisplay);
                        }}
                        className={`cursor-pointer rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          selectedDayKey === group.dayDisplay
                            ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                            : "bg-[var(--accent-amber-bg)] text-[var(--accent-amber)]"
                        }`}
                      >
                        Chạm bản đồ gắn cả ngày
                      </button>
                    </div>

                    {group.nearestGps && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleApplyDaySuggestion(
                            group.dayDisplay,
                            group.nearestGps!.lat,
                            group.nearestGps!.lng
                          )
                        }
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-pine-bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-pine)] hover:opacity-90"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Dùng vị trí cùng ngày (
                        {group.nearestGps.provinceNew ?? "Đã có GPS"})
                      </button>
                    )}

                    {group.items.map((item) => {
                      const isSelected = !selectedDayKey && item.id === selectedPhotoId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedDayKey(null);
                            setSelectedPhotoId(item.id);
                          }}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${
                            isSelected
                              ? "border-[var(--accent-pine)] bg-[var(--paper-bg)]"
                              : "border-[var(--line-soft)] bg-[var(--paper-card)] hover:bg-[var(--paper-bg)]"
                          }`}
                        >
                          {item.thumbnailUrl ? (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.fileName}
                              className="h-11 w-11 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--paper-muted)] text-[10px] font-bold text-[var(--ink-muted)]">
                              IMG
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">
                              {item.placeName || item.fileName}
                            </p>
                            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[var(--accent-amber)]">
                              <MapPin className="h-3 w-3" />
                              {isSelected
                                ? "Hãy chạm lên bản đồ bên phải"
                                : "Bấm để chọn gắn vị trí"}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </section>
                ))}
              </div>
            )}
          </div>
        </aside>

        <section className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          <JourneyMap
            photos={photos}
            activePhotoId={null}
            pinTargetLabel={pinLabel}
            hideDuplicates={true}
            homeLocation={
              settings.homeLat !== null && settings.homeLng !== null
                ? { lat: settings.homeLat, lng: settings.homeLng }
                : null
            }
            privacyBlurEnabled={settings.privacyBlurEnabled}
            blurRadiusKm={settings.blurRadiusKm}
            onSelectPhoto={() => {}}
            onPickLocation={(lat, lng) => {
              void handlePickOnMap(lat, lng);
            }}
            onUpdateCaption={() => {}}
            onUpdateCategory={() => {}}
            onUpdateGroupName={() => {}}
            onAddPhotosToPlace={() => {}}
          />
        </section>
      </div>
    </div>
  );
}

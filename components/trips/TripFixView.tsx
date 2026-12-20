"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Route, Sparkles, Upload } from "lucide-react";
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
import {
  matchPhotosWithGpxTrack,
  parseGpxTrackPoints,
  type GpxTrackPoint,
} from "@/lib/gpxMatcher";
import { lookupVietnamProvince } from "@/lib/provinces";
import { JourneyMap } from "@/components/map/JourneyMap";
import { TripSubNav } from "@/components/trips/TripSubNav";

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
  const gpxInputRef = useRef<HTMLInputElement>(null);
  const [gpxFileName, setGpxFileName] = useState<string | null>(null);
  const [gpxPoints, setGpxPoints] = useState<GpxTrackPoint[]>([]);
  const [gpxOffsetMin, setGpxOffsetMin] = useState(0);
  const [gpxMaxDiffMin, setGpxMaxDiffMin] = useState(10);
  const [gpxError, setGpxError] = useState<string | null>(null);
  const [applyingGpx, setApplyingGpx] = useState(false);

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

  const gpxMatches = useMemo(() => {
    if (gpxPoints.length === 0 || missingPhotos.length === 0) return [];
    return matchPhotosWithGpxTrack(missingPhotos, gpxPoints, {
      cameraOffsetMinutes: gpxOffsetMin,
      maxDiffMinutes: gpxMaxDiffMin,
    });
  }, [gpxPoints, missingPhotos, gpxOffsetMin, gpxMaxDiffMin]);

  async function handleGpxFileChange(file: File | null) {
    if (!file) return;
    setGpxError(null);
    try {
      const xml = await file.text();
      const parsed = parseGpxTrackPoints(xml);
      if (parsed.length === 0) {
        setGpxError("Không tìm thấy điểm dấu vết có thời gian (<trkpt><time>) trong file GPX.");
        setGpxPoints([]);
        setGpxFileName(null);
        return;
      }
      setGpxPoints(parsed);
      setGpxFileName(file.name);
    } catch {
      setGpxError("Không đọc được file GPX.");
    } finally {
      if (gpxInputRef.current) gpxInputRef.current.value = "";
    }
  }

  async function handleApplyGpxMatches() {
    if (applyingGpx || gpxMatches.length === 0) return;
    setApplyingGpx(true);
    try {
      for (const m of gpxMatches) {
        await assignLocationToPhoto(
          m.photoId,
          m.latitude,
          m.longitude,
          m.provinceNew,
          m.provinceOld
        );
      }
      setFixedCount((c) => c + gpxMatches.length);
      await loadData();
    } finally {
      setApplyingGpx(false);
    }
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <header className="ios-safe-top flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-2.5">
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
          className="shrink-0 rounded-lg bg-[var(--accent-pine)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] sm:px-3.5 sm:py-1.5 sm:text-xs"
        >
          Xong
        </Link>
      </header>

      <TripSubNav tripId={tripId} missingCount={missingPhotos.length} />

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
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] sm:py-2 sm:text-xs"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Quay lại bản đồ
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-3 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-2.5">
                  <img
                    src="/assets/illustrations/missing-location.jpg"
                    alt="Ảnh chưa có vị trí"
                    className="h-14 w-14 shrink-0 rounded-lg border border-[var(--line-soft)] object-cover"
                  />
                  <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                    Chọn một ảnh bên dưới rồi chạm lên bản đồ bên cạnh, hoặc nhập file GPX để tự
                    động gắn theo giờ chụp.
                  </p>
                </div>

                {/* Gắn tự động từ GPX (Strava / Garmin / Đồng hồ) */}
                <div className="rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                      <Route className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                      Tự động gắn từ file GPX
                    </span>
                    <input
                      ref={gpxInputRef}
                      type="file"
                      accept=".gpx,application/gpx+xml,application/xml,text/xml"
                      className="hidden"
                      onChange={(e) => void handleGpxFileChange(e.target.files?.[0] ?? null)}
                    />
                    <button
                      type="button"
                      onClick={() => gpxInputRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                    >
                      <Upload className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                      {gpxFileName ? "Đổi GPX" : "Chọn file GPX"}
                    </button>
                  </div>

                  {gpxError && (
                    <p className="mt-2 text-xs font-medium text-[var(--danger)]">{gpxError}</p>
                  )}

                  {gpxPoints.length > 0 && (
                    <div className="mt-2.5 space-y-2 border-t border-[var(--line-soft)] pt-2.5">
                      <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                        {gpxFileName} · {gpxPoints.length} điểm dấu vết
                      </p>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
                          Lệch giờ ảnh (phút)
                          <input
                            type="number"
                            value={gpxOffsetMin}
                            onChange={(e) => setGpxOffsetMin(Number(e.target.value) || 0)}
                            className="mt-1 h-8 w-full rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-2 text-xs tabular-nums"
                          />
                        </label>
                        <label className="text-[11px] font-medium text-[var(--ink-secondary)]">
                          Sai số tối đa (±phút)
                          <input
                            type="number"
                            min={1}
                            max={180}
                            value={gpxMaxDiffMin}
                            onChange={(e) =>
                              setGpxMaxDiffMin(Math.max(1, Number(e.target.value) || 10))
                            }
                            className="mt-1 h-8 w-full rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-2 text-xs tabular-nums"
                          />
                        </label>
                      </div>

                      {gpxMatches.length === 0 ? (
                        <p className="text-xs text-[var(--ink-muted)]">
                          Chưa có ảnh nào khớp trong khoảng ±{gpxMaxDiffMin} phút.
                        </p>
                      ) : (
                        <>
                          <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] p-2">
                            {gpxMatches.map((m) => (
                              <div
                                key={m.photoId}
                                className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                              >
                                <span className="truncate font-medium text-[var(--ink-primary)]">
                                  {m.fileName}
                                </span>
                                <span className="shrink-0 text-[var(--accent-pine)]">
                                  {m.provinceNew ?? `${m.latitude.toFixed(3)}, ${m.longitude.toFixed(3)}`}{" "}
                                  (±{m.timeDiffMinutes}p)
                                </span>
                              </div>
                            ))}
                          </div>
                          <button
                            type="button"
                            disabled={applyingGpx}
                            onClick={() => void handleApplyGpxMatches()}
                            className="w-full cursor-pointer rounded-xl bg-[var(--accent-pine)] px-3 py-2 text-sm font-semibold text-[var(--on-accent)] hover:opacity-95 disabled:opacity-50 sm:text-xs"
                          >
                            {applyingGpx
                              ? "Đang gắn vị trí…"
                              : `Áp dụng cho ${gpxMatches.length} ảnh khớp`}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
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
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold sm:px-2 sm:py-0.5 sm:text-[10px] ${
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
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-pine-bg)] px-3 py-2 text-xs font-semibold text-[var(--accent-pine)] hover:opacity-90 sm:px-2.5 sm:py-1.5 sm:text-[11px]"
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

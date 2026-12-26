"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ArrowLeft, Award, CheckCircle2, Compass, MapPin } from "lucide-react";
import { getTripLibraryData, type TripRecord } from "@/lib/db";
import { computePassportBadges } from "@/lib/passport";
import { VN_PROVINCES_2025, type ProvinceAnchor } from "@/lib/provinces";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

interface VisitedProvinceInfo {
  province: ProvinceAnchor;
  photoCount: number;
  trips: TripRecord[];
}

function buildStyle(): maplibregl.StyleSpecification {
  const vietmapKey = process.env.NEXT_PUBLIC_VIETMAP_API_KEY?.trim();
  if (vietmapKey) {
    return {
      version: 8,
      sources: {
        "vietmap-raster": {
          type: "raster",
          tiles: [
            `https://maps.vietmap.vn/api/tm/{z}/{x}/{y}@2x.png?apikey=${encodeURIComponent(vietmapKey)}`,
          ],
          tileSize: 256,
          attribution: "© Vietmap",
        },
      },
      layers: [
        {
          id: "vietmap-raster-layer",
          type: "raster",
          source: "vietmap-raster",
          minzoom: 0,
          maxzoom: 20,
        },
      ],
    };
  }
  return {
    version: 8,
    sources: {
      "esri-raster": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "© Esri",
      },
    },
    layers: [
      {
        id: "esri-raster-layer",
        type: "raster",
        source: "esri-raster",
        minzoom: 0,
        maxzoom: 19,
      },
    ],
  };
}

export function VietnamMapView() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const [visitedMap, setVisitedMap] = useState<Map<string, VisitedProvinceInfo>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<"all" | "visited" | "unvisited">("all");
  const [selectedName, setSelectedName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      const library = await getTripLibraryData();
      if (cancelled) return;

      const map = new Map<string, VisitedProvinceInfo>();
      for (const anchor of VN_PROVINCES_2025) {
        map.set(anchor.nameNew, {
          province: anchor,
          photoCount: 0,
          trips: [],
        });
      }

      for (const { trip, photos } of library) {
        const active = photos.filter((p) => !p.isDuplicate);
        const seenInTrip = new Set<string>();
        for (const p of active) {
          if (!p.provinceNew || p.provinceNew === "Ngoài Việt Nam") continue;
          const entry = map.get(p.provinceNew);
          if (!entry) continue;
          entry.photoCount += 1;
          if (!seenInTrip.has(trip.id)) {
            seenInTrip.add(trip.id);
            entry.trips.push(trip);
          }
        }
      }

      setVisitedMap(map);
      setLoaded(true);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
    const map = new maplibregl.Map({
      container,
      style: buildStyle(),
      center: [106.5, 16.0],
      zoom: 5.1,
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;

    const markers = markersRef.current;
    return () => {
      markers.forEach((m) => m.remove());
      markers.length = 0;
      try {
        map.remove();
      } catch {
        // Ignore abort on unmount
      }
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (const anchor of VN_PROVINCES_2025) {
      const info = visitedMap.get(anchor.nameNew);
      const isVisited = Boolean(info && info.photoCount > 0);
      const isSelected = selectedName === anchor.nameNew;

      const el = document.createElement("button");
      el.type = "button";
      el.title = `${anchor.nameNew}${isVisited ? ` (${info!.photoCount} điểm)` : " (Chưa đi)"}`;
      el.className = isVisited
        ? `flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-[10px] font-bold shadow-md transition-transform cursor-pointer ${
            isSelected
              ? "scale-110 border-white bg-[var(--accent-amber)] text-white z-20"
              : "border-white bg-[var(--accent-pine)] text-white hover:scale-105"
          }`
        : `h-3 w-3 rounded-full border border-white/80 cursor-pointer transition-transform ${
            isSelected ? "scale-125 bg-[var(--accent-amber)]" : "bg-slate-400/80 hover:scale-125"
          }`;

      if (isVisited) {
        el.textContent = `${anchor.nameNew} (${info!.photoCount})`;
      }

      el.addEventListener("click", () => {
        setSelectedName(anchor.nameNew);
        map.flyTo({ center: [anchor.lng, anchor.lat], zoom: 8.5, duration: 600 });
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([anchor.lng, anchor.lat])
        .addTo(map);
      markersRef.current.push(marker);
    }
  }, [loaded, visitedMap, selectedName]);

  const list = useMemo(() => {
    const items = VN_PROVINCES_2025.map((p) => {
      const info = visitedMap.get(p.nameNew);
      return {
        province: p,
        photoCount: info?.photoCount ?? 0,
        trips: info?.trips ?? [],
      };
    });
    const sorted = [...items].sort((a, b) => b.photoCount - a.photoCount);
    if (filter === "visited") return sorted.filter((i) => i.photoCount > 0);
    if (filter === "unvisited") return sorted.filter((i) => i.photoCount === 0);
    return sorted;
  }, [visitedMap, filter]);

  const visitedCount = useMemo(
    () =>
      Array.from(visitedMap.values()).filter((v) => v.photoCount > 0).length,
    [visitedMap]
  );
  const percent = Math.round((visitedCount / VN_PROVINCES_2025.length) * 100);
  const passport = useMemo(
    () => computePassportBadges(visitedCount, VN_PROVINCES_2025.length),
    [visitedCount]
  );
  const selectedInfo = selectedName ? visitedMap.get(selectedName) ?? null : null;

  return (
    <div className="flex h-[calc(100dvh-72px-env(safe-area-inset-bottom,0px))] flex-col overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)] lg:h-dvh">
      <header className="ios-safe-top sticky top-0 z-[35] flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-3 pb-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/explore"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)]"
            aria-label="Quay lại Khám phá"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold sm:text-base">
              Bản đồ 34 tỉnh thành Việt Nam
            </h1>
            <p className="truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
              Đã đặt chân tới {visitedCount}/{VN_PROVINCES_2025.length} tỉnh ({percent}%)
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="flex h-[46dvh] w-full shrink-0 flex-col border-b border-[var(--line-soft)] bg-[var(--paper-card)] md:h-full md:w-[340px] md:border-r md:border-b-0">
          <div className="border-b border-[var(--line-soft)] p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[var(--accent-pine)]">
                <Compass className="h-4 w-4" />
                Tiến độ khám phá
              </span>
              <span>
                {visitedCount}/{VN_PROVINCES_2025.length} ({percent}%)
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
              <div
                className="h-full rounded-full bg-[var(--accent-pine)] transition-all"
                style={{ width: `${percent}%` }}
              />
            </div>

            <div className="mt-2.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-2.5">
              <div className="flex items-center justify-between text-[10px] font-bold tracking-wide text-[var(--ink-secondary)] uppercase tabular-nums">
                <span>Hộ chiếu ký ức</span>
                <span className="text-[var(--accent-amber)]">
                  {passport.unlockedCount}/{passport.badges.length} huy hiệu
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {passport.badges.map((badge) => (
                  <span
                    key={badge.id}
                    title={badge.description}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                      badge.unlocked
                        ? "border border-dashed border-[var(--accent-amber)]/60 bg-[var(--accent-amber-bg)] text-[var(--accent-amber)]"
                        : "bg-[var(--paper-muted)] text-[var(--ink-muted)] opacity-70"
                    }`}
                  >
                    <Award className="h-3 w-3 shrink-0" />
                    {badge.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-3 flex gap-1.5">
              {(
                [
                  { id: "all", label: `Tất cả (${VN_PROVINCES_2025.length})` },
                  { id: "visited", label: `Đã đi (${visitedCount})` },
                  { id: "unvisited", label: `Chưa đi (${VN_PROVINCES_2025.length - visitedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`flex-1 cursor-pointer rounded-lg px-2 py-2 text-xs font-semibold tabular-nums transition-colors sm:py-1.5 sm:text-[11px] ${
                    filter === tab.id
                      ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                      : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
            {!loaded ? (
              <p className="py-8 text-center text-xs text-[var(--ink-muted)]">Đang tổng hợp…</p>
            ) : (
              list.map(({ province, photoCount, trips }) => {
                const isVisited = photoCount > 0;
                const isSelected = selectedName === province.nameNew;
                return (
                  <div
                    key={province.nameNew}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      isSelected
                        ? "border-[var(--accent-pine)] bg-[var(--paper-bg)]"
                        : "border-[var(--line-soft)] bg-[var(--paper-card)] hover:bg-[var(--paper-bg)]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedName(province.nameNew);
                        mapRef.current?.flyTo({
                          center: [province.lng, province.lat],
                          zoom: 8.5,
                          duration: 600,
                        });
                      }}
                      className="w-full cursor-pointer rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-pine)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                          {isVisited ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                          ) : (
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                          )}
                          {province.nameNew}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                            isVisited
                              ? "bg-[var(--accent-pine-bg)] text-[var(--accent-pine)]"
                              : "bg-[var(--paper-muted)] text-[var(--ink-muted)]"
                          }`}
                        >
                          {isVisited ? `${photoCount} điểm` : "Chưa đi"}
                        </span>
                      </div>
                      {province.nameOld !== province.nameNew && (
                        <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                          Trước sáp nhập: {province.nameOld}
                        </p>
                      )}
                    </button>
                    {isSelected && trips.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[var(--line-soft)] pt-2">
                        {trips.map((t) => (
                          <Link
                            key={t.id}
                            href={`/trips/${t.id}`}
                            className="rounded-lg bg-[var(--accent-pine)] px-2.5 py-1 text-[11px] font-semibold text-[var(--on-accent)] hover:opacity-90"
                          >
                            {t.title}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        <section className="relative min-h-0 flex-1">
          <div ref={mapContainerRef} className="h-full w-full" />
          {selectedInfo && (
            <div className="absolute right-3 bottom-3 left-3 z-20 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-glass)] p-3 shadow-lg backdrop-blur-sm sm:left-auto sm:w-72">
              <p className="text-xs font-bold">{selectedInfo.province.nameNew}</p>
              <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                {selectedInfo.photoCount > 0
                  ? `${selectedInfo.photoCount} điểm trong ${selectedInfo.trips.length} hành trình`
                  : "Chưa có ảnh/điểm nào tại tỉnh này"}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

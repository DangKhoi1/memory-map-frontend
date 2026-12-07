"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { ChevronLeft, ChevronRight, ImagePlus, Layers, LocateFixed, X } from "lucide-react";
import {
  formatDateDDMMYY,
  getGroupKey,
  PLACE_CATEGORIES,
  type MemoryPhoto,
  type PlaceCategory,
} from "@/lib/db";

export type MapViewMode = "street" | "satellite";

interface JourneyMapProps {
  photos: MemoryPhoto[];
  activePhotoId: string | null;
  pinTargetLabel: string | null;
  hideDuplicates: boolean;
  homeLocation: { lat: number; lng: number } | null;
  privacyBlurEnabled: boolean;
  blurRadiusKm: number;
  onSelectPhoto: (photoId: string | null) => void;
  onPickLocation: (latitude: number, longitude: number) => void;
  onUpdateCaption: (photoId: string, caption: string) => void;
  onUpdateCategory: (photoId: string, category: PlaceCategory) => void;
  onUpdateGroupName: (photoId: string, groupName: string) => void;
  onAddPhotosToPlace: (photoId: string, files: FileList) => void;
}

const ROUTE_SOURCE_ID = "journey-route-source";
const ROUTE_LAYER_ID = "journey-route-layer";
const HOME_ZONE_SOURCE_ID = "home-privacy-zone-source";
const HOME_ZONE_FILL_LAYER_ID = "home-privacy-zone-fill";
const HOME_ZONE_LINE_LAYER_ID = "home-privacy-zone-line";

function buildMapStyle(mode: MapViewMode, vietmapKey?: string): maplibregl.StyleSpecification {
  if (vietmapKey) {
    const encodedKey = encodeURIComponent(vietmapKey);
    const tileUrl =
      mode === "satellite"
        ? `https://maps.vietmap.vn/maps/tiles/hm/{z}/{x}/{y}.png?apikey=${encodedKey}`
        : `https://maps.vietmap.vn/api/tm/{z}/{x}/{y}@2x.png?apikey=${encodedKey}`;

    return {
      version: 8,
      sources: {
        "vietmap-raster": {
          type: "raster",
          tiles: [tileUrl],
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

  const esriTile =
    mode === "satellite"
      ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      : "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";

  return {
    version: 8,
    sources: {
      "esri-raster": {
        type: "raster",
        tiles: [esriTile],
        tileSize: 256,
        attribution: "© Esri · OpenStreetMap contributors",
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

function createCirclePolygon(lat: number, lng: number, radiusKm: number, steps = 48): number[][] {
  const coords: number[][] = [];
  const earthKm = 6371;
  const latRad = (lat * Math.PI) / 180;
  const dLat = (radiusKm / earthKm) * (180 / Math.PI);
  const dLng = dLat / Math.cos(latRad);

  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    coords.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)]);
  }
  return coords;
}

export function JourneyMap({
  photos,
  activePhotoId,
  pinTargetLabel,
  hideDuplicates,
  homeLocation,
  privacyBlurEnabled,
  blurRadiusKm,
  onSelectPhoto,
  onPickLocation,
  onUpdateCaption,
  onUpdateCategory,
  onUpdateGroupName,
  onAddPhotosToPlace,
}: JourneyMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const attachPhotoInputRef = useRef<HTMLInputElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const styleReadyRef = useRef(false);
  const lastFittedCountRef = useRef(0);

  const [mapMode, setMapMode] = useState<MapViewMode>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("memory-map-default-mode");
      if (saved === "street" || saved === "satellite") return saved;
    }
    return "street";
  });
  const [mapError, setMapError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [cardPos, setCardPos] = useState<{
    x: number;
    y: number;
    flipLeft: boolean;
    flipUp: boolean;
  } | null>(null);

  const onSelectRef = useRef(onSelectPhoto);
  const onPickRef = useRef(onPickLocation);
  const pinModeRef = useRef(Boolean(pinTargetLabel));
  const photosRef = useRef(photos);
  const activePhotoIdRef = useRef(activePhotoId);
  const hideDupRef = useRef(hideDuplicates);
  const homeRef = useRef(homeLocation);
  const blurEnabledRef = useRef(privacyBlurEnabled);
  const blurRadiusRef = useRef(blurRadiusKm);

  onSelectRef.current = onSelectPhoto;
  onPickRef.current = onPickLocation;
  pinModeRef.current = Boolean(pinTargetLabel);
  photosRef.current = photos;
  activePhotoIdRef.current = activePhotoId;
  hideDupRef.current = hideDuplicates;
  homeRef.current = homeLocation;
  blurEnabledRef.current = privacyBlurEnabled;
  blurRadiusRef.current = blurRadiusKm;

  const syncOverlayLayers = useCallback((map: maplibregl.Map) => {
    if (!map.getSource(HOME_ZONE_SOURCE_ID)) {
      map.addSource(HOME_ZONE_SOURCE_ID, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
    }
    if (!map.getLayer(HOME_ZONE_FILL_LAYER_ID)) {
      map.addLayer({
        id: HOME_ZONE_FILL_LAYER_ID,
        type: "fill",
        source: HOME_ZONE_SOURCE_ID,
        paint: { "fill-color": "#1b4332", "fill-opacity": 0.14 },
      });
    }
    if (!map.getLayer(HOME_ZONE_LINE_LAYER_ID)) {
      map.addLayer({
        id: HOME_ZONE_LINE_LAYER_ID,
        type: "line",
        source: HOME_ZONE_SOURCE_ID,
        paint: { "line-color": "#1b4332", "line-width": 1.5, "line-dasharray": [3, 2] },
      });
    }

    if (!map.getSource(ROUTE_SOURCE_ID)) {
      map.addSource(ROUTE_SOURCE_ID, {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [] } },
      });
    }
    if (!map.getLayer(ROUTE_LAYER_ID)) {
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#b45309", "line-width": 2.5, "line-opacity": 0.85 },
      });
    }

    // Đồng bộ lại dữ liệu home zone & route ngay sau khi đổi style
    const homeSource = map.getSource(HOME_ZONE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (homeSource) {
      if (blurEnabledRef.current && homeRef.current) {
        homeSource.setData({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {},
              geometry: {
                type: "Polygon",
                coordinates: [
                  createCirclePolygon(homeRef.current.lat, homeRef.current.lng, blurRadiusRef.current),
                ],
              },
            },
          ],
        });
      } else {
        homeSource.setData({ type: "FeatureCollection", features: [] });
      }
    }

    const routeSource = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (routeSource) {
      const selected = activePhotoIdRef.current
        ? photosRef.current.find((p) => p.id === activePhotoIdRef.current)
        : null;

      // Quy tắc 3 cấp: chỉ nối các điểm CÙNG NGÀY + CÙNG MỤC (getGroupKey)
      const targetGroupKey = selected ? getGroupKey(selected) : null;
      const sameDayAndGroupGeo = targetGroupKey
        ? photosRef.current
            .filter(
              (p): p is MemoryPhoto & { latitude: number; longitude: number } =>
                p.latitude !== null &&
                p.longitude !== null &&
                getGroupKey(p) === targetGroupKey &&
                (!hideDupRef.current || !p.isDuplicate)
            )
            .sort(
              (a, b) => (a.sortOrder ?? a.capturedAtMs) - (b.sortOrder ?? b.capturedAtMs)
            )
        : [];

      routeSource.setData({
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: sameDayAndGroupGeo.map((p) => [p.longitude, p.latitude]),
        },
      });
    }
  }, []);

  const updateAnchoredCardPosition = useCallback(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    const currentId = activePhotoIdRef.current;
    if (!map || !container || !currentId) {
      setCardPos(null);
      return;
    }

    const target = photosRef.current.find((p) => p.id === currentId);
    if (!target || target.latitude === null || target.longitude === null) {
      setCardPos(null);
      return;
    }

    const pt = map.project([target.longitude, target.latitude]);
    const rect = container.getBoundingClientRect();
    const isMobile = rect.width < 640;

    if (isMobile) {
      setCardPos({
        x: 12,
        y: 62,
        flipLeft: false,
        flipUp: false,
      });
      return;
    }

    const cardW = 248;
    const cardH = 256;
    const flipLeft = pt.x + cardW + 40 > rect.width;
    const flipUp = pt.y + cardH + 92 > rect.height;

    const safeLeft = Math.max(
      12,
      Math.min(rect.width - cardW - 56, flipLeft ? pt.x - cardW - 24 : pt.x + 28)
    );
    const safeTop = Math.max(
      64,
      Math.min(rect.height - cardH - 92, flipUp ? pt.y - cardH + 24 : pt.y - 24)
    );

    setCardPos({
      x: safeLeft,
      y: safeTop,
      flipLeft,
      flipUp,
    });
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

    const vietmapKey = process.env.NEXT_PUBLIC_VIETMAP_API_KEY?.trim();
    let fellBack = !vietmapKey;

    const map = new maplibregl.Map({
      container,
      style: buildMapStyle("street", vietmapKey),
      center: [107.285902, 16.718832],
      zoom: 5.2,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    map.on("error", (ev) => {
      const err = ev?.error as { message?: string; status?: number; name?: string } | undefined;
      const msg = err?.message?.toLowerCase() ?? "";
      if (err?.name === "AbortError" || msg.includes("abort")) {
        return;
      }
      if (msg.includes("worker")) {
        setMapError("Không tải được worker bản đồ. Hãy thử tải lại trang.");
        return;
      }
      const isAuthOrLockError = err?.status === 401 || err?.status === 403 || err?.status === 423;
      if (!fellBack && isAuthOrLockError) {
        fellBack = true;
        setMapError("Vietmap API đang bị khóa hoặc hết hạn mức (đang dùng bản đồ dự phòng).");
        map.setStyle(buildMapStyle("street"));
      }
    });

    map.on("load", () => {
      styleReadyRef.current = true;
      setMapError(null);
      syncOverlayLayers(map);
      updateAnchoredCardPosition();
    });

    map.on("style.load", () => {
      styleReadyRef.current = true;
      syncOverlayLayers(map);
    });

    map.on("move", updateAnchoredCardPosition);
    map.on("zoom", updateAnchoredCardPosition);

    map.on("click", (e) => {
      if (!pinModeRef.current) return;
      onPickRef.current(e.lngLat.lat, e.lngLat.lng);
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
      updateAnchoredCardPosition();
    });
    resizeObserver.observe(container);

    mapRef.current = map;

    return () => {
      resizeObserver.disconnect();
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current.clear();
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      try {
        map.remove();
      } catch {
        // Bỏ qua AbortError khi React StrictMode unmount
      }
      mapRef.current = null;
      styleReadyRef.current = false;
    };
  }, [syncOverlayLayers, updateAnchoredCardPosition]);

  // Chuyển đổi qua lại giữa bản đồ bình thường (tm) và bản đồ thực vệ tinh (st)
  useEffect(() => {
    setGalleryIndex(0);
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    const vietmapKey = process.env.NEXT_PUBLIC_VIETMAP_API_KEY?.trim();
    styleReadyRef.current = false;
    map.setStyle(buildMapStyle(mapMode, vietmapKey));
  }, [mapMode]);

  useEffect(() => {
    setGalleryIndex(0);
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pinTargetLabel ? "crosshair" : "";
  }, [pinTargetLabel]);

  useEffect(() => {
    setGalleryIndex(0);
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    syncOverlayLayers(map);
  }, [homeLocation, privacyBlurEnabled, blurRadiusKm, syncOverlayLayers]);

  useEffect(() => {
    setGalleryIndex(0);
    const map = mapRef.current;
    if (!map) return;

    const geoPhotos = photos.filter(
      (p): p is MemoryPhoto & { latitude: number; longitude: number } =>
        p.latitude !== null &&
        p.longitude !== null &&
        (!hideDuplicates || !p.isDuplicate)
    );

    if (styleReadyRef.current) {
      syncOverlayLayers(map);
    }

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current.clear();

    geoPhotos.forEach((photo, idx) => {
      const isActive = photo.id === activePhotoId;
      const el = document.createElement("button");
      el.type = "button";
      el.title = `${idx + 1}. ${photo.fileName}`;
      el.className = isActive ? "memory-marker is-active" : "memory-marker";

      if (photo.thumbnailUrl) {
        const img = document.createElement("img");
        img.src = photo.thumbnailUrl;
        img.alt = photo.fileName;
        el.appendChild(img);
      } else {
        el.textContent = String(idx + 1);
      }

      el.addEventListener("click", (ev) => {
        if (pinModeRef.current) return;
        ev.stopPropagation();
        onSelectRef.current(isActive ? null : photo.id);
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([photo.longitude, photo.latitude])
        .addTo(map);
      markersRef.current.set(photo.id, marker);
    });

    if (geoPhotos.length > 0 && lastFittedCountRef.current !== geoPhotos.length) {
      lastFittedCountRef.current = geoPhotos.length;
      if (geoPhotos.length === 1) {
        map.flyTo({
          center: [geoPhotos[0].longitude, geoPhotos[0].latitude],
          zoom: 12,
          duration: 700,
        });
      } else {
        const bounds = new maplibregl.LngLatBounds();
        geoPhotos.forEach((p) => bounds.extend([p.longitude, p.latitude]));
        map.fitBounds(bounds, { padding: 72, maxZoom: 14, duration: 700 });
      }
    } else if (geoPhotos.length === 0) {
      lastFittedCountRef.current = 0;
    }

    updateAnchoredCardPosition();
  }, [photos, activePhotoId, hideDuplicates, syncOverlayLayers, updateAnchoredCardPosition]);

  useEffect(() => {
    setGalleryIndex(0);
    const map = mapRef.current;
    if (!map || !activePhotoId) {
      setCardPos(null);
      return;
    }
    const target = photos.find((p) => p.id === activePhotoId);
    if (!target || target.latitude === null || target.longitude === null) {
      setCardPos(null);
      return;
    }

    map.flyTo({
      center: [target.longitude, target.latitude],
      zoom: Math.max(map.getZoom(), 12.5),
      duration: 600,
    });
    updateAnchoredCardPosition();
  }, [activePhotoId, photos, updateAnchoredCardPosition]);

  const handleLocateMe = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!navigator.geolocation) {
      setMapError("Trình duyệt không hỗ trợ định vị GPS.");
      return;
    }

    setIsLocating(true);
    setMapError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;

        if (!userMarkerRef.current) {
          const dot = document.createElement("div");
          dot.className = "user-location-dot";
          dot.title = "Vị trí hiện tại của bạn";
          userMarkerRef.current = new maplibregl.Marker({ element: dot })
            .setLngLat([longitude, latitude])
            .addTo(map);
        } else {
          userMarkerRef.current.setLngLat([longitude, latitude]);
        }

        map.flyTo({
          center: [longitude, latitude],
          zoom: 15,
          duration: 800,
        });
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setMapError("Bạn chưa cấp quyền truy cập vị trí cho trình duyệt.");
        } else if (err.code === err.TIMEOUT) {
          setMapError("Hết thời gian chờ lấy vị trí. Hãy thử bấm lại.");
        } else {
          setMapError("Không xác định được vị trí hiện tại.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }, []);

  const activePhoto = activePhotoId ? photos.find((p) => p.id === activePhotoId) ?? null : null;
  const activeGallery = activePhoto
    ? activePhoto.galleryUrls && activePhoto.galleryUrls.length > 0
      ? activePhoto.galleryUrls
      : activePhoto.storyUrl || activePhoto.thumbnailUrl
        ? [activePhoto.storyUrl ?? activePhoto.thumbnailUrl!]
        : []
    : [];
  const safeGalleryIdx =
    activeGallery.length > 0 ? Math.min(galleryIndex, activeGallery.length - 1) : 0;
  const currentCardImage = activeGallery[safeGalleryIdx] ?? null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--map-canvas)]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Nút chuyển qua lại giữa Bản đồ bình thường và Bản đồ thực (Vệ tinh) */}
      <div className="absolute top-4 left-4 z-20 inline-flex items-center gap-1 rounded-xl bg-[var(--paper-glass)] p-1 shadow-md backdrop-blur-md">
        <Layers className="ml-2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
        <button
          type="button"
          onClick={() => setMapMode("street")}
          className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
            mapMode === "street"
              ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
              : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
          }`}
        >
          Bản đồ
        </button>
        <button
          type="button"
          onClick={() => setMapMode("satellite")}
          className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
            mapMode === "satellite"
              ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
              : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
          }`}
        >
          Vệ tinh
        </button>
      </div>

      {/* Nút định vị vị trí đang đứng (ngay dưới cụm Zoom góc trên phải) */}
      <button
        type="button"
        disabled={isLocating}
        onClick={handleLocateMe}
        title="Định vị vị trí đang đứng"
        aria-label="Định vị vị trí đang đứng"
        className="absolute top-[76px] right-2.5 z-20 flex h-[29px] w-[29px] cursor-pointer items-center justify-center rounded bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-md transition-colors hover:bg-[var(--paper-muted)] disabled:opacity-60"
      >
        <LocateFixed
          className={`h-4 w-4 ${isLocating ? "animate-pulse text-[var(--accent-amber)]" : "text-[var(--accent-pine)]"}`}
        />
      </button>

      {/* Thẻ chi tiết ảnh: trên mobile neo gọn phía trên, trên PC bám theo điểm ảnh */}
      {activePhoto && cardPos && !pinTargetLabel && (
        <div
          style={{
            left: `${cardPos.x}px`,
            top: `${cardPos.y}px`,
          }}
          className="absolute z-25 w-[calc(100%-24px)] max-w-[320px] overflow-hidden rounded-2xl bg-[var(--paper-glass)] shadow-xl backdrop-blur-md sm:w-[248px]"
        >
          <input
            ref={attachPhotoInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddPhotosToPlace(activePhoto.id, e.target.files);
                e.target.value = "";
              }
            }}
          />

          <button
            type="button"
            onClick={() => attachPhotoInputRef.current?.click()}
            className="absolute top-2 left-2 z-10 inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--cinema-toast)] px-2 py-1 text-[10px] font-semibold text-[var(--on-accent)] opacity-90 hover:opacity-100"
            title="Thêm ảnh cho địa điểm này"
          >
            <ImagePlus className="h-3 w-3" />
            Ảnh
          </button>

          <button
            type="button"
            onClick={() => onSelectPhoto(null)}
            className="absolute top-2 right-2 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--cinema-toast)] text-[var(--on-accent)] opacity-85 hover:opacity-100"
            title="Đóng thẻ"
            aria-label="Đóng thẻ"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          {currentCardImage ? (
            <div className="relative h-28 w-full bg-[var(--paper-muted)]">
              <img
                src={currentCardImage}
                alt={activePhoto.placeName || activePhoto.fileName}
                className="h-full w-full object-cover"
              />
              {activeGallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex((i) => (i <= 0 ? activeGallery.length - 1 : i - 1))
                    }
                    className="absolute top-1/2 left-1.5 -translate-y-1/2 cursor-pointer rounded-full bg-[var(--cinema-toast)] p-1 text-[var(--on-accent)]"
                    aria-label="Ảnh trước"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex((i) => (i >= activeGallery.length - 1 ? 0 : i + 1))
                    }
                    className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded-full bg-[var(--cinema-toast)] p-1 text-[var(--on-accent)]"
                    aria-label="Ảnh sau"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <span className="absolute right-2 bottom-1.5 rounded-full bg-[var(--cinema-toast)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--on-accent)]">
                    {safeGalleryIdx + 1}/{activeGallery.length}
                  </span>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => attachPhotoInputRef.current?.click()}
              className="flex h-24 w-full cursor-pointer flex-col items-center justify-center gap-1 bg-[var(--paper-muted)] text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--line-soft)]"
            >
              <ImagePlus className="h-5 w-5 text-[var(--accent-pine)]" />
              <span>Thêm ảnh cho điểm này</span>
            </button>
          )}

          <div className="p-2.5">
            {activePhoto.placeName && (
              <p className="mb-1 truncate text-xs font-bold text-[var(--ink-primary)]">
                {activePhoto.placeName}
              </p>
            )}
            <div className="mb-1.5 flex items-center gap-1.5">
              <input
                id="map-card-group-name"
                name="groupName"
                type="text"
                value={activePhoto.groupName ?? "Chuyến đi chính"}
                onChange={(e) => onUpdateGroupName(activePhoto.id, e.target.value)}
                aria-label="Tên mục"
                title="Tên mục (chỉ các điểm cùng ngày và cùng mục mới nối nhau)"
                className="min-w-0 flex-1 rounded-md border border-[var(--line-soft)] bg-[var(--paper-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-pine)] focus:border-[var(--accent-pine)] focus:outline-none"
              />
              <span className="shrink-0 text-[10px] font-medium tabular-nums text-[var(--ink-muted)]">
                {formatDateDDMMYY(activePhoto.capturedAtMs)}
              </span>
            </div>
            <input
              id="map-card-caption"
              name="caption"
              type="text"
              value={activePhoto.caption ?? ""}
              placeholder="Thêm chú thích kỷ niệm…"
              onChange={(e) => onUpdateCaption(activePhoto.id, e.target.value)}
              className="w-full rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2 py-1 text-xs font-medium text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-pine)] focus:outline-none"
            />
            <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2 text-[11px] text-[var(--ink-secondary)]">
              <select
                id="map-card-category"
                name="category"
                value={activePhoto.category ?? "travel"}
                onChange={(e) =>
                  onUpdateCategory(activePhoto.id, e.target.value as PlaceCategory)
                }
                aria-label="Phân loại mục"
                className="shrink-0 cursor-pointer rounded-md border border-[var(--line-soft)] bg-[var(--paper-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] focus:outline-none"
              >
                {PLACE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <span className="min-w-0 truncate text-[var(--ink-muted)]">
                {activePhoto.provinceNew ?? "Đã ghim"}
              </span>
            </div>
          </div>
        </div>
      )}

      {mapError && (
        <div className="absolute top-16 left-1/2 z-30 -translate-x-1/2 rounded-xl bg-[var(--danger-bg)] px-4 py-2 text-xs font-medium text-[var(--danger)] shadow-md">
          {mapError}
        </div>
      )}

      {pinTargetLabel && (
        <div className="pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-[var(--cinema-toast)] px-4 py-2 text-xs font-medium text-[var(--on-accent)] shadow-lg">
          Chạm lên bản đồ để gắn vị trí cho:{" "}
          <span className="font-semibold text-amber-300">{pinTargetLabel}</span>
        </div>
      )}
    </div>
  );
}

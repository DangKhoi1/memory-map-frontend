"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Columns2,
  Download,
  ImagePlus,
  Layers,
  LocateFixed,
  MapPin,
  Mic,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Star,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  formatDateDDMMYY,
  formatDateTimeDDMMYY,
  getCategoryLabel,
  getGroupKey,
  PLACE_CATEGORIES,
  type MemoryPhoto,
  type PlaceCategory,
} from "@/lib/db";
import {
  resolvePlaceCoordinates,
  searchPlaceSuggestions,
  type PlaceSearchSuggestion,
} from "@/lib/vietmapSearch";
import { getCaptionSuggestions } from "@/lib/storyPrompts";
import { haversineDistanceKm } from "@/lib/tripAutomation";
import {
  isVoiceRecordingSupported,
  startVoiceRecording,
  type VoiceRecorderSession,
} from "@/lib/voiceRecorder";
import { fetchHistoricalWeather } from "@/lib/weather";
import { TailwindDropdown } from "@/components/ui/TailwindDropdown";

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
  onDeleteGalleryPhoto?: (photoId: string, galleryIndex: number) => void;
  onSetCoverPhoto?: (photoId: string, galleryIndex: number) => void;
  onUpdateWeather?: (photoId: string, weatherLabel: string) => void;
  onUpdateAudio?: (photoId: string, audioUrl: string | null) => void;
  allowAddPhotos?: boolean;
}

const ROUTE_SOURCE_ID = "journey-route-source";
const ROUTE_LAYER_ID = "journey-route-layer";
const HOME_ZONE_SOURCE_ID = "home-privacy-zone-source";
const HOME_ZONE_FILL_LAYER_ID = "home-privacy-zone-fill";
const HOME_ZONE_LINE_LAYER_ID = "home-privacy-zone-line";

const DEFAULT_MAP_MODE_KEY = "memory-map-default-mode";
const SETTINGS_EVENT = "memory-map-settings-change";

function subscribeDefaultMode(callback: () => void): () => void {
  window.addEventListener(SETTINGS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getDefaultModeSnapshot(): MapViewMode {
  const saved = window.localStorage.getItem(DEFAULT_MAP_MODE_KEY);
  return saved === "satellite" ? "satellite" : "street";
}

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
  onDeleteGalleryPhoto,
  onSetCoverPhoto,
  onUpdateWeather,
  onUpdateAudio,
  allowAddPhotos = true,
}: JourneyMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const attachPhotoInputRef = useRef<HTMLInputElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const searchMarkerRef = useRef<maplibregl.Marker | null>(null);
  const searchRootRef = useRef<HTMLDivElement>(null);
  const styleReadyRef = useRef(false);
  const lastFittedCountRef = useRef(0);

  const defaultMapMode = useSyncExternalStore(
    subscribeDefaultMode,
    getDefaultModeSnapshot,
    () => "street" as const
  );
  const [mapModeOverride, setMapModeOverride] = useState<MapViewMode | null>(null);
  const mapMode = mapModeOverride ?? defaultMapMode;
  const [mapError, setMapError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [galleryState, setGalleryState] = useState<{ photoId: string | null; index: number }>({
    photoId: null,
    index: 0,
  });
  const [detailOpenForId, setDetailOpenForId] = useState<string | null>(null);
  const [promptOpenForId, setPromptOpenForId] = useState<string | null>(null);
  const [compareForId, setCompareForId] = useState<string | null>(null);
  const [recordingForId, setRecordingForId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const voiceSessionRef = useRef<VoiceRecorderSession | null>(null);
  const voiceCancelledRef = useRef(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const [zoomView, setZoomView] = useState<{
    key: string;
    scale: number;
    x: number;
    y: number;
  }>({ key: "", scale: 1, x: 0, y: 0 });
  const panDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSearchSuggestion[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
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
  const mapModeRef = useRef<MapViewMode>(mapMode);
  const appliedModeRef = useRef<MapViewMode>(mapMode);

  useEffect(() => {
    onSelectRef.current = onSelectPhoto;
    onPickRef.current = onPickLocation;
    pinModeRef.current = Boolean(pinTargetLabel);
    photosRef.current = photos;
    activePhotoIdRef.current = activePhotoId;
    hideDupRef.current = hideDuplicates;
    homeRef.current = homeLocation;
    blurEnabledRef.current = privacyBlurEnabled;
    blurRadiusRef.current = blurRadiusKm;
    mapModeRef.current = mapMode;
  });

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
        paint: { "fill-color": "#1f5f5b", "fill-opacity": 0.14 },
      });
    }
    if (!map.getLayer(HOME_ZONE_LINE_LAYER_ID)) {
      map.addLayer({
        id: HOME_ZONE_LINE_LAYER_ID,
        type: "line",
        source: HOME_ZONE_SOURCE_ID,
        paint: { "line-color": "#1f5f5b", "line-width": 1.5, "line-dasharray": [3, 2] },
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
        paint: {
          "line-color": "#d9663b",
          "line-width": 2.75,
          "line-opacity": 0.9,
          "line-dasharray": [2.4, 1.8],
        },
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
        y: 136,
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
    const initialMode = getDefaultModeSnapshot();
    appliedModeRef.current = initialMode;
    let fellBack = !vietmapKey;

    const map = new maplibregl.Map({
      container,
      style: buildMapStyle(initialMode, vietmapKey),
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
        map.setStyle(buildMapStyle(mapModeRef.current));
      }
    });

    map.on("load", () => {
      styleReadyRef.current = true;
      setMapError(null);
      if (appliedModeRef.current !== mapModeRef.current) {
        appliedModeRef.current = mapModeRef.current;
        styleReadyRef.current = false;
        map.setStyle(buildMapStyle(mapModeRef.current, fellBack ? undefined : vietmapKey));
        return;
      }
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

    const markers = markersRef.current;

    return () => {
      resizeObserver.disconnect();
      markers.forEach((marker) => marker.remove());
      markers.clear();
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      searchMarkerRef.current?.remove();
      searchMarkerRef.current = null;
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
    const map = mapRef.current;
    if (!map || !styleReadyRef.current || appliedModeRef.current === mapMode) return;
    const vietmapKey = process.env.NEXT_PUBLIC_VIETMAP_API_KEY?.trim();
    appliedModeRef.current = mapMode;
    styleReadyRef.current = false;
    map.setStyle(buildMapStyle(mapMode, vietmapKey));
  }, [mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pinTargetLabel ? "crosshair" : "";
  }, [pinTargetLabel]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    syncOverlayLayers(map);
  }, [homeLocation, privacyBlurEnabled, blurRadiusKm, syncOverlayLayers]);

  // Dừng ghi âm an toàn khi đóng modal, đổi ảnh hoặc unmount component
  useEffect(() => {
    const isActiveMatch =
      recordingForId !== null &&
      detailOpenForId === recordingForId &&
      activePhotoId === recordingForId;
    if (recordingForId !== null && !isActiveMatch && voiceSessionRef.current) {
      voiceCancelledRef.current = true;
      const session = voiceSessionRef.current;
      voiceSessionRef.current = null;
      void session.stop().finally(() => {
        setRecordingForId(null);
      });
    }
  }, [activePhotoId, detailOpenForId, recordingForId]);

  useEffect(() => {
    return () => {
      if (voiceSessionRef.current) {
        voiceCancelledRef.current = true;
        const session = voiceSessionRef.current;
        voiceSessionRef.current = null;
        void session.stop();
      }
    };
  }, []);

  useEffect(() => {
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

    const nextIds = new Set(geoPhotos.map((p) => p.id));
    for (const [id, marker] of markersRef.current.entries()) {
      if (!nextIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    geoPhotos.forEach((photo, idx) => {
      const isActive = photo.id === activePhotoId;
      const existing = markersRef.current.get(photo.id);
      if (existing) {
        const el = existing.getElement();
        el.className = isActive ? "memory-marker is-active" : "memory-marker";
        el.title = `${idx + 1}. ${photo.placeName || photo.fileName}`;
        el.dataset.category = photo.category ?? "travel";
        existing.setLngLat([photo.longitude, photo.latitude]);
        return;
      }

      const el = document.createElement("button");
      el.type = "button";
      el.title = `${idx + 1}. ${photo.placeName || photo.fileName}`;
      el.dataset.category = photo.category ?? "travel";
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
        onSelectRef.current(activePhotoIdRef.current === photo.id ? null : photo.id);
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
    const map = mapRef.current;
    if (!map || !activePhotoId) return;
    const target = photos.find((p) => p.id === activePhotoId);
    if (!target || target.latitude === null || target.longitude === null) return;

    map.flyTo({
      center: [target.longitude, target.latitude],
      zoom: Math.max(map.getZoom(), 12.5),
      duration: 600,
    });
    updateAnchoredCardPosition();
  }, [activePhotoId, photos, updateAnchoredCardPosition]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const center = mapRef.current?.getCenter();
        const focus = center ? { lat: center.lat, lng: center.lng } : undefined;
        const list = await searchPlaceSuggestions(trimmed, focus, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(list);
          setSearchOpen(true);
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          setSuggestions([]);
          setSearchError("Không thể tìm kiếm địa điểm lúc này.");
          setSearchOpen(true);
        }
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  useEffect(() => {
    if (!searchOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (searchRootRef.current && !searchRootRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [searchOpen]);

  const handleSelectSuggestion = useCallback(async (item: PlaceSearchSuggestion) => {
    setSearchOpen(false);
    setSearchQuery(item.name);
    setSearchLoading(true);
    try {
      const coords = await resolvePlaceCoordinates(item);
      if (!coords) {
        setMapError("Không lấy được tọa độ cho địa điểm này.");
        return;
      }

      const map = mapRef.current;
      if (map) {
        if (!searchMarkerRef.current) {
          const pin = document.createElement("div");
          pin.className = "search-location-pin";
          pin.title = coords.label;
          pin.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 30" width="34" height="42" aria-hidden="true"><path d="M12 1C5.925 1 1 5.925 1 12c0 7.75 9.65 16.05 10.06 16.4a1.45 1.45 0 0 0 1.88 0C13.35 28.05 23 19.75 23 12c0-6.075-4.925-11-11-11Z" fill="#d97706" stroke="#ffffff" stroke-width="2"/><circle cx="12" cy="11.5" r="4" fill="#ffffff"/></svg>`;
          searchMarkerRef.current = new maplibregl.Marker({ element: pin, anchor: "bottom" })
            .setLngLat([coords.lng, coords.lat])
            .addTo(map);
        } else {
          searchMarkerRef.current.getElement().title = coords.label;
          searchMarkerRef.current.setLngLat([coords.lng, coords.lat]);
        }

        map.flyTo({
          center: [coords.lng, coords.lat],
          zoom: 15,
          duration: 700,
        });
      }

      if (pinModeRef.current) {
        onPickRef.current(coords.lat, coords.lng);
      }
    } catch {
      setMapError("Không thể tìm tọa độ địa điểm. Vui lòng thử lại.");
    } finally {
      setSearchLoading(false);
    }
  }, []);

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
  const galleryIndex = galleryState.photoId === activePhotoId ? galleryState.index : 0;
  const safeGalleryIdx =
    activeGallery.length > 0 ? Math.min(galleryIndex, activeGallery.length - 1) : 0;
  const currentCardImage = activeGallery[safeGalleryIdx] ?? null;
  const isDetailOpen = Boolean(
    activePhoto &&
    currentCardImage &&
    detailOpenForId === activePhoto.id &&
    !pinTargetLabel
  );

  const nearbyComparePhoto =
    activePhoto && activePhoto.latitude !== null && activePhoto.longitude !== null
      ? photos.find((p) => {
        if (p.id === activePhoto.id || p.isDuplicate) return false;
        if (p.latitude === null || p.longitude === null) return false;
        if (!p.storyUrl && !p.thumbnailUrl) return false;
        const dist = haversineDistanceKm(
          activePhoto.latitude!,
          activePhoto.longitude!,
          p.latitude,
          p.longitude
        );
        const dayDiff = Math.abs(p.capturedAtMs - activePhoto.capturedAtMs) / (1000 * 60 * 60 * 24);
        return dist <= 0.15 && dayDiff >= 1;
      }) ?? null
      : null;

  const isComparing = Boolean(
    isDetailOpen && activePhoto && nearbyComparePhoto && compareForId === activePhoto.id
  );

  useEffect(() => {
    if (
      !activePhoto ||
      activePhoto.weatherLabel ||
      activePhoto.latitude === null ||
      activePhoto.longitude === null ||
      !onUpdateWeather
    ) {
      return;
    }
    let cancelled = false;
    void fetchHistoricalWeather(
      activePhoto.latitude,
      activePhoto.longitude,
      activePhoto.capturedAtMs
    ).then((label) => {
      if (!cancelled && label) {
        onUpdateWeather(activePhoto.id, label);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activePhoto, onUpdateWeather]);
  const currentZoomKey = `${detailOpenForId ?? ""}::${safeGalleryIdx}`;
  const activeZoom =
    zoomView.key === currentZoomKey ? zoomView : { key: currentZoomKey, scale: 1, x: 0, y: 0 };

  const applyZoomScale = useCallback(
    (nextScale: number) => {
      const clamped = Math.min(4, Math.max(1, Math.round(nextScale * 100) / 100));
      setZoomView((prev) => {
        const base = prev.key === currentZoomKey ? prev : { key: currentZoomKey, scale: 1, x: 0, y: 0 };
        return {
          key: currentZoomKey,
          scale: clamped,
          x: clamped === 1 ? 0 : base.x,
          y: clamped === 1 ? 0 : base.y,
        };
      });
    },
    [currentZoomKey]
  );

  useEffect(() => {
    if (!isDetailOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDetailOpenForId(null);
      } else if (e.key === "ArrowLeft" && activeGallery.length > 1) {
        setGalleryState({
          photoId: activePhotoId,
          index: safeGalleryIdx <= 0 ? activeGallery.length - 1 : safeGalleryIdx - 1,
        });
      } else if (e.key === "ArrowRight" && activeGallery.length > 1) {
        setGalleryState({
          photoId: activePhotoId,
          index: safeGalleryIdx >= activeGallery.length - 1 ? 0 : safeGalleryIdx + 1,
        });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDetailOpen, activeGallery.length, activePhotoId, safeGalleryIdx]);

  async function handleDownloadCurrentImage() {
    if (!activePhoto || !currentCardImage) return;
    const rawBase = (activePhoto.fileName || activePhoto.placeName || "memory-photo").trim();
    const hasExt = /\.[a-z0-9]{2,5}$/i.test(rawBase);
    const stem = hasExt ? rawBase.replace(/\.[^.]+$/, "") : rawBase;
    const ext = hasExt ? rawBase.slice(rawBase.lastIndexOf(".")) : ".jpg";
    const suffix = activeGallery.length > 1 ? `-${safeGalleryIdx + 1}` : "";
    const fileName = `${stem}${suffix}${ext}`;

    const triggerDownload = (href: string) => {
      const a = document.createElement("a");
      a.href = href;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };

    if (currentCardImage.startsWith("blob:")) {
      triggerDownload(currentCardImage);
      return;
    }

    try {
      const res = await fetch(currentCardImage);
      if (!res.ok) throw new Error("fetch_failed");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      triggerDownload(objectUrl);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch {
      triggerDownload(currentCardImage);
    }
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--map-canvas)]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Nút chuyển qua lại giữa Bản đồ bình thường và Bản đồ thực (Vệ tinh) */}
      <div className="absolute top-3 left-3 z-20 inline-flex items-center gap-1 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-1 shadow-md sm:top-4 sm:left-4">
        <Layers className="ml-2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
        <button
          type="button"
          onClick={() => setMapModeOverride("street")}
          className={`cursor-pointer rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors sm:px-2.5 sm:py-1 sm:text-xs ${mapMode === "street"
            ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
            : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
            }`}
        >
          Bản đồ
        </button>
        <button
          type="button"
          onClick={() => setMapModeOverride("satellite")}
          className={`cursor-pointer rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors sm:px-2.5 sm:py-1 sm:text-xs ${mapMode === "satellite"
            ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
            : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
            }`}
        >
          Vệ tinh
        </button>
      </div>

      {/* Thanh tìm kiếm địa điểm (VietMap API v4) */}
      <div
        ref={searchRootRef}
        className="absolute top-[54px] right-12 left-3 z-25 sm:top-4 sm:right-auto sm:left-1/2 sm:w-[270px] sm:-translate-x-1/2 md:w-[320px]"
      >
        <div className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-2.5 shadow-md focus-within:border-[var(--accent-pine)]">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
          <input
            id="map-place-search"
            name="placeSearch"
            type="text"
            value={searchQuery}
            onFocus={() => {
              if (suggestions.length > 0) setSearchOpen(true);
            }}
            onChange={(e) => {
              const next = e.target.value;
              setSearchQuery(next);
              setSearchError(null);
              if (next.trim().length < 2) {
                setSuggestions([]);
                setSearchOpen(false);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && suggestions.length > 0) {
                e.preventDefault();
                void handleSelectSuggestion(suggestions[0]);
              } else if (e.key === "Escape") {
                setSearchOpen(false);
              }
            }}
            placeholder={
              pinTargetLabel ? `Tìm để gắn: ${pinTargetLabel}` : "Tìm địa điểm trên bản đồ…"
            }
            aria-label="Tìm địa điểm trên bản đồ"
            className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          {searchLoading && (
            <span className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-[var(--accent-pine)] border-t-transparent" />
          )}
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSuggestions([]);
                setSearchOpen(false);
                searchMarkerRef.current?.remove();
                searchMarkerRef.current = null;
              }}
              aria-label="Xóa tìm kiếm"
              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {searchOpen && (
          <ul
            role="listbox"
            aria-label="Gợi ý địa điểm"
            className="mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-1 shadow-xl"
          >
            {searchError ? (
              <li className="px-3 py-2 text-xs text-[var(--danger)]">{searchError}</li>
            ) : suggestions.length === 0 ? (
              <li className="px-3 py-2 text-xs text-[var(--ink-muted)]">
                Không tìm thấy địa điểm phù hợp.
              </li>
            ) : (
              suggestions.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void handleSelectSuggestion(item)}
                    className="flex w-full cursor-pointer items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[var(--paper-muted)]"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                        {item.name}
                      </p>
                      {item.address && (
                        <p className="truncate text-[11px] text-[var(--ink-muted)]">
                          {item.address}
                        </p>
                      )}
                    </div>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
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
      {activePhoto &&
        activePhoto.latitude !== null &&
        activePhoto.longitude !== null &&
        cardPos &&
        !pinTargetLabel && (
          <div
            style={{
              left: `${cardPos.x}px`,
              top: `${cardPos.y}px`,
            }}
            className="ui-pop-in absolute z-25 w-[calc(100%-24px)] max-w-[320px] rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] shadow-xl sm:w-[248px]"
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

            {allowAddPhotos && (
              <button
                type="button"
                onClick={() => attachPhotoInputRef.current?.click()}
                className="absolute top-2 left-2 z-20 inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--cinema-toast)] px-2.5 py-1.5 text-xs font-semibold text-[var(--on-accent)] opacity-90 hover:opacity-100 sm:px-2 sm:py-1 sm:text-[10px]"
                title="Thêm ảnh cho địa điểm này"
              >
                <ImagePlus className="h-3 w-3" />
                Ảnh
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectPhoto(null)}
              className="absolute top-2 right-2 z-20 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--cinema-toast)] text-[var(--on-accent)] opacity-85 hover:opacity-100"
              title="Đóng thẻ"
              aria-label="Đóng thẻ"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            {currentCardImage ? (
              <div className="relative h-32 w-full overflow-hidden rounded-t-2xl bg-[var(--cinema-surface)]">
                <button
                  type="button"
                  onClick={() => setDetailOpenForId(activePhoto.id)}
                  className="relative block h-full w-full cursor-zoom-in focus-visible:outline-none"
                  title="Bấm để xem chi tiết ảnh"
                  aria-label="Xem chi tiết ảnh"
                >
                  <img
                    src={currentCardImage}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-md"
                  />
                  <img
                    src={currentCardImage}
                    alt={activePhoto.placeName || activePhoto.fileName}
                    className="relative h-full w-full object-contain transition-transform duration-200 hover:scale-[1.02]"
                  />
                </button>
                {activeGallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setGalleryState({
                          photoId: activePhotoId,
                          index: safeGalleryIdx <= 0 ? activeGallery.length - 1 : safeGalleryIdx - 1,
                        })
                      }
                      className="absolute top-1/2 left-1.5 z-20 -translate-y-1/2 cursor-pointer rounded-full bg-[var(--cinema-toast)] p-1 text-[var(--on-accent)]"
                      aria-label="Ảnh trước"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setGalleryState({
                          photoId: activePhotoId,
                          index: safeGalleryIdx >= activeGallery.length - 1 ? 0 : safeGalleryIdx + 1,
                        })
                      }
                      className="absolute top-1/2 right-1.5 z-20 -translate-y-1/2 cursor-pointer rounded-full bg-[var(--cinema-toast)] p-1 text-[var(--on-accent)]"
                      aria-label="Ảnh sau"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <span className="absolute right-2 bottom-1.5 z-20 rounded-full bg-[var(--cinema-toast)] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--on-accent)]">
                      {safeGalleryIdx + 1}/{activeGallery.length}
                    </span>
                  </>
                )}
              </div>
            ) : allowAddPhotos ? (
              <button
                type="button"
                onClick={() => attachPhotoInputRef.current?.click()}
                className="flex h-24 w-full cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-t-2xl bg-[var(--paper-muted)] text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--line-soft)] sm:text-xs"
              >
                <ImagePlus className="h-5 w-5 text-[var(--accent-pine)]" />
                <span>Thêm ảnh cho điểm này</span>
              </button>
            ) : null}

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
              <div className="flex items-center gap-1">
                <input
                  id="map-card-caption"
                  name="caption"
                  type="text"
                  value={activePhoto.caption ?? ""}
                  placeholder="Thêm chú thích kỷ niệm…"
                  onChange={(e) => onUpdateCaption(activePhoto.id, e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2 py-1 text-xs font-medium text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-pine)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPromptOpenForId((prev) => (prev === activePhoto.id ? null : activePhoto.id))
                  }
                  title="Gợi ý câu nhật ký"
                  aria-label="Gợi ý câu nhật ký"
                  className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${promptOpenForId === activePhoto.id
                    ? "border-[var(--accent-amber)] bg-[var(--accent-amber-bg)] text-[var(--accent-amber)]"
                    : "border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--accent-amber)] hover:bg-[var(--paper-muted)]"
                    }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </button>
              </div>
              {promptOpenForId === activePhoto.id && (
                <div className="mt-1.5 flex flex-col gap-1 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] p-1.5">
                  {getCaptionSuggestions({
                    placeName: activePhoto.placeName,
                    category: activePhoto.category,
                    capturedAtMs: activePhoto.capturedAtMs,
                    provinceNew: activePhoto.provinceNew,
                    weatherLabel: activePhoto.weatherLabel,
                  }).map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        onUpdateCaption(activePhoto.id, suggestion);
                        setPromptOpenForId(null);
                      }}
                      className="cursor-pointer rounded-md px-1.5 py-1 text-left text-[11px] leading-snug text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2 text-[11px] text-[var(--ink-secondary)]">
                <TailwindDropdown
                  id="map-card-category"
                  compact
                  menuDirection="up"
                  ariaLabel="Phân loại mục"
                  value={activePhoto.category ?? "travel"}
                  options={PLACE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
                  onChange={(val) => onUpdateCategory(activePhoto.id, val as PlaceCategory)}
                  className="w-[116px] shrink-0"
                />
                <span className="min-w-0 truncate text-[var(--ink-muted)]">
                  {activePhoto.provinceNew ?? "Đã ghim"}
                </span>
              </div>
              {activePhoto.weatherLabel && (
                <div className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-[var(--accent-amber-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-amber)]">
                  <CloudSun className="h-3.5 w-3.5 shrink-0" />
                  <span>{activePhoto.weatherLabel}</span>
                </div>
              )}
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

      {isDetailOpen && activePhoto && currentCardImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="photo-detail-title"
          onClick={() => setDetailOpenForId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ui-pop-in flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] shadow-2xl"
          >
            <div
              onWheel={(e) => {
                if (isComparing) return;
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.25 : -0.25;
                applyZoomScale(activeZoom.scale + delta);
              }}
              onDoubleClick={() => {
                if (!isComparing) applyZoomScale(activeZoom.scale > 1 ? 1 : 2);
              }}
              onPointerDown={(e) => {
                if (isComparing || activeZoom.scale <= 1 || e.button !== 0) return;
                if ((e.target as HTMLElement).closest("button")) return;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore if pointer capture is unsupported
                }
                panDragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  originX: activeZoom.x,
                  originY: activeZoom.y,
                };
              }}
              onPointerMove={(e) => {
                if (!panDragRef.current.active || pinchStartRef.current) return;
                const dx = e.clientX - panDragRef.current.startX;
                const dy = e.clientY - panDragRef.current.startY;
                setZoomView({
                  key: currentZoomKey,
                  scale: activeZoom.scale,
                  x: panDragRef.current.originX + dx,
                  y: panDragRef.current.originY + dy,
                });
              }}
              onPointerUp={(e) => {
                panDragRef.current.active = false;
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
              }}
              onPointerCancel={(e) => {
                panDragRef.current.active = false;
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
              }}
              onTouchStart={(e) => {
                if (!isComparing && e.touches.length === 2) {
                  panDragRef.current.active = false;
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  pinchStartRef.current = {
                    dist: Math.hypot(dx, dy),
                    scale: activeZoom.scale,
                  };
                }
              }}
              onTouchMove={(e) => {
                if (!isComparing && e.touches.length === 2 && pinchStartRef.current) {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  const dist = Math.hypot(dx, dy);
                  if (pinchStartRef.current.dist > 0) {
                    applyZoomScale(
                      pinchStartRef.current.scale * (dist / pinchStartRef.current.dist)
                    );
                  }
                }
              }}
              onTouchEnd={(e) => {
                if (e.touches.length < 2) {
                  pinchStartRef.current = null;
                }
              }}
              className={`relative flex min-h-[220px] flex-1 touch-none items-center justify-center overflow-hidden bg-[var(--cinema-surface)] select-none ${isComparing
                ? "cursor-ew-resize"
                : activeZoom.scale > 1
                  ? "cursor-grab active:cursor-grabbing"
                  : "cursor-zoom-in"
                }`}
            >
              {isComparing && nearbyComparePhoto ? (
                (() => {
                  const earlier =
                    nearbyComparePhoto.capturedAtMs <= activePhoto.capturedAtMs
                      ? nearbyComparePhoto
                      : activePhoto;
                  const later = earlier.id === activePhoto.id ? nearbyComparePhoto : activePhoto;
                  const earlierSrc = earlier.storyUrl ?? earlier.thumbnailUrl!;
                  const laterSrc = later.storyUrl ?? later.thumbnailUrl!;
                  return (
                    <div className="relative flex h-[60dvh] w-full items-center justify-center">
                      <img
                        src={laterSrc}
                        alt={`Nay (${formatDateDDMMYY(later.capturedAtMs)})`}
                        draggable={false}
                        className="max-h-full w-full object-contain"
                      />
                      <div
                        className="absolute inset-0 flex items-center justify-center"
                        style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                      >
                        <img
                          src={earlierSrc}
                          alt={`Xưa (${formatDateDDMMYY(earlier.capturedAtMs)})`}
                          draggable={false}
                          className="max-h-full w-full object-contain"
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.7)]"
                        style={{ left: `${compareSplit}%` }}
                      />
                      <span className="absolute bottom-14 left-3 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 tabular-nums">
                        Xưa · {formatDateDDMMYY(earlier.capturedAtMs)}
                      </span>
                      <span className="absolute right-3 bottom-14 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                        Nay · {formatDateDDMMYY(later.capturedAtMs)}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={compareSplit}
                        onChange={(e) => setCompareSplit(Number(e.target.value))}
                        aria-label="Kéo so sánh Xưa và Nay"
                        className="absolute right-4 bottom-3 left-4 z-20 accent-[var(--accent-amber)]"
                      />
                    </div>
                  );
                })()
              ) : (
                <>
                  <img
                    src={currentCardImage}
                    alt={activePhoto.placeName || activePhoto.fileName}
                    draggable={false}
                    style={{
                      transform: `translate3d(${activeZoom.x}px, ${activeZoom.y}px, 0) scale(${activeZoom.scale})`,
                    }}
                    className={`relative z-0 max-h-[65dvh] w-full object-contain ${
                      activeZoom.scale > 1 ? "" : "transition-transform duration-150 ease-out"
                    }`}
                  />

                  {/* Cụm nút phóng to / thu nhỏ / đặt lại */}
                  <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-full bg-[var(--cinema-toast)] px-2 py-1 text-xs font-semibold text-[var(--on-accent)]">
                    <button
                      type="button"
                      disabled={activeZoom.scale <= 1}
                      onClick={() => applyZoomScale(activeZoom.scale - 0.5)}
                      aria-label="Thu nhỏ ảnh"
                      title="Thu nhỏ"
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-35"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[38px] text-center text-[11px] tabular-nums">
                      {Math.round(activeZoom.scale * 100)}%
                    </span>
                    <button
                      type="button"
                      disabled={activeZoom.scale >= 4}
                      onClick={() => applyZoomScale(activeZoom.scale + 0.5)}
                      aria-label="Phóng to ảnh"
                      title="Phóng to"
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-35"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    {activeZoom.scale > 1 && (
                      <button
                        type="button"
                        onClick={() => applyZoomScale(1)}
                        aria-label="Đặt lại kích thước gốc"
                        title="Về 100%"
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white/15"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-10 h-20 bg-gradient-to-b from-black/55 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-black/45 to-transparent"
              />

              <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2 pr-14">
                <button
                  type="button"
                  onClick={() => void handleDownloadCurrentImage()}
                  aria-label="Lưu ảnh về máy"
                  title="Lưu ảnh về máy"
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--cinema-toast)] px-3.5 text-sm font-semibold text-[var(--on-accent)] opacity-90 hover:opacity-100 sm:h-8 sm:px-3 sm:text-xs"
                >
                  <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  Lưu ảnh
                </button>
                {allowAddPhotos && (
                  <button
                    type="button"
                    onClick={() => attachPhotoInputRef.current?.click()}
                    aria-label="Thêm nhiều ảnh cho điểm này"
                    title="Thêm nhiều ảnh cho điểm này"
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--cinema-toast)] px-3.5 text-sm font-semibold text-[var(--on-accent)] opacity-90 hover:opacity-100 sm:h-8 sm:px-3 sm:text-xs"
                  >
                    <ImagePlus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    Thêm ảnh
                  </button>
                )}
                {activeGallery.length > 1 && safeGalleryIdx > 0 && onSetCoverPhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetCoverPhoto(activePhoto.id, safeGalleryIdx);
                      setGalleryState({ photoId: activePhotoId, index: 0 });
                    }}
                    aria-label="Đặt làm ảnh bìa"
                    title="Đặt làm ảnh bìa"
                    className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full bg-[var(--cinema-toast)] px-3 text-sm font-semibold text-amber-300 opacity-90 hover:opacity-100 sm:h-8 sm:px-2.5 sm:text-xs"
                  >
                    <Star className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    <span className="hidden sm:inline">Ảnh bìa</span>
                  </button>
                )}
                {activeGallery.length > 1 && onDeleteGalleryPhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteGalleryPhoto(activePhoto.id, safeGalleryIdx);
                      setGalleryState({
                        photoId: activePhotoId,
                        index: Math.max(0, safeGalleryIdx - 1),
                      });
                    }}
                    aria-label="Xóa ảnh này khỏi điểm"
                    title="Xóa ảnh này"
                    className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full bg-[var(--danger)] px-3 text-sm font-semibold text-[var(--on-accent)] opacity-90 hover:opacity-100 sm:h-8 sm:px-2.5 sm:text-xs"
                  >
                    <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    <span className="hidden sm:inline">Xóa ảnh</span>
                  </button>
                )}
                {nearbyComparePhoto && (
                  <button
                    type="button"
                    onClick={() =>
                      setCompareForId((prev) => (prev === activePhoto.id ? null : activePhoto.id))
                    }
                    aria-label="So sánh Xưa và Nay"
                    title="So sánh 2 ảnh cùng vị trí"
                    className={`inline-flex h-9 cursor-pointer items-center gap-1 rounded-full px-3 text-sm font-semibold opacity-90 hover:opacity-100 sm:h-8 sm:px-2.5 sm:text-xs ${isComparing
                      ? "bg-[var(--accent-amber)] text-[var(--on-accent)]"
                      : "bg-[var(--cinema-toast)] text-amber-300"
                      }`}
                  >
                    <Columns2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    <span className="hidden sm:inline">Xưa &amp; Nay</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setDetailOpenForId(null)}
                aria-label="Đóng chi tiết ảnh"
                title="Đóng (Esc)"
                className="absolute top-3 right-3 z-30 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/75 text-white shadow-lg transition hover:bg-black/90 sm:h-8 sm:w-8"
              >
                <X className="h-4 w-4" />
              </button>

              {activeGallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryState({
                        photoId: activePhotoId,
                        index: safeGalleryIdx <= 0 ? activeGallery.length - 1 : safeGalleryIdx - 1,
                      })
                    }
                    aria-label="Ảnh trước"
                    className="absolute top-1/2 left-3 z-20 -translate-y-1/2 cursor-pointer rounded-full bg-[var(--cinema-toast)] p-2 text-[var(--on-accent)] opacity-90 hover:opacity-100"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryState({
                        photoId: activePhotoId,
                        index: safeGalleryIdx >= activeGallery.length - 1 ? 0 : safeGalleryIdx + 1,
                      })
                    }
                    aria-label="Ảnh sau"
                    className="absolute top-1/2 right-3 z-20 -translate-y-1/2 cursor-pointer rounded-full bg-[var(--cinema-toast)] p-2 text-[var(--on-accent)] opacity-90 hover:opacity-100"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="absolute right-3 bottom-3 z-20 rounded-full bg-[var(--cinema-toast)] px-2.5 py-1 text-xs font-semibold tabular-nums text-[var(--on-accent)]">
                    {safeGalleryIdx + 1}/{activeGallery.length}
                  </span>
                </>
              )}
            </div>

            <div className="border-t border-[var(--line-soft)] bg-[var(--paper-card)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="photo-detail-title"
                  className="truncate text-sm font-bold text-[var(--ink-primary)] sm:text-base"
                >
                  {activePhoto.placeName || activePhoto.fileName}
                </h2>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-[var(--accent-pine-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-pine)]">
                    {getCategoryLabel(activePhoto.category)}
                  </span>
                  <span className="rounded-full bg-[var(--paper-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                    {activePhoto.groupName ?? "Chuyến đi chính"}
                  </span>
                </div>
              </div>

              {activePhoto.caption?.trim() && (
                <p className="mt-2 text-xs leading-relaxed text-[var(--ink-primary)] sm:text-sm">
                  {activePhoto.caption}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--ink-muted)] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                  {formatDateTimeDDMMYY(activePhoto.capturedAtMs)}
                </span>
                {activePhoto.provinceNew && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                    {activePhoto.provinceNew}
                    {activePhoto.provinceOld && activePhoto.provinceOld !== activePhoto.provinceNew
                      ? ` (${activePhoto.provinceOld})`
                      : ""}
                  </span>
                )}
                {activePhoto.latitude !== null && activePhoto.longitude !== null && (
                  <span>
                    {activePhoto.latitude.toFixed(5)}, {activePhoto.longitude.toFixed(5)}
                  </span>
                )}
                {activePhoto.weatherLabel && (
                  <span className="inline-flex items-center gap-1 text-[var(--accent-amber)]">
                    <CloudSun className="h-3.5 w-3.5" />
                    {activePhoto.weatherLabel}
                  </span>
                )}
                {activePhoto.camera && (
                  <span className="inline-flex items-center gap-1">
                    <Camera className="h-3.5 w-3.5" />
                    {activePhoto.camera}
                  </span>
                )}
              </div>

              {onUpdateAudio && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--line-soft)] pt-3">
                  {activePhoto.audioUrl ? (
                    <>
                      <audio
                        controls
                        src={activePhoto.audioUrl}
                        className="h-9 max-w-full flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => onUpdateAudio(activePhoto.id, null)}
                        className="cursor-pointer rounded-lg bg-[var(--danger-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--danger)]"
                      >
                        Xóa ghi âm
                      </button>
                    </>
                  ) : isVoiceRecordingSupported() ? (
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceError(null);
                        if (recordingForId === activePhoto.id && voiceSessionRef.current) {
                          voiceCancelledRef.current = false;
                          const targetPhotoId = activePhoto.id;
                          void voiceSessionRef.current.stop().then((dataUrl) => {
                            voiceSessionRef.current = null;
                            setRecordingForId(null);
                            if (dataUrl && !voiceCancelledRef.current) {
                              onUpdateAudio(targetPhotoId, dataUrl);
                            }
                          });
                        } else {
                          voiceCancelledRef.current = false;
                          const targetPhotoId = activePhoto.id;
                          void startVoiceRecording(30_000)
                            .then((session) => {
                              if (voiceCancelledRef.current) {
                                void session.stop();
                                return;
                              }
                              voiceSessionRef.current = session;
                              setRecordingForId(targetPhotoId);
                            })
                            .catch(() => {
                              setVoiceError("Không mở được micro để ghi âm.");
                            });
                        }
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                        recordingForId === activePhoto.id
                          ? "bg-[var(--danger)] text-[var(--on-accent)]"
                          : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                      }`}
                    >
                      {recordingForId === activePhoto.id ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" />
                          Dừng ghi âm (tối đa 30s)
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5 text-[var(--accent-terracotta,#d9663b)]" />
                          Ghi âm kỷ niệm (≤ 30s)
                        </>
                      )}
                    </button>
                  ) : null}
                  {voiceError && (
                    <span className="text-xs text-[var(--danger)]">{voiceError}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

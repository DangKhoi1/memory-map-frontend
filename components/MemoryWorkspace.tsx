"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  ChevronDown,
  ChevronUp,
  Film,
  FolderOpen,
  ImagePlus,
  MapPin,
  MapPinOff,
  MapPinPlus,
  MoreHorizontal,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  Settings,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  assignLocationToDay,
  assignLocationToPhoto,
  clearTripPhotos,
  createManualPlace,
  createTrip,
  DEFAULT_TRIP_SETTINGS,
  deletePhotoById,
  formatDateDDMMYY,
  getPhotosByTripId,
  getTripById,
  renameGroupInDay,
  savePhotosBatch,
  swapPhotoOrder,
  toIsoDate,
  tripRecordToSettings,
  updatePhotoFields,
  updateTripRecord,
  type MemoryPhoto,
  type PlaceCategory,
  type TripSettings,
} from "@/lib/db";
import { parsePhotoForMemoryMap } from "@/lib/exifReader";
import { lookupVietnamProvince } from "@/lib/provinces";
import { createSampleDalatTrip } from "@/lib/sampleTrip";
import { runJourneyAutomation } from "@/lib/tripAutomation";
import { JourneyMap } from "./JourneyMap";
import { NewPlaceModal } from "./NewPlaceModal";
import { ShareExportPanel } from "./ShareExportPanel";
import { StoryPlayer } from "./StoryPlayer";
import { TailwindDatePicker } from "./TailwindDatePicker";
import { ThemeToggle } from "./ThemeToggle";

type PinTarget =
  | { type: "photo"; photoId: string; label: string }
  | { type: "day"; dayKey: string; label: string }
  | {
      type: "new-place";
      label: string;
      presetDateIso?: string;
      presetGroupName?: string;
      dayDisplay?: string;
    };

export function MemoryWorkspace({ tripId }: { tripId: string }) {
  const [photos, setPhotos] = useState<MemoryPhoto[]>([]);
  const [settings, setSettings] = useState<TripSettings>({
    ...DEFAULT_TRIP_SETTINGS,
    id: tripId,
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [pendingNewPlace, setPendingNewPlace] = useState<{
    lat: number;
    lng: number;
    presetDateIso?: string;
    presetGroupName?: string;
    dayDisplay?: string;
  } | null>(null);
  const [editingGroupKey, setEditingGroupKey] = useState<string | null>(null);
  const [editingGroupDraft, setEditingGroupDraft] = useState("");
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [pinTarget, setPinTarget] = useState<PinTarget | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [sheetState, setSheetState] = useState<"collapsed" | "half" | "full">("half");
  const [storyModeOpen, setStoryModeOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [itemMenuPhotoId, setItemMenuPhotoId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const titleSaveTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (titleSaveTimerRef.current !== null) window.clearTimeout(titleSaveTimerRef.current);
    };
  }, []);

  const refreshFromDb = useCallback(
    async (preferredActiveId?: string | null) => {
      let trip = await getTripById(tripId);
      if (!trip) {
        trip = await createTrip(`Hành trình ${formatDateDDMMYY(Date.now())}`, tripId);
      }
      const tripPhotos = await getPhotosByTripId(tripId);
      setPhotos(tripPhotos);
      setSettings(tripRecordToSettings(trip));
      setActivePhotoId((prev) => {
        if (preferredActiveId !== undefined) return preferredActiveId;
        if (prev && tripPhotos.some((p) => p.id === prev)) return prev;
        return null;
      });
    },
    [tripId]
  );

  useEffect(() => {
    let cancelled = false;
    async function init() {
      let trip = await getTripById(tripId);
      if (!trip) {
        trip = await createTrip(`Hành trình ${formatDateDDMMYY(Date.now())}`, tripId);
      }
      const tripPhotos = await getPhotosByTripId(tripId);
      if (cancelled) return;
      setPhotos(tripPhotos);
      setSettings(tripRecordToSettings(trip));
      setIsLoaded(true);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  const organizeAndPersist = useCallback(
    async (targetPhotos: MemoryPhoto[]) => {
      if (targetPhotos.length === 0) return;
      const result = runJourneyAutomation(targetPhotos);
      await savePhotosBatch(result.updatedPhotos);
      if (result.detectedHome) {
        await updateTripRecord(tripId, {
          homeLat: result.detectedHome.lat,
          homeLng: result.detectedHome.lng,
        });
      }
      return result;
    },
    [tripId]
  );

  const dateFilteredPhotos = useMemo(() => {
    if (!dateFrom && !dateTo) return photos;
    const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : -Infinity;
    const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : Infinity;
    return photos.filter((p) => p.capturedAtMs >= fromMs && p.capturedAtMs <= toMs);
  }, [photos, dateFrom, dateTo]);

  const locatedPhotos = useMemo(
    () =>
      dateFilteredPhotos.filter(
        (p) => p.latitude !== null && p.longitude !== null && !p.isDuplicate
      ),
    [dateFilteredPhotos]
  );

  const missingPhotos = useMemo(
    () => dateFilteredPhotos.filter((p) => p.latitude === null || p.longitude === null),
    [dateFilteredPhotos]
  );

  const visiblePhotos = useMemo(() => {
    if (onlyMissing) return missingPhotos;
    return dateFilteredPhotos.filter((p) => !p.isDuplicate);
  }, [onlyMissing, missingPhotos, dateFilteredPhotos]);

  const hierarchy = useMemo(() => {
    const dayMap = new Map<
      string,
      {
        dayDisplay: string;
        dateIso: string;
        groups: Map<string, MemoryPhoto[]>;
      }
    >();

    for (const photo of visiblePhotos) {
      const dayDisplay = formatDateDDMMYY(photo.capturedAtMs) || photo.dayKey;
      const groupName = (photo.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";

      let dayEntry = dayMap.get(dayDisplay);
      if (!dayEntry) {
        dayEntry = {
          dayDisplay,
          dateIso: toIsoDate(photo.capturedAtMs),
          groups: new Map<string, MemoryPhoto[]>(),
        };
        dayMap.set(dayDisplay, dayEntry);
      }

      const list = dayEntry.groups.get(groupName) ?? [];
      list.push(photo);
      dayEntry.groups.set(groupName, list);
    }

    return Array.from(dayMap.values()).map((day) => ({
      dayDisplay: day.dayDisplay,
      dateIso: day.dateIso,
      groups: Array.from(day.groups.entries()).map(([groupName, items]) => ({
        groupName,
        items,
      })),
    }));
  }, [visiblePhotos]);

  const storySlides = useMemo(
    () => photos.filter((p) => !p.isDuplicate && (p.storyUrl || p.thumbnailUrl)),
    [photos]
  );

  const storyIndex = useMemo(() => {
    const idx = storySlides.findIndex((p) => p.id === activePhotoId);
    return idx >= 0 ? idx : 0;
  }, [storySlides, activePhotoId]);

  const activeTimelineIndex = useMemo(() => {
    if (!activePhotoId) return 0;
    const idx = locatedPhotos.findIndex((p) => p.id === activePhotoId);
    return idx >= 0 ? idx : 0;
  }, [locatedPhotos, activePhotoId]);

  const provinceCount = useMemo(() => {
    const set = new Set(
      locatedPhotos
        .map((p) => p.provinceNew)
        .filter((name): name is string => Boolean(name && name !== "Ngoài Việt Nam"))
    );
    return set.size;
  }, [locatedPhotos]);

  useEffect(() => {
    if (!isPlaying || locatedPhotos.length === 0) return;

    const timer = window.setInterval(() => {
      setActivePhotoId((currentId) => {
        const currentIdx = locatedPhotos.findIndex((p) => p.id === currentId);
        const nextIdx =
          currentIdx < 0 || currentIdx >= locatedPhotos.length - 1 ? 0 : currentIdx + 1;
        return locatedPhotos[nextIdx].id;
      });
    }, 2400);

    return () => window.clearInterval(timer);
  }, [isPlaying, locatedPhotos]);

  async function importFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)
    );
    if (files.length === 0) return;

    setIsImporting(true);
    setOnlyMissing(false);
    setImportProgress({ done: 0, total: files.length });

    const parsedAll: MemoryPhoto[] = [];
    const BATCH_SIZE = 5;

    for (let i = 0; i < files.length; i += BATCH_SIZE) {
      const chunk = files.slice(i, i + BATCH_SIZE);
      const parsedChunk = await Promise.all(
        chunk.map((file) => parsePhotoForMemoryMap(file, tripId))
      );
      await savePhotosBatch(parsedChunk);
      parsedAll.push(...parsedChunk);
      setImportProgress({ done: Math.min(i + chunk.length, files.length), total: files.length });
    }

    const allStored = await getPhotosByTripId(tripId);
    const auto = await organizeAndPersist(allStored);
    await refreshFromDb(null);

    setIsImporting(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    const missingGpsCount = parsedAll.filter(
      (p) => p.latitude === null || p.longitude === null
    ).length;
    const details: string[] = [];
    if (auto && auto.duplicateCount > 0) {
      details.push(`tự ẩn ${auto.duplicateCount} ảnh trùng`);
    }
    if (missingGpsCount > 0) {
      details.push(`${missingGpsCount} ảnh chưa có GPS`);
    }
    showToast(
      details.length > 0
        ? `Đã thêm ${parsedAll.length} ảnh (${details.join(", ")}).`
        : `Đã thêm ${parsedAll.length} ảnh vào hành trình.`
    );
  }

  async function handleLoadSampleTrip() {
    const sample = createSampleDalatTrip(tripId);
    await savePhotosBatch(sample);
    await updateTripRecord(tripId, { title: "Đà Lạt 2 ngày 1 đêm" });
    await refreshFromDb(null);
    showToast("Đã nạp chuyến đi Đà Lạt mẫu.");
  }

  async function handleClearAll() {
    setIsPlaying(false);
    setPinTarget(null);
    setOnlyMissing(false);
    await clearTripPhotos(tripId);
    await refreshFromDb(null);
  }

  async function handleDeletePhoto(photoId: string) {
    await deletePhotoById(photoId);
    await refreshFromDb();
  }

  async function handleMoveInGroup(items: MemoryPhoto[], index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    await swapPhotoOrder(items[index], items[targetIdx]);
    await refreshFromDb(items[index].id);
  }

  async function handlePickLocation(latitude: number, longitude: number) {
    if (!pinTarget) return;

    if (pinTarget.type === "new-place") {
      setPendingNewPlace({
        lat: latitude,
        lng: longitude,
        presetDateIso: pinTarget.presetDateIso,
        presetGroupName: pinTarget.presetGroupName,
        dayDisplay: pinTarget.dayDisplay,
      });
      setPinTarget(null);
      return;
    }

    const prov = lookupVietnamProvince(latitude, longitude);

    if (pinTarget.type === "photo") {
      await assignLocationToPhoto(
        pinTarget.photoId,
        latitude,
        longitude,
        prov?.provinceNew ?? null,
        prov?.provinceOld ?? null
      );
      await refreshFromDb(pinTarget.photoId);
    } else {
      await assignLocationToDay(
        tripId,
        pinTarget.dayKey,
        latitude,
        longitude,
        true,
        prov?.provinceNew ?? null,
        prov?.provinceOld ?? null
      );
      const refreshed = await getPhotosByTripId(tripId);
      const firstOfDay =
        refreshed.find(
          (p) => (formatDateDDMMYY(p.capturedAtMs) || p.dayKey) === pinTarget.dayKey
        )?.id ?? null;
      setPhotos(refreshed);
      if (firstOfDay) setActivePhotoId(firstOfDay);
    }

    setPinTarget(null);
    setOnlyMissing(false);
    showToast(prov ? `Đã gắn vị trí tại ${prov.provinceNew}.` : "Đã gắn vị trí lên bản đồ.");
  }

  async function handleSaveNewPlace(data: {
    placeName: string;
    groupName: string;
    dateMs: number;
    category: PlaceCategory;
    caption: string;
    thumbnailUrl: string | null;
    storyUrl: string | null;
  }) {
    if (!pendingNewPlace) return;
    const prov = lookupVietnamProvince(pendingNewPlace.lat, pendingNewPlace.lng);
    const created = await createManualPlace({
      tripId,
      ...data,
      latitude: pendingNewPlace.lat,
      longitude: pendingNewPlace.lng,
      provinceNew: prov?.provinceNew ?? null,
      provinceOld: prov?.provinceOld ?? null,
    });
    setPendingNewPlace(null);
    await refreshFromDb(created.id);
    showToast(`Đã thêm "${created.placeName}" vào mục ${created.groupName}.`);
  }

  async function handleUpdateCaption(photoId: string, caption: string) {
    setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, caption } : p)));
    await updatePhotoFields(photoId, { caption });
  }

  async function handleUpdateCategory(photoId: string, category: PlaceCategory) {
    setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, category } : p)));
    await updatePhotoFields(photoId, { category });
  }

  async function handleUpdateGroupName(photoId: string, groupName: string) {
    setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, groupName } : p)));
    await updatePhotoFields(photoId, { groupName });
  }

  async function handleCommitRenameGroup(dayDisplay: string, oldGroupName: string) {
    const next = editingGroupDraft.trim();
    setEditingGroupKey(null);
    if (!next || next === oldGroupName) return;
    await renameGroupInDay(tripId, dayDisplay, oldGroupName, next);
    await refreshFromDb();
    showToast(`Đã đổi tên mục thành "${next}".`);
  }

  async function handleAddPhotosToPlace(photoId: string, fileList: FileList) {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)
    );
    if (files.length === 0) return;

    const target = photos.find((p) => p.id === photoId);
    if (!target) return;

    const parsed = await Promise.all(files.map((f) => parsePhotoForMemoryMap(f, tripId)));
    const newUrls = parsed
      .map((p) => p.storyUrl ?? p.thumbnailUrl)
      .filter((u): u is string => Boolean(u));
    if (newUrls.length === 0) return;

    const existingGallery =
      target.galleryUrls && target.galleryUrls.length > 0
        ? target.galleryUrls
        : target.storyUrl || target.thumbnailUrl
          ? [target.storyUrl ?? target.thumbnailUrl!]
          : [];
    const mergedGallery = [...existingGallery, ...newUrls];
    const nextThumb = target.thumbnailUrl ?? parsed[0].thumbnailUrl ?? newUrls[0];
    const nextStory = target.storyUrl ?? newUrls[0];

    await updatePhotoFields(photoId, {
      thumbnailUrl: nextThumb,
      storyUrl: nextStory,
      galleryUrls: mergedGallery,
    });
    await refreshFromDb(photoId);
    showToast(`Đã thêm ${newUrls.length} ảnh vào điểm này.`);
  }

  function handleUpdateTripTitle(tripTitle: string) {
    setSettings((prev) => ({ ...prev, tripTitle }));
    if (titleSaveTimerRef.current !== null) {
      window.clearTimeout(titleSaveTimerRef.current);
    }
    titleSaveTimerRef.current = window.setTimeout(() => {
      titleSaveTimerRef.current = null;
      void updateTripRecord(tripId, { title: tripTitle });
    }, 350);
  }

  const existingGroupsForModal = useMemo(() => {
    if (!pendingNewPlace?.dayDisplay) return [];
    const dayObj = hierarchy.find((d) => d.dayDisplay === pendingNewPlace.dayDisplay);
    return dayObj ? dayObj.groups.map((g) => g.groupName) : [];
  }, [hierarchy, pendingNewPlace]);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      {/* Thanh trên cùng */}
      <header className="flex shrink-0 flex-nowrap items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 sm:px-4 sm:pt-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Link
            href="/trips"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
            title="Quay lại Thư viện hành trình"
            aria-label="Quay lại Thư viện hành trình"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <input
            id="trip-title-input"
            name="tripTitle"
            type="text"
            value={settings.tripTitle}
            onChange={(e) => void handleUpdateTripTitle(e.target.value)}
            aria-label="Tiêu đề hành trình"
            className="min-w-0 w-full max-w-[260px] rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-[var(--ink-primary)] transition-colors hover:border-[var(--line-soft)] focus:border-[var(--accent-pine)] focus:bg-[var(--paper-bg)] focus:outline-none"
          />
        </div>

        <div className="relative flex shrink-0 items-center gap-2">
          <div className="hidden md:block">
            <ThemeToggle />
          </div>

          <Link
            href={`/trips/${tripId}/story`}
            className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-pine)] px-3.5 py-1.5 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 md:inline-flex ${
              storySlides.length === 0 ? "pointer-events-none opacity-40" : ""
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            Kể chuyện
          </Link>

          <Link
            href={`/trips/${tripId}/summary`}
            className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] md:inline-flex ${
              photos.length === 0 ? "pointer-events-none opacity-40" : ""
            }`}
          >
            <Share2 className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
            Tổng kết
          </Link>

          <button
            type="button"
            onClick={() => setMoreMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={moreMenuOpen}
            aria-label="Menu thêm thao tác"
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
          >
            <MoreHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Thêm</span>
          </button>

          {moreMenuOpen && (
            <div
              role="menu"
              className="absolute top-full right-0 z-50 mt-1.5 w-56 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-1.5 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between px-2.5 py-1.5 md:hidden">
                <span className="font-medium text-[var(--ink-secondary)]">Giao diện</span>
                <ThemeToggle />
              </div>

              {storySlides.length > 0 && (
                <Link
                  href={`/trips/${tripId}/story`}
                  onClick={() => setMoreMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] md:hidden"
                >
                  <Film className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                  Kể chuyện
                </Link>
              )}

              {photos.length > 0 && (
                <Link
                  href={`/trips/${tripId}/summary`}
                  onClick={() => setMoreMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] md:hidden"
                >
                  <Share2 className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                  Tổng kết &amp; Xuất
                </Link>
              )}

              <Link
                href="/settings"
                onClick={() => setMoreMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2 font-medium text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
              >
                <Settings className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                Cài đặt &amp; Riêng tư
              </Link>

              {photos.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setConfirmClearOpen(true);
                  }}
                  className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg border-t border-[var(--line-soft)] px-2.5 pt-2.5 pb-2 text-left font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa dữ liệu chuyến này
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Khung 2 cột trên PC/Laptop; Bottom sheet trên Điện thoại */}
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Sidebar trên PC / Bottom Sheet trên Mobile */}
        <aside
          data-sheet={sheetState}
          className="workspace-sidebar flex min-h-0 flex-col border-t border-[var(--line-soft)] bg-[var(--paper-card)] md:border-t-0 md:border-r"
        >
          {/* Tay cầm điều chỉnh Bottom Sheet chỉ hiện trên điện thoại */}
          <div className="flex shrink-0 items-center justify-between border-b border-[var(--line-soft)] px-4 py-2 md:hidden">
            <button
              type="button"
              onClick={() =>
                setSheetState((s) => (s === "collapsed" ? "half" : s === "half" ? "full" : "collapsed"))
              }
              className="flex flex-1 cursor-pointer items-center gap-2 text-left"
              aria-label="Đổi kích thước danh sách"
            >
              <span className="h-1 w-8 rounded-full bg-[var(--line-soft)]" />
              <span className="text-xs font-semibold text-[var(--ink-secondary)] tabular-nums">
                {photos.length === 0
                  ? "Bắt đầu hành trình"
                  : `${hierarchy.length} ngày · ${locatedPhotos.length} điểm`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSheetState((s) => (s === "collapsed" ? "half" : "collapsed"))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--accent-pine)]"
            >
              {sheetState === "collapsed" ? (
                <>
                  Mở <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Thu gọn <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
          <input
            ref={fileInputRef}
            id="import-photos-input"
            name="photos"
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void importFiles(e.target.files);
            }}
          />

          {photos.length > 0 && (
            <div className="flex flex-col gap-2 border-b border-[var(--line-soft)] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-pine)] px-2.5 py-2 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                  {isImporting
                    ? `Nạp ${importProgress.done}/${importProgress.total}…`
                    : "Thêm ảnh"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSheetState("collapsed");
                    setPinTarget({
                      type: "new-place",
                      label: "Địa điểm mới",
                    });
                  }}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
                >
                  <MapPinPlus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                  Thêm địa điểm
                </button>

                {sheetState === "collapsed" && storySlides.length > 0 && (
                  <Link
                    href={`/trips/${tripId}/story`}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[var(--accent-amber)] px-2.5 py-2 text-xs font-semibold text-[var(--on-accent)] md:hidden"
                  >
                    <Film className="h-3.5 w-3.5" />
                    Xem
                  </Link>
                )}
              </div>

              <div
                className={`${
                  sheetState === "collapsed" ? "hidden md:flex" : "flex"
                } flex-col gap-2`}
              >
                <div className="flex items-center gap-1.5 text-[11px]">
                  <TailwindDatePicker
                    id="filter-date-from"
                    compact
                    allowClear
                    ariaLabel="Lọc từ ngày"
                    placeholder="Từ ngày"
                    value={dateFrom}
                    onChange={setDateFrom}
                    className="flex-1"
                  />
                  <span className="shrink-0 text-[var(--ink-muted)]">–</span>
                  <TailwindDatePicker
                    id="filter-date-to"
                    compact
                    allowClear
                    align="right"
                    ariaLabel="Lọc đến ngày"
                    placeholder="Đến ngày"
                    value={dateTo}
                    onChange={setDateTo}
                    className="flex-1"
                  />
                  {(dateFrom || dateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFrom("");
                        setDateTo("");
                      }}
                      className="h-8 shrink-0 cursor-pointer rounded-lg border border-[var(--line-soft)] px-2 font-medium text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                    >
                      Xóa
                    </button>
                  )}
                </div>

                {missingPhotos.length > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--accent-amber-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-amber)]">
                    <button
                      type="button"
                      onClick={() => setOnlyMissing((prev) => !prev)}
                      className="flex-1 cursor-pointer text-left"
                    >
                      {onlyMissing
                        ? "Đang lọc ảnh thiếu vị trí (bấm xem tất cả)"
                        : `Có ${missingPhotos.length} ảnh chưa có vị trí`}
                    </button>
                    <Link
                      href={`/trips/${tripId}/fix`}
                      className="shrink-0 font-bold underline underline-offset-2"
                    >
                      Gắn vị trí
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Danh sách 3 cấp */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void importFiles(e.dataTransfer.files);
            }}
            className={`flex-1 overflow-y-auto px-3.5 py-3 transition-colors ${
              isDragging ? "bg-[var(--accent-pine-bg)]" : ""
            }`}
          >
            {!isLoaded ? (
              <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
                Đang mở dữ liệu của bạn…
              </p>
            ) : photos.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--paper-muted)] text-[var(--accent-pine)]">
                  <ImagePlus className="h-6 w-6" />
                </div>
                <h2 className="mt-3 text-base font-bold text-[var(--ink-primary)]">
                  Bắt đầu hành trình này
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Tổ chức theo Ngày → Mục → Địa điểm. Chỉ những điểm cùng ngày và cùng mục mới nối
                  với nhau.
                </p>

                <div className="mt-5 flex w-full flex-col gap-2">
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95"
                  >
                    <ImagePlus className="h-4 w-4 shrink-0" />
                    Chọn ảnh từ máy tính
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPinTarget({
                        type: "new-place",
                        label: "Địa điểm mới",
                      })
                    }
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
                  >
                    <MapPinPlus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                    Tạo mục &amp; địa điểm
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadSampleTrip}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-amber)]" />
                    Xem thử chuyến đi Đà Lạt
                  </button>
                </div>
              </div>
            ) : hierarchy.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--ink-muted)]">
                Không có địa điểm nào trong mục lọc này.
              </p>
            ) : (
              <div className="flex flex-col gap-5">
                {hierarchy.map((day) => {
                  const missingInDay = day.groups
                    .flatMap((g) => g.items)
                    .filter((p) => p.latitude === null || p.longitude === null).length;

                  return (
                    <section key={day.dayDisplay} className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--line-soft)] pb-1.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)] tabular-nums">
                          <Calendar className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                          Ngày {day.dayDisplay}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {missingInDay > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPinTarget({
                                  type: "day",
                                  dayKey: day.dayDisplay,
                                  label: `Cả ngày ${day.dayDisplay} (${missingInDay} ảnh)`,
                                })
                              }
                              className="shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-[var(--accent-amber-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-amber)]"
                            >
                              Gắn ngày ({missingInDay})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPinTarget({
                                type: "new-place",
                                label: `Mục mới ngày ${day.dayDisplay}`,
                                presetDateIso: day.dateIso,
                                dayDisplay: day.dayDisplay,
                              })
                            }
                            className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-md bg-[var(--paper-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--line-soft)]"
                            title="Thêm một mục mới cho ngày này"
                          >
                            <Plus className="h-3 w-3" />
                            Mục
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-3 pl-2">
                        {day.groups.map((group) => {
                          const groupEditKey = `${day.dayDisplay}::${group.groupName}`;
                          const isEditingThisGroup = editingGroupKey === groupEditKey;

                          return (
                            <div key={groupEditKey} className="flex flex-col gap-1.5">
                              <div className="flex items-center justify-between gap-2">
                                {isEditingThisGroup ? (
                                  <input
                                    id={`rename-group-${groupEditKey}`}
                                    name="renameGroup"
                                    type="text"
                                    autoFocus
                                    value={editingGroupDraft}
                                    onChange={(e) => setEditingGroupDraft(e.target.value)}
                                    onBlur={() =>
                                      void handleCommitRenameGroup(day.dayDisplay, group.groupName)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        void handleCommitRenameGroup(
                                          day.dayDisplay,
                                          group.groupName
                                        );
                                      }
                                      if (e.key === "Escape") setEditingGroupKey(null);
                                    }}
                                    className="min-w-0 flex-1 rounded border border-[var(--accent-pine)] bg-[var(--paper-bg)] px-1.5 py-0.5 text-xs font-semibold focus:outline-none"
                                  />
                                ) : (
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                                    <span className="truncate text-xs font-semibold text-[var(--accent-pine)]">
                                      {group.groupName}
                                    </span>
                                    <span className="shrink-0 text-[10px] text-[var(--ink-muted)] tabular-nums">
                                      ({group.items.length})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingGroupKey(groupEditKey);
                                        setEditingGroupDraft(group.groupName);
                                      }}
                                      className="cursor-pointer rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                                      title="Đổi tên mục"
                                      aria-label="Đổi tên mục"
                                    >
                                      <Pencil className="h-2.5 w-2.5" />
                                    </button>
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setPinTarget({
                                      type: "new-place",
                                      label: `${group.groupName} (${day.dayDisplay})`,
                                      presetDateIso: day.dateIso,
                                      presetGroupName: group.groupName,
                                      dayDisplay: day.dayDisplay,
                                    })
                                  }
                                  className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-pine)] hover:bg-[var(--accent-pine-bg)]"
                                  title="Thêm địa điểm vào mục này"
                                >
                                  <Plus className="h-3 w-3" />
                                  Điểm
                                </button>
                              </div>

                              <div className="flex flex-col gap-1.5 border-l-2 border-[var(--line-soft)] pl-2.5">
                                {group.items.map((photo, itemIdx) => {
                                  const hasGps =
                                    photo.latitude !== null && photo.longitude !== null;
                                  const isActive = photo.id === activePhotoId;

                                  return (
                                    <div
                                      key={photo.id}
                                      onClick={() => {
                                        setIsPlaying(false);
                                        setActivePhotoId(photo.id);
                                      }}
                                      className={`group flex cursor-pointer items-center gap-2 rounded-xl border p-1.5 transition-colors ${
                                        isActive
                                          ? "border-[var(--accent-pine)] bg-[var(--paper-bg)]"
                                          : "border-[var(--line-soft)] bg-[var(--paper-card)] hover:bg-[var(--paper-bg)]"
                                      }`}
                                    >
                                      {photo.thumbnailUrl ? (
                                        <img
                                          src={photo.thumbnailUrl}
                                          alt={photo.placeName || photo.fileName}
                                          className="h-10 w-10 shrink-0 rounded-lg object-cover"
                                        />
                                      ) : (
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--paper-muted)] text-[10px] font-bold text-[var(--ink-muted)]">
                                          {photo.isHeic ? "HEIC" : "ĐIỂM"}
                                        </div>
                                      )}

                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                                          {photo.placeName ||
                                            photo.caption?.trim() ||
                                            photo.fileName}
                                        </p>
                                        <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                                          {hasGps ? (
                                            <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-medium text-[var(--ink-secondary)]">
                                              <MapPin className="h-3 w-3 shrink-0 text-[var(--accent-pine)]" />
                                              <span className="truncate">
                                                {photo.provinceNew ?? "Đã ghim"}
                                              </span>
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setPinTarget({
                                                  type: "photo",
                                                  photoId: photo.id,
                                                  label: photo.placeName || photo.fileName,
                                                });
                                              }}
                                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded bg-[var(--danger-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--danger)]"
                                            >
                                              <MapPinOff className="h-3 w-3" />
                                              Gắn vị trí
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      <div className="relative shrink-0">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setItemMenuPhotoId((prev) =>
                                              prev === photo.id ? null : photo.id
                                            );
                                          }}
                                          aria-label="Thao tác cho điểm này"
                                          aria-expanded={itemMenuPhotoId === photo.id}
                                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                                        >
                                          <MoreVertical className="h-3.5 w-3.5" />
                                        </button>

                                        {itemMenuPhotoId === photo.id && (
                                          <div
                                            role="menu"
                                            onClick={(e) => e.stopPropagation()}
                                            className="absolute right-0 bottom-full z-40 mb-1 w-40 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-1 text-xs shadow-xl"
                                          >
                                            {group.items.length > 1 && (
                                              <>
                                                <button
                                                  type="button"
                                                  disabled={itemIdx === 0}
                                                  onClick={() => {
                                                    setItemMenuPhotoId(null);
                                                    void handleMoveInGroup(group.items, itemIdx, -1);
                                                  }}
                                                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] disabled:opacity-35"
                                                >
                                                  <ArrowUp className="h-3.5 w-3.5" />
                                                  Đưa lên trước
                                                </button>
                                                <button
                                                  type="button"
                                                  disabled={itemIdx === group.items.length - 1}
                                                  onClick={() => {
                                                    setItemMenuPhotoId(null);
                                                    void handleMoveInGroup(group.items, itemIdx, 1);
                                                  }}
                                                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] disabled:opacity-35"
                                                >
                                                  <ArrowDown className="h-3.5 w-3.5" />
                                                  Đưa xuống sau
                                                </button>
                                              </>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setItemMenuPhotoId(null);
                                                void handleDeletePhoto(photo.id);
                                              }}
                                              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)]"
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                              Xóa điểm này
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Khu vực Bản đồ */}
        <section className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          <JourneyMap
            photos={dateFilteredPhotos}
            activePhotoId={activePhotoId}
            pinTargetLabel={pinTarget?.label ?? null}
            hideDuplicates={true}
            homeLocation={
              settings.homeLat !== null && settings.homeLng !== null
                ? { lat: settings.homeLat, lng: settings.homeLng }
                : null
            }
            privacyBlurEnabled={settings.privacyBlurEnabled}
            blurRadiusKm={settings.blurRadiusKm}
            onSelectPhoto={(id) => {
              setIsPlaying(false);
              setActivePhotoId(id);
            }}
            onPickLocation={(lat, lng) => {
              void handlePickLocation(lat, lng);
            }}
            onUpdateCaption={(photoId, caption) => {
              void handleUpdateCaption(photoId, caption);
            }}
            onUpdateCategory={(photoId, category) => {
              void handleUpdateCategory(photoId, category);
            }}
            onUpdateGroupName={(photoId, groupName) => {
              void handleUpdateGroupName(photoId, groupName);
            }}
            onAddPhotosToPlace={(photoId, files) => {
              void handleAddPhotosToPlace(photoId, files);
            }}
          />

          {locatedPhotos.length > 0 && !pinTarget && (
            <div className="pointer-events-none absolute top-[58px] left-4 z-20 inline-flex items-center gap-2.5 rounded-full border border-[var(--line-soft)] bg-[var(--paper-glass)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] shadow-md backdrop-blur-[22px] tabular-nums">
              <span>{hierarchy.length} ngày</span>
              <span className="opacity-35" aria-hidden="true">
                ·
              </span>
              <span>{locatedPhotos.length} điểm</span>
              {provinceCount > 0 && (
                <>
                  <span className="hidden opacity-35 sm:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden sm:inline">{provinceCount} tỉnh</span>
                </>
              )}
            </div>
          )}

          {pinTarget && (
            <button
              type="button"
              onClick={() => setPinTarget(null)}
              className="absolute top-14 left-1/2 z-30 -translate-x-1/2 cursor-pointer rounded-full border border-[var(--line-soft)] bg-[var(--paper-glass)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] shadow-md backdrop-blur-[22px] hover:bg-[var(--paper-muted)]"
            >
              Hủy gắn vị trí
            </button>
          )}

          {toast && (
            <div className="pointer-events-none absolute top-4 right-14 z-30 max-w-[calc(100vw-80px)] rounded-xl bg-[var(--cinema-toast)] px-3.5 py-2 text-xs font-medium text-[var(--on-accent)] shadow-lg">
              {toast}
            </div>
          )}

          {locatedPhotos.length > 0 && (
            <div className="absolute right-3 bottom-[calc(124px+env(safe-area-inset-bottom,0px))] left-3 z-20 mx-auto flex max-w-2xl items-center gap-3 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-glass)] px-3.5 py-2.5 shadow-lg backdrop-blur-[22px] md:right-4 md:bottom-4 md:left-4 md:px-4 md:py-3">
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-pine)] text-[var(--on-accent)] transition-opacity hover:opacity-95"
                title={isPlaying ? "Tạm dừng" : "Phát nhanh trên bản đồ"}
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4 translate-x-0.5" />
                )}
              </button>

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ink-secondary)]">
                  <span className="truncate">
                    {locatedPhotos[activeTimelineIndex]?.placeName ||
                      locatedPhotos[activeTimelineIndex]?.caption?.trim() ||
                      locatedPhotos[activeTimelineIndex]?.fileName ||
                      "Dòng thời gian"}
                  </span>
                  <span className="shrink-0 tabular-nums text-[var(--ink-muted)]">
                    {activeTimelineIndex + 1}/{locatedPhotos.length}
                  </span>
                </div>
                <input
                  id="timeline-range-slider"
                  name="timelineIndex"
                  type="range"
                  min={0}
                  max={Math.max(0, locatedPhotos.length - 1)}
                  value={activeTimelineIndex}
                  onChange={(e) => {
                    setIsPlaying(false);
                    const idx = Number(e.target.value);
                    const photo = locatedPhotos[idx];
                    if (photo) setActivePhotoId(photo.id);
                  }}
                  aria-label="Thanh trượt dòng thời gian"
                  className="h-1.5 w-full cursor-pointer accent-[var(--accent-pine)]"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {pendingNewPlace && (
        <NewPlaceModal
          latitude={pendingNewPlace.lat}
          longitude={pendingNewPlace.lng}
          defaultDateIso={pendingNewPlace.presetDateIso}
          defaultGroupName={pendingNewPlace.presetGroupName}
          existingGroupsInDay={existingGroupsForModal}
          onSave={handleSaveNewPlace}
          onCancel={() => setPendingNewPlace(null)}
        />
      )}

      {storyModeOpen && storySlides.length > 0 && (
        <StoryPlayer
          tripTitle={settings.tripTitle}
          slides={storySlides}
          currentIndex={storyIndex}
          onChangeIndex={(idx) => {
            const slide = storySlides[idx];
            if (slide) setActivePhotoId(slide.id);
          }}
          onClose={() => setStoryModeOpen(false)}
        />
      )}

      {shareOpen && (
        <ShareExportPanel
          tripId={tripId}
          photos={photos}
          settings={settings}
          onTogglePrivacyBlur={(enabled) => {
            void updateTripRecord(tripId, { privacyBlurEnabled: enabled }).then((updated) => {
              if (updated) setSettings(tripRecordToSettings(updated));
            });
          }}
          onRestored={async () => {
            await refreshFromDb();
          }}
          onClose={() => setShareOpen(false)}
        />
      )}
      {confirmClearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-trip-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs"
          onClick={() => setConfirmClearOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="clear-trip-title" className="text-sm font-bold text-[var(--ink-primary)]">
              Xóa toàn bộ điểm trong &ldquo;{settings.tripTitle}&rdquo;?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
              Tất cả {photos.length} điểm và ảnh thu nhỏ trong hành trình này sẽ bị xóa khỏi trình
              duyệt.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="cursor-pointer rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClearOpen(false);
                  void handleClearAll();
                }}
                className="cursor-pointer rounded-xl bg-[var(--danger)] px-3.5 py-2 text-xs font-semibold text-[var(--on-accent)]"
              >
                Xóa toàn bộ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

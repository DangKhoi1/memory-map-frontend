"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Compass,
  Film,
  ImagePlus,
  MapPin,
  MapPinOff,
  MapPinPlus,
  Pause,
  Play,
  Share2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  assignLocationToDay,
  assignLocationToPhoto,
  clearAllPhotos,
  createManualPlace,
  DEFAULT_TRIP_SETTINGS,
  deletePhotoById,
  formatDateDDMMYY,
  getAllPhotosSorted,
  getCategoryLabel,
  getTripSettings,
  PLACE_CATEGORIES,
  savePhotosBatch,
  saveTripSettings,
  updatePhotoFields,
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

type PinTarget =
  | { type: "photo"; photoId: string; label: string }
  | { type: "day"; dayKey: string; label: string }
  | { type: "new-place"; label: string };

export function MemoryWorkspace() {
  const [photos, setPhotos] = useState<MemoryPhoto[]>([]);
  const [settings, setSettings] = useState<TripSettings>(DEFAULT_TRIP_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<PlaceCategory | "all">("all");
  const [pendingNewCoords, setPendingNewCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [pinTarget, setPinTarget] = useState<PinTarget | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [storyModeOpen, setStoryModeOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refreshFromDb = useCallback(async (preferredActiveId?: string | null) => {
    const [all, savedSettings] = await Promise.all([getAllPhotosSorted(), getTripSettings()]);
    setPhotos(all);
    setSettings(savedSettings);
    setActivePhotoId((prev) => {
      if (preferredActiveId !== undefined) return preferredActiveId;
      if (prev && all.some((p) => p.id === prev)) return prev;
      return null;
    });
  }, []);

  useEffect(() => {
    void refreshFromDb().then(() => setIsLoaded(true));
  }, [refreshFromDb]);

  // Tự động sắp xếp lại mỗi khi dữ liệu thay đổi từ thao tác nhập hoặc gắn vị trí
  const organizeAndPersist = useCallback(async (targetPhotos: MemoryPhoto[]) => {
    if (targetPhotos.length === 0) return;
    const result = runJourneyAutomation(targetPhotos);
    await savePhotosBatch(result.updatedPhotos);
    if (result.detectedHome) {
      await saveTripSettings({
        homeLat: result.detectedHome.lat,
        homeLng: result.detectedHome.lng,
      });
    }
    return result;
  }, []);

  const categoryFilteredPhotos = useMemo(() => {
    if (selectedCategory === "all") return photos;
    return photos.filter((p) => (p.category ?? "travel") === selectedCategory);
  }, [photos, selectedCategory]);

  const locatedPhotos = useMemo(
    () =>
      categoryFilteredPhotos.filter(
        (p) => p.latitude !== null && p.longitude !== null && !p.isDuplicate
      ),
    [categoryFilteredPhotos]
  );

  const missingPhotos = useMemo(
    () => categoryFilteredPhotos.filter((p) => p.latitude === null || p.longitude === null),
    [categoryFilteredPhotos]
  );

  const visiblePhotos = useMemo(() => {
    if (onlyMissing) return missingPhotos;
    return categoryFilteredPhotos.filter((p) => !p.isDuplicate);
  }, [onlyMissing, missingPhotos, categoryFilteredPhotos]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, MemoryPhoto[]>();
    visiblePhotos.forEach((photo) => {
      const displayDate = formatDateDDMMYY(photo.capturedAtMs) || photo.dayKey;
      const list = map.get(displayDate) ?? [];
      list.push(photo);
      map.set(displayDate, list);
    });
    return Array.from(map.entries());
  }, [visiblePhotos]);

  const activePhoto = useMemo(
    () => photos.find((p) => p.id === activePhotoId) ?? null,
    [photos, activePhotoId]
  );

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

  useEffect(() => {
    if (!isPlaying || locatedPhotos.length === 0) return;

    const timer = window.setInterval(() => {
      setActivePhotoId((currentId) => {
        const currentIdx = locatedPhotos.findIndex((p) => p.id === currentId);
        const nextIdx = currentIdx < 0 || currentIdx >= locatedPhotos.length - 1 ? 0 : currentIdx + 1;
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

    const targetCategory: PlaceCategory = selectedCategory === "all" ? "travel" : selectedCategory;

    for (let i = 0; i < files.length; i += BATCH_SIZE) {
      const chunk = files.slice(i, i + BATCH_SIZE);
      const parsedChunk = await Promise.all(chunk.map((file) => parsePhotoForMemoryMap(file)));
      const categorized = parsedChunk.map((p) => ({ ...p, category: targetCategory }));
      await savePhotosBatch(categorized);
      parsedAll.push(...categorized);
      setImportProgress({ done: Math.min(i + chunk.length, files.length), total: files.length });
    }

    const allStored = await getAllPhotosSorted();
    const auto = await organizeAndPersist(allStored);
    await refreshFromDb(null);

    setIsImporting(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    showToast(
      auto && auto.duplicateCount > 0
        ? `Đã tạo hành trình từ ${parsedAll.length} ảnh (tự ẩn ${auto.duplicateCount} ảnh trùng).`
        : `Đã thêm ${parsedAll.length} ảnh vào hành trình.`
    );
  }

  async function handleLoadSampleTrip() {
    const sample = createSampleDalatTrip();
    await savePhotosBatch(sample);
    await saveTripSettings({ tripTitle: "Đà Lạt 2 ngày 1 đêm" });
    await refreshFromDb(null);
    showToast("Đã nạp chuyến đi Đà Lạt mẫu.");
  }

  async function handleClearAll() {
    setIsPlaying(false);
    setPinTarget(null);
    setOnlyMissing(false);
    await clearAllPhotos();
    await refreshFromDb(null);
  }

  async function handleDeletePhoto(photoId: string) {
    await deletePhotoById(photoId);
    await refreshFromDb();
  }

  async function handlePickLocation(latitude: number, longitude: number) {
    if (!pinTarget) return;

    if (pinTarget.type === "new-place") {
      setPendingNewCoords({ lat: latitude, lng: longitude });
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
        pinTarget.dayKey,
        latitude,
        longitude,
        true,
        prov?.provinceNew ?? null,
        prov?.provinceOld ?? null
      );
      const refreshed = await getAllPhotosSorted();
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
    category: PlaceCategory;
    caption: string;
    thumbnailUrl: string | null;
    storyUrl: string | null;
  }) {
    if (!pendingNewCoords) return;
    const prov = lookupVietnamProvince(pendingNewCoords.lat, pendingNewCoords.lng);
    const created = await createManualPlace({
      ...data,
      latitude: pendingNewCoords.lat,
      longitude: pendingNewCoords.lng,
      provinceNew: prov?.provinceNew ?? null,
      provinceOld: prov?.provinceOld ?? null,
    });
    setPendingNewCoords(null);
    setSelectedCategory("all");
    await refreshFromDb(created.id);
    showToast(`Đã tạo địa điểm "${created.placeName}".`);
  }

  async function handleUpdateCaption(photoId: string, caption: string) {
    setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, caption } : p)));
    await updatePhotoFields(photoId, { caption });
  }

  async function handleUpdateCategory(photoId: string, category: PlaceCategory) {
    setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, category } : p)));
    await updatePhotoFields(photoId, { category });
  }

  async function handleAddPhotosToPlace(photoId: string, fileList: FileList) {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)
    );
    if (files.length === 0) return;

    const target = photos.find((p) => p.id === photoId);
    if (!target) return;

    const parsed = await Promise.all(files.map((f) => parsePhotoForMemoryMap(f)));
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

  async function handleUpdateTripTitle(tripTitle: string) {
    setSettings((prev) => ({ ...prev, tripTitle }));
    await saveTripSettings({ tripTitle });
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      {/* Thanh trên cùng tối giản: Tên chuyến đi + 2 nút hành động chính */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-3 py-2.5 sm:flex-nowrap sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-pine)] text-[var(--on-accent)]">
            <Compass className="h-4 w-4" />
          </div>
          <input
            type="text"
            value={settings.tripTitle}
            onChange={(e) => void handleUpdateTripTitle(e.target.value)}
            aria-label="Tiêu đề hành trình"
            className="min-w-0 w-full max-w-[260px] rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-[var(--ink-primary)] transition-colors hover:border-[var(--line-soft)] focus:border-[var(--accent-pine)] focus:bg-[var(--paper-bg)] focus:outline-none"
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={storySlides.length === 0}
            onClick={() => {
              setIsPlaying(false);
              setStoryModeOpen(true);
            }}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-pine)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-40 sm:px-3.5"
          >
            <Film className="h-3.5 w-3.5" />
            Kể chuyện
          </button>

          <button
            type="button"
            disabled={photos.length === 0}
            onClick={() => setShareOpen(true)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] disabled:opacity-40 sm:px-3.5"
          >
            <Share2 className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
            Chia sẻ
          </button>
        </div>
      </header>

      {/* Khung làm việc 2 cột */}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Sidebar trái */}
        <aside
          className={`flex min-h-0 w-full shrink-0 flex-col border-b border-[var(--line-soft)] bg-[var(--paper-card)] md:h-full md:w-[320px] md:border-r md:border-b-0 lg:w-[360px] ${
            photos.length === 0 ? "h-[48vh]" : "h-[42vh]"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void importFiles(e.target.files);
            }}
          />

          {/* Khi đã có ảnh: thanh thao tác gọn + bộ lọc theo mục */}
          {photos.length > 0 && (
            <div className="flex flex-col gap-2 border-b border-[var(--line-soft)] px-3.5 py-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--paper-muted)] px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--line-soft)] disabled:opacity-60"
                  title={
                    selectedCategory === "all"
                      ? "Thêm ảnh vào hành trình"
                      : `Thêm ảnh vào mục ${getCategoryLabel(selectedCategory)}`
                  }
                >
                  <ImagePlus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                  {isImporting
                    ? `Nạp ${importProgress.done}/${importProgress.total}…`
                    : selectedCategory === "all"
                      ? "Thêm ảnh"
                      : `+ Ảnh (${getCategoryLabel(selectedCategory)})`}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setPinTarget({
                      type: "new-place",
                      label: "Địa điểm riêng mới",
                    })
                  }
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-pine-bg)] px-2.5 py-2 text-xs font-semibold text-[var(--accent-pine)] transition-opacity hover:opacity-90"
                >
                  <MapPinPlus className="h-3.5 w-3.5" />
                  Tạo địa điểm
                </button>

                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg p-2 text-[var(--ink-muted)] transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                  title="Xóa toàn bộ hành trình"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Thanh phân loại từng mục (wrap gọn, không thanh cuộn ngang) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    selectedCategory === "all"
                      ? "bg-[var(--ink-primary)] text-[var(--on-accent)]"
                      : "bg-[var(--paper-muted)] text-[var(--ink-secondary)] hover:bg-[var(--line-soft)]"
                  }`}
                >
                  Tất cả ({photos.filter((p) => !p.isDuplicate).length})
                </button>
                {PLACE_CATEGORIES.map((cat) => {
                  const count = photos.filter(
                    (p) => !p.isDuplicate && (p.category ?? "travel") === cat.id
                  ).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        selectedCategory === cat.id
                          ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                          : "bg-[var(--paper-muted)] text-[var(--ink-secondary)] hover:bg-[var(--line-soft)]"
                      }`}
                    >
                      {cat.label}
                      {count > 0 ? ` (${count})` : ""}
                    </button>
                  );
                })}
              </div>

              {/* Chỉ hiện thông báo lọc khi có ảnh thiếu GPS */}
              {missingPhotos.length > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyMissing((prev) => !prev)}
                  className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    onlyMissing
                      ? "bg-[var(--accent-amber)] text-[var(--on-accent)]"
                      : "bg-[var(--accent-amber-bg)] text-[var(--accent-amber)]"
                  }`}
                >
                  <span>
                    {onlyMissing
                      ? "Đang xem ảnh thiếu vị trí (bấm để xem tất cả)"
                      : `Có ${missingPhotos.length} ảnh chưa có vị trí`}
                  </span>
                  <span className="font-semibold">{onlyMissing ? "Tất cả" : "Gắn ngay"}</span>
                </button>
              )}
            </div>
          )}

          {/* Danh sách ảnh hoặc màn hình bắt đầu siêu gọn */}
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
                  Bắt đầu hành trình mới
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Chọn hoặc kéo thả ảnh du lịch vào đây. Ứng dụng tự đọc vị trí, chia chặng và giữ ảnh
                  riêng tư hoàn toàn trên máy.
                </p>

                <div className="mt-5 flex w-full flex-col gap-2">
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95"
                  >
                    <ImagePlus className="h-4 w-4" />
                    {isImporting
                      ? `Đang nạp ${importProgress.done}/${importProgress.total}…`
                      : "Chọn ảnh từ máy tính"}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPinTarget({
                        type: "new-place",
                        label: "Địa điểm riêng mới",
                      })
                    }
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
                  >
                    <MapPinPlus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                    Tạo địa điểm riêng
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadSampleTrip}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                    Xem thử chuyến đi Đà Lạt
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {groupedByDay.map(([dayKey, dayPhotos]) => {
                  const missingInDay = dayPhotos.filter(
                    (p) => p.latitude === null || p.longitude === null
                  ).length;

                  return (
                    <section key={dayKey} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 py-0.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] tabular-nums">
                          <Calendar className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                          {dayKey}
                        </span>

                        {missingInDay > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPinTarget({
                                type: "day",
                                dayKey,
                                label: `Cả ngày ${dayKey} (${missingInDay} ảnh)`,
                              })
                            }
                            className="shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-[var(--accent-amber-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-amber)]"
                          >
                            Gắn cả ngày ({missingInDay})
                          </button>
                        )}
                      </div>

                      {dayPhotos.map((photo) => {
                        const hasGps = photo.latitude !== null && photo.longitude !== null;
                        const isActive = photo.id === activePhotoId;

                        return (
                          <div
                            key={photo.id}
                            onClick={() => {
                              setIsPlaying(false);
                              setActivePhotoId(photo.id);
                            }}
                            className={`group flex cursor-pointer items-center gap-2.5 rounded-xl border p-2 transition-colors ${
                              isActive
                                ? "border-[var(--accent-pine)] bg-[var(--paper-bg)]"
                                : "border-[var(--line-soft)] bg-[var(--paper-card)] hover:bg-[var(--paper-bg)]"
                            }`}
                          >
                            {photo.thumbnailUrl ? (
                              <img
                                src={photo.thumbnailUrl}
                                alt={photo.fileName}
                                className="h-11 w-11 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--paper-muted)] text-[10px] font-bold text-[var(--ink-muted)]">
                                {photo.isHeic ? "HEIC" : "IMG"}
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                                {photo.placeName || photo.caption?.trim() || photo.fileName}
                              </p>
                              <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                                <span className="shrink-0 rounded bg-[var(--paper-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                                  {getCategoryLabel(photo.category)}
                                </span>
                                {hasGps ? (
                                  <span className="inline-flex min-w-0 items-center gap-1 truncate text-[11px] font-medium text-[var(--accent-pine)]">
                                    <MapPin className="h-3 w-3 shrink-0" />
                                    <span className="truncate">{photo.provinceNew ?? "Đã có vị trí"}</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPinTarget({
                                        type: "photo",
                                        photoId: photo.id,
                                        label: photo.fileName,
                                      });
                                    }}
                                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded bg-[var(--danger-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--danger)]"
                                  >
                                    <MapPinOff className="h-3 w-3" />
                                    Gắn vị trí
                                  </button>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeletePhoto(photo.id);
                              }}
                              className="shrink-0 cursor-pointer rounded p-1 text-[var(--ink-muted)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                              title="Xóa ảnh"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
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
            photos={categoryFilteredPhotos}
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
            onAddPhotosToPlace={(photoId, files) => {
              void handleAddPhotosToPlace(photoId, files);
            }}
          />

          {pinTarget && (
            <button
              type="button"
              onClick={() => setPinTarget(null)}
              className="absolute top-14 left-1/2 z-30 -translate-x-1/2 cursor-pointer rounded-full bg-[var(--paper-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-primary)] shadow-md hover:bg-[var(--paper-muted)]"
            >
              Hủy gắn vị trí
            </button>
          )}

          {toast && (
            <div className="pointer-events-none absolute top-4 right-14 z-30 rounded-xl bg-[var(--cinema-toast)] px-3.5 py-2 text-xs font-medium text-[var(--on-accent)] shadow-lg">
              {toast}
            </div>
          )}

          {/* Thanh trượt dòng thời gian */}
          {locatedPhotos.length > 0 && (
            <div className="absolute right-4 bottom-4 left-4 z-20 mx-auto flex max-w-2xl items-center gap-3 rounded-2xl bg-[var(--paper-glass)] px-4 py-3 shadow-lg backdrop-blur-md">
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
                    {locatedPhotos[activeTimelineIndex]?.caption?.trim() ||
                      locatedPhotos[activeTimelineIndex]?.fileName ||
                      "Dòng thời gian"}
                  </span>
                  <span className="shrink-0 tabular-nums text-[var(--ink-muted)]">
                    {activeTimelineIndex + 1}/{locatedPhotos.length}
                  </span>
                </div>
                <input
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
                  className="h-1.5 w-full cursor-pointer accent-[var(--accent-pine)]"
                />
              </div>
            </div>
          )}
        </section>
      </div>

      {pendingNewCoords && (
        <NewPlaceModal
          latitude={pendingNewCoords.lat}
          longitude={pendingNewCoords.lng}
          defaultCategory={selectedCategory === "all" ? "travel" : selectedCategory}
          onSave={handleSaveNewPlace}
          onCancel={() => setPendingNewCoords(null)}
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
          photos={photos}
          settings={settings}
          onTogglePrivacyBlur={(enabled) => {
            void saveTripSettings({ privacyBlurEnabled: enabled }).then(setSettings);
          }}
          onRestored={async () => {
            await refreshFromDb();
          }}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}

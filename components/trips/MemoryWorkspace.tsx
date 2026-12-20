"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Film,
  FolderOpen,
  GripVertical,
  ImagePlus,
  MapPin,
  MapPinOff,
  MapPinPlus,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  assignLocationToDay,
  assignLocationToPhoto,
  clearTripPhotos,
  createManualPlace,
  createTrip,
  DEFAULT_TRIP_SETTINGS,
  deletePhotoById,
  deleteTripAndPhotos,
  expandPhotosToStorySlides,
  formatDateDDMMYY,
  formatDateTimeDDMMYY,
  getPhotosByTripId,
  getTripById,
  PLACE_CATEGORIES,
  renameGroupInDay,
  savePhotosBatch,
  sortTripPhotosByTime,
  swapPhotoOrder,
  toIsoDate,
  tripRecordToSettings,
  updateGroupDateTime,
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
import { JourneyMap } from "@/components/map/JourneyMap";
import { NewPlaceModal } from "@/components/map/NewPlaceModal";
import { TailwindDatePicker } from "@/components/ui/TailwindDatePicker";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { TripSubNav } from "@/components/trips/TripSubNav";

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
  const router = useRouter();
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
  const [searchText, setSearchText] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | PlaceCategory>("all");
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
  const [isDragging, setIsDragging] = useState(false);
  const [sheetState, setSheetState] = useState<"collapsed" | "half" | "full">("half");
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [itemMenuPhotoId, setItemMenuPhotoId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteTripOpen, setConfirmDeleteTripOpen] = useState(false);
  const [deletingTrip, setDeletingTrip] = useState(false);
  const [undoDeletedPhoto, setUndoDeletedPhoto] = useState<MemoryPhoto | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [editingDateTime, setEditingDateTime] = useState<
    | { kind: "group"; dayDisplay: string; groupName: string; title: string }
    | { kind: "photo"; photoId: string; title: string }
    | null
  >(null);
  const [draftDateIso, setDraftDateIso] = useState("");
  const [draftTimeStr, setDraftTimeStr] = useState("12:00");
  const [keptEmptyGroups, setKeptEmptyGroups] = useState<
    Array<{ dayDisplay: string; dateIso: string; groupName: string }>
  >([]);
  const [draggingPhotoId, setDraggingPhotoId] = useState<string | null>(null);
  const [dragOverGroupKey, setDragOverGroupKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const placeAttachInputRef = useRef<HTMLInputElement>(null);
  const attachTargetPhotoIdRef = useRef<string | null>(null);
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
      if (typeof window !== "undefined") {
        const focusId = new URLSearchParams(window.location.search).get("focus");
        if (focusId && tripPhotos.some((p) => p.id === focusId)) {
          setActivePhotoId(focusId);
        }
      }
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
    const base = onlyMissing ? missingPhotos : dateFilteredPhotos.filter((p) => !p.isDuplicate);
    const q = searchText.trim().toLowerCase();
    return base.filter((p) => {
      if (categoryFilter !== "all" && (p.category ?? "travel") !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        p.placeName,
        p.caption,
        p.fileName,
        p.groupName,
        p.provinceNew,
        p.provinceOld,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [onlyMissing, missingPhotos, dateFilteredPhotos, searchText, categoryFilter]);

  const hierarchy = useMemo(() => {
    const dayMap = new Map<
      string,
      {
        dayDisplay: string;
        dateIso: string;
        sortMs: number;
        groups: Map<string, MemoryPhoto[]>;
      }
    >();

    const sortedVisible = [...visiblePhotos].sort((a, b) =>
      sortDirection === "asc"
        ? a.capturedAtMs - b.capturedAtMs
        : b.capturedAtMs - a.capturedAtMs
    );

    for (const photo of sortedVisible) {
      const dayDisplay = formatDateDDMMYY(photo.capturedAtMs) || photo.dayKey;
      const groupName = (photo.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";

      let dayEntry = dayMap.get(dayDisplay);
      if (!dayEntry) {
        dayEntry = {
          dayDisplay,
          dateIso: toIsoDate(photo.capturedAtMs),
          sortMs: photo.capturedAtMs,
          groups: new Map<string, MemoryPhoto[]>(),
        };
        dayMap.set(dayDisplay, dayEntry);
      }

      const list = dayEntry.groups.get(groupName) ?? [];
      list.push(photo);
      dayEntry.groups.set(groupName, list);
    }

    for (const empty of keptEmptyGroups) {
      let dayEntry = dayMap.get(empty.dayDisplay);
      if (!dayEntry) {
        const parsedMs = new Date(`${empty.dateIso}T00:00:00`).getTime();
        dayEntry = {
          dayDisplay: empty.dayDisplay,
          dateIso: empty.dateIso,
          sortMs: Number.isNaN(parsedMs) ? 0 : parsedMs,
          groups: new Map<string, MemoryPhoto[]>(),
        };
        dayMap.set(empty.dayDisplay, dayEntry);
      }
      if (!dayEntry.groups.has(empty.groupName)) {
        dayEntry.groups.set(empty.groupName, []);
      }
    }

    const days = Array.from(dayMap.values()).sort((a, b) =>
      sortDirection === "asc" ? a.sortMs - b.sortMs : b.sortMs - a.sortMs
    );

    return days.map((day) => ({
      dayDisplay: day.dayDisplay,
      dateIso: day.dateIso,
      groups: Array.from(day.groups.entries()).map(([groupName, items]) => ({
        groupName,
        items,
      })),
    }));
  }, [visiblePhotos, keptEmptyGroups, sortDirection]);

  const storySlides = useMemo(() => expandPhotosToStorySlides(photos), [photos]);

  const provinceCount = useMemo(() => {
    const set = new Set(
      locatedPhotos
        .map((p) => p.provinceNew)
        .filter((name): name is string => Boolean(name && name !== "Ngoài Việt Nam"))
    );
    return set.size;
  }, [locatedPhotos]);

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

    try {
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

      const missingGpsCount = parsedAll.filter(
        (p) => p.latitude === null || p.longitude === null
      ).length;
      const unreadableHeicCount = parsedAll.filter(
        (p) => p.isHeic && !p.thumbnailUrl && !p.storyUrl
      ).length;
      const details: string[] = [];
      if (auto && auto.duplicateCount > 0) {
        details.push(`tự ẩn ${auto.duplicateCount} ảnh trùng`);
      }
      if (missingGpsCount > 0) {
        details.push(`${missingGpsCount} ảnh chưa có GPS`);
      }
      if (unreadableHeicCount > 0) {
        details.push(
          `${unreadableHeicCount} ảnh HEIC chưa hiển thị được trên trình duyệt này (nên dùng JPG hoặc Safari iOS)`
        );
      }
      showToast(
        details.length > 0
          ? `Đã thêm ${parsedAll.length} ảnh (${details.join(", ")}).`
          : `Đã thêm ${parsedAll.length} ảnh vào hành trình.`
      );
    } catch {
      showToast("Có lỗi khi đọc ảnh. Vui lòng thử lại.");
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleLoadSampleTrip() {
    const sample = createSampleDalatTrip(tripId);
    await savePhotosBatch(sample);
    await updateTripRecord(tripId, { title: "Đà Lạt 2 ngày 1 đêm" });
    await refreshFromDb(null);
    showToast("Đã nạp chuyến đi Đà Lạt mẫu.");
  }

  async function handleClearAll() {
    setPinTarget(null);
    setOnlyMissing(false);
    setKeptEmptyGroups([]);
    await clearTripPhotos(tripId);
    await refreshFromDb(null);
  }

  async function handleDeletePhoto(photoId: string) {
    const target = photos.find((p) => p.id === photoId) ?? null;
    await deletePhotoById(photoId);
    await refreshFromDb();
    if (target) {
      setUndoDeletedPhoto(target);
      showToast("Đã xóa điểm khỏi hành trình.");
    }
  }

  async function handleUndoDeletePhoto() {
    if (!undoDeletedPhoto) return;
    const restoreTarget = undoDeletedPhoto;
    setUndoDeletedPhoto(null);
    await savePhotosBatch([restoreTarget]);
    await refreshFromDb(restoreTarget.id);
    showToast("Đã khôi phục điểm vừa xóa.");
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
    galleryUrls?: string[];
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

  async function handleUpdateWeather(photoId: string, weatherLabel: string) {
    setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, weatherLabel } : p)));
    await updatePhotoFields(photoId, { weatherLabel });
  }

  async function handleUpdateAudio(photoId: string, audioUrl: string | null) {
    setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, audioUrl } : p)));
    await updatePhotoFields(photoId, { audioUrl });
  }

  async function handleMovePhotoToGroup(
    photoId: string,
    targetDateIso: string,
    targetDayDisplay: string,
    targetGroupName: string
  ) {
    const targetPhoto = photos.find((p) => p.id === photoId);
    if (!targetPhoto) return;

    const currentDay = formatDateDDMMYY(targetPhoto.capturedAtMs) || targetPhoto.dayKey;
    const currentGroup = (targetPhoto.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";
    if (currentDay === targetDayDisplay && currentGroup === targetGroupName) return;

    const changes: Partial<MemoryPhoto> = { groupName: targetGroupName };

    if (currentDay !== targetDayDisplay) {
      const oldDate = new Date(targetPhoto.capturedAtMs);
      const hh = String(oldDate.getHours()).padStart(2, "0");
      const min = String(oldDate.getMinutes()).padStart(2, "0");
      const nextMs = new Date(`${targetDateIso}T${hh}:${min}:00`).getTime();
      if (!Number.isNaN(nextMs)) {
        changes.capturedAtMs = nextMs;
        changes.capturedAtLabel = formatDateTimeDDMMYY(nextMs);
        changes.dayKey = targetDayDisplay;
      }
    }

    setPhotos((prev) => prev.map((p) => (p.id === photoId ? { ...p, ...changes } : p)));

    const remainingInSource = visiblePhotos.filter((p) => {
      if (p.id === photoId) return false;
      const pDay = formatDateDDMMYY(p.capturedAtMs) || p.dayKey;
      const pGroup = (p.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";
      return pDay === currentDay && pGroup === currentGroup;
    }).length;

    setKeptEmptyGroups((prev) => {
      let next = prev.filter(
        (g) => !(g.dayDisplay === targetDayDisplay && g.groupName === targetGroupName)
      );
      if (
        remainingInSource === 0 &&
        !next.some((g) => g.dayDisplay === currentDay && g.groupName === currentGroup)
      ) {
        next = [
          ...next,
          {
            dayDisplay: currentDay,
            dateIso: toIsoDate(targetPhoto.capturedAtMs),
            groupName: currentGroup,
          },
        ];
      }
      return next;
    });

    await updatePhotoFields(photoId, changes);
    showToast(
      `Đã chuyển "${targetPhoto.placeName || targetPhoto.fileName}" sang mục "${targetGroupName}".`
    );
  }

  async function handleToggleSortByTime() {
    const nextDir = sortDirection === "asc" ? "desc" : "asc";
    setSortDirection(nextDir);
    const sorted = await sortTripPhotosByTime(tripId, nextDir);
    setPhotos(sorted);
    showToast(
      nextDir === "asc"
        ? "Đã sắp xếp theo thời gian: Cũ → Mới."
        : "Đã sắp xếp theo thời gian: Mới → Cũ."
    );
  }

  function openGroupDateTimeEditor(dayDisplay: string, dateIso: string, group: { groupName: string; items: MemoryPhoto[] }) {
    const firstMs = group.items[0]?.capturedAtMs;
    if (firstMs !== undefined) {
      const d = new Date(firstMs);
      const hh = String(d.getHours()).padStart(2, "0");
      const min = String(d.getMinutes()).padStart(2, "0");
      setDraftDateIso(dateIso || toIsoDate(firstMs));
      setDraftTimeStr(`${hh}:${min}`);
    } else {
      setDraftDateIso(dateIso);
      setDraftTimeStr("12:00");
    }
    setEditingDateTime({
      kind: "group",
      dayDisplay,
      groupName: group.groupName,
      title: `Ngày giờ mục "${group.groupName}"`,
    });
  }

  function openPhotoDateTimeEditor(photo: MemoryPhoto) {
    const d = new Date(photo.capturedAtMs);
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    setDraftDateIso(toIsoDate(photo.capturedAtMs));
    setDraftTimeStr(`${hh}:${min}`);
    setEditingDateTime({
      kind: "photo",
      photoId: photo.id,
      title: `Ngày giờ "${photo.placeName || photo.fileName}"`,
    });
  }

  async function handleSaveDateTime(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDateTime || !draftDateIso) return;
    const safeTime = /^\d{2}:\d{2}$/.test(draftTimeStr) ? draftTimeStr : "12:00";
    const nextMs = new Date(`${draftDateIso}T${safeTime}:00`).getTime();
    if (Number.isNaN(nextMs)) return;

    const nextDayDisplay = formatDateDDMMYY(nextMs);
    if (editingDateTime.kind === "group") {
      setKeptEmptyGroups((prev) =>
        prev.map((g) =>
          g.dayDisplay === editingDateTime.dayDisplay && g.groupName === editingDateTime.groupName
            ? { ...g, dayDisplay: nextDayDisplay, dateIso: draftDateIso }
            : g
        )
      );
      await updateGroupDateTime(
        tripId,
        editingDateTime.dayDisplay,
        editingDateTime.groupName,
        nextMs
      );
    } else {
      await updatePhotoFields(editingDateTime.photoId, {
        capturedAtMs: nextMs,
        capturedAtLabel: formatDateTimeDDMMYY(nextMs),
        dayKey: nextDayDisplay,
        sortOrder: undefined,
      });
    }

    setEditingDateTime(null);
    await refreshFromDb();
    showToast(`Đã cập nhật thời gian thành ${formatDateTimeDDMMYY(nextMs)}.`);
  }

  async function handleCommitRenameGroup(dayDisplay: string, oldGroupName: string) {
    const next = editingGroupDraft.trim();
    setEditingGroupKey(null);
    if (!next || next === oldGroupName) return;
    setKeptEmptyGroups((prev) =>
      prev.map((g) =>
        g.dayDisplay === dayDisplay && g.groupName === oldGroupName
          ? { ...g, groupName: next }
          : g
      )
    );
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
    if (newUrls.length === 0) {
      showToast("Không đọc được ảnh đã chọn (trình duyệt chưa hỗ trợ định dạng này).");
      return;
    }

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

  async function handleDeleteGalleryPhoto(photoId: string, galleryIndex: number) {
    const target = photos.find((p) => p.id === photoId);
    if (!target) return;
    const gallery =
      target.galleryUrls && target.galleryUrls.length > 0
        ? target.galleryUrls
        : target.storyUrl || target.thumbnailUrl
          ? [target.storyUrl ?? target.thumbnailUrl!]
          : [];
    if (gallery.length <= 1 || galleryIndex < 0 || galleryIndex >= gallery.length) return;

    const nextGallery = gallery.filter((_, idx) => idx !== galleryIndex);
    const nextCover = nextGallery[0] ?? null;
    await updatePhotoFields(photoId, {
      galleryUrls: nextGallery,
      storyUrl: nextCover,
      thumbnailUrl: galleryIndex === 0 ? nextCover : target.thumbnailUrl ?? nextCover,
    });
    await refreshFromDb(photoId);
    showToast("Đã xóa ảnh khỏi điểm này.");
  }

  async function handleSetCoverPhoto(photoId: string, galleryIndex: number) {
    const target = photos.find((p) => p.id === photoId);
    if (!target) return;
    const gallery =
      target.galleryUrls && target.galleryUrls.length > 0
        ? target.galleryUrls
        : target.storyUrl || target.thumbnailUrl
          ? [target.storyUrl ?? target.thumbnailUrl!]
          : [];
    if (galleryIndex <= 0 || galleryIndex >= gallery.length) return;

    const chosen = gallery[galleryIndex];
    const reordered = [chosen, ...gallery.filter((_, idx) => idx !== galleryIndex)];
    await updatePhotoFields(photoId, {
      galleryUrls: reordered,
      storyUrl: chosen,
      thumbnailUrl: chosen,
    });
    await refreshFromDb(photoId);
    showToast("Đã đặt làm ảnh đại diện cho điểm này.");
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
      <header className="ios-safe-top flex shrink-0 flex-nowrap items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-3 pb-2.5 sm:px-4">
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
            className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:h-8 sm:px-2.5 sm:text-xs"
          >
            <MoreHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Thêm</span>
          </button>

          {moreMenuOpen && (
            <div
              role="menu"
              className="ui-pop-in absolute top-full right-0 z-50 mt-1.5 w-60 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-1.5 text-sm shadow-2xl sm:w-56 sm:text-xs"
            >
              <div className="flex items-center justify-between px-2.5 py-2 md:hidden">
                <span className="font-medium text-[var(--ink-secondary)]">Giao diện</span>
                <ThemeToggle />
              </div>

              {storySlides.length > 0 && (
                <Link
                  href={`/trips/${tripId}/story`}
                  onClick={() => setMoreMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2.5 font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] md:hidden"
                >
                  <Film className="h-4 w-4 text-[var(--accent-pine)]" />
                  Kể chuyện
                </Link>
              )}

              {photos.length > 0 && (
                <Link
                  href={`/trips/${tripId}/summary`}
                  onClick={() => setMoreMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2.5 font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] md:hidden"
                >
                  <Share2 className="h-4 w-4 text-[var(--accent-pine)]" />
                  Tổng kết &amp; Xuất
                </Link>
              )}

              <Link
                href="/settings"
                onClick={() => setMoreMenuOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-2.5 font-medium text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:py-2"
              >
                <Settings className="h-4 w-4 text-[var(--ink-muted)] sm:h-3.5 sm:w-3.5" />
                Cài đặt &amp; Riêng tư
              </Link>

              {photos.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setConfirmClearOpen(true);
                  }}
                  className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg border-t border-[var(--line-soft)] px-2.5 pt-2.5 pb-2.5 text-left font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] sm:pb-2"
                >
                  <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  Xóa hết điểm trong chuyến
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setConfirmDeleteTripOpen(true);
                }}
                className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg border-t border-[var(--line-soft)] px-2.5 pt-2.5 pb-2.5 text-left font-semibold text-[var(--danger)] hover:bg-[var(--danger-bg)] sm:pb-2"
              >
                <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                Xóa hành trình này
              </button>
            </div>
          )}
        </div>
      </header>

      <TripSubNav
        tripId={tripId}
        missingCount={
          photos.filter((p) => !p.isDuplicate && (p.latitude === null || p.longitude === null))
            .length
        }
        hasStory={storySlides.length > 0}
      />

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
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1.5 text-sm font-semibold text-[var(--accent-pine)] sm:px-2 sm:py-1 sm:text-xs"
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
            accept="image/*,.heic,.heif"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void importFiles(e.target.files);
            }}
          />
          <input
            ref={placeAttachInputRef}
            id="attach-place-photos-input"
            name="placePhotos"
            type="file"
            multiple
            accept="image/*,.heic,.heif"
            className="hidden"
            onChange={(e) => {
              const targetId = attachTargetPhotoIdRef.current;
              if (targetId && e.target.files && e.target.files.length > 0) {
                void handleAddPhotosToPlace(targetId, e.target.files);
              }
              e.target.value = "";
            }}
          />

          {photos.length > 0 && (
            <div className="flex flex-col gap-2 border-b border-[var(--line-soft)] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--accent-pine)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-60 sm:px-2.5 sm:py-2 sm:text-xs"
                >
                  <ImagePlus className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" />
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
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] sm:px-2.5 sm:py-2 sm:text-xs"
                >
                  <MapPinPlus className="h-4 w-4 shrink-0 text-[var(--accent-pine)] sm:h-3.5 sm:w-3.5" />
                  Thêm địa điểm
                </button>
              </div>

              <div
                className={`${
                  sheetState === "collapsed" ? "hidden md:flex" : "flex"
                } flex-col gap-2`}
              >
                <div className="flex items-center gap-1.5">
                  <div className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2 focus-within:border-[var(--accent-pine)]">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                    <input
                      id="sidebar-search-input"
                      type="text"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Tìm địa điểm, chú thích, tỉnh…"
                      aria-label="Tìm nhanh trong danh sách"
                      className="min-w-0 flex-1 bg-transparent text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                    />
                    {searchText && (
                      <button
                        type="button"
                        onClick={() => setSearchText("")}
                        aria-label="Xóa từ khóa"
                        className="flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:px-2.5 sm:py-1 sm:text-[11px] ${
                      categoryFilter === "all"
                        ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                        : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
                    }`}
                  >
                    Tất cả
                  </button>
                  {PLACE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setCategoryFilter((prev) => (prev === cat.id ? "all" : cat.id))
                      }
                      className={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors sm:px-2.5 sm:py-1 sm:text-[11px] ${
                        categoryFilter === cat.id
                          ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                          : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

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
                      className="h-9 shrink-0 cursor-pointer rounded-lg border border-[var(--line-soft)] px-2.5 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--paper-muted)] sm:h-8 sm:px-2 sm:text-[11px]"
                    >
                      Xóa
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleToggleSortByTime()}
                    title={
                      sortDirection === "asc"
                        ? "Đang xếp Cũ → Mới (bấm để đảo Mới → Cũ)"
                        : "Đang xếp Mới → Cũ (bấm để đảo Cũ → Mới)"
                    }
                    className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:h-8 sm:px-2 sm:text-[11px]"
                  >
                    <ArrowUpDown className="h-3 w-3 text-[var(--accent-pine)]" />
                    <span>{sortDirection === "asc" ? "Cũ→Mới" : "Mới→Cũ"}</span>
                  </button>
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
            className={`flex-1 overflow-y-auto overscroll-contain touch-pan-y px-3.5 py-3 transition-colors ${
              sheetState === "collapsed" ? "hidden md:block" : ""
            } ${isDragging ? "bg-[var(--accent-pine-bg)]" : ""}`}
          >
            {!isLoaded ? (
              <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
                Đang mở dữ liệu của bạn…
              </p>
            ) : photos.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <div className="w-28 overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[#f6efe3]">
                  <img
                    src="/assets/illustrations/empty-trip.jpg"
                    alt="Bắt đầu hành trình mới"
                    className="aspect-square w-full object-cover"
                  />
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
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--accent-pine)] px-4 py-3 text-sm font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 sm:py-2.5 sm:text-xs"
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
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-3 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] sm:py-2.5 sm:text-xs"
                  >
                    <MapPinPlus className="h-4 w-4 shrink-0 text-[var(--accent-pine)] sm:h-3.5 sm:w-3.5" />
                    Tạo mục &amp; địa điểm
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadSampleTrip}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-3 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] sm:py-2.5 sm:text-xs"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-amber)]" />
                    Xem thử chuyến đi Đà Lạt
                  </button>
                </div>
              </div>
            ) : hierarchy.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-8 text-center">
                <div className="w-24 overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[#f6efe3]">
                  <img
                    src="/assets/illustrations/empty-search.jpg"
                    alt="Không có địa điểm phù hợp"
                    className="aspect-square w-full object-cover"
                  />
                </div>
                <p className="mt-3 text-sm font-medium text-[var(--ink-secondary)] sm:text-xs">
                  Không có địa điểm nào trong mục lọc này.
                </p>
                {(searchText || categoryFilter !== "all" || dateFrom || dateTo || onlyMissing) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchText("");
                      setCategoryFilter("all");
                      setDateFrom("");
                      setDateTo("");
                      setOnlyMissing(false);
                    }}
                    className="mt-3 cursor-pointer rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:px-3 sm:py-1.5 sm:text-xs"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>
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
                              className="shrink-0 cursor-pointer whitespace-nowrap rounded-md bg-[var(--accent-amber-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-amber)] sm:px-2 sm:py-0.5 sm:text-[10px]"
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
                            className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded-md bg-[var(--paper-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--line-soft)] sm:px-2 sm:py-0.5 sm:text-[10px]"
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
                          const isDropTarget = dragOverGroupKey === groupEditKey;

                          return (
                            <div
                              key={groupEditKey}
                              onDragOver={(e) => {
                                if (!draggingPhotoId) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = "move";
                                if (dragOverGroupKey !== groupEditKey) {
                                  setDragOverGroupKey(groupEditKey);
                                }
                              }}
                              onDragLeave={(e) => {
                                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                  setDragOverGroupKey((prev) =>
                                    prev === groupEditKey ? null : prev
                                  );
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const droppedId =
                                  e.dataTransfer.getData("text/plain") || draggingPhotoId;
                                setDragOverGroupKey(null);
                                setDraggingPhotoId(null);
                                if (droppedId) {
                                  void handleMovePhotoToGroup(
                                    droppedId,
                                    day.dateIso,
                                    day.dayDisplay,
                                    group.groupName
                                  );
                                }
                              }}
                              className={`flex flex-col gap-1.5 rounded-xl p-1 transition-colors ${
                                isDropTarget
                                  ? "bg-[var(--accent-pine-bg)]/45 ring-2 ring-[var(--accent-pine)]"
                                  : ""
                              }`}
                            >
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
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openGroupDateTimeEditor(day.dayDisplay, day.dateIso, group)
                                      }
                                      className="cursor-pointer rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                                      title="Chỉnh ngày giờ của mục"
                                      aria-label="Chỉnh ngày giờ của mục"
                                    >
                                      <Clock className="h-2.5 w-2.5" />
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
                                  className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 whitespace-nowrap rounded px-2 py-1 text-xs font-semibold text-[var(--accent-pine)] hover:bg-[var(--accent-pine-bg)] sm:px-1.5 sm:py-0.5 sm:text-[10px]"
                                  title="Thêm địa điểm vào mục này"
                                >
                                  <Plus className="h-3 w-3" />
                                  Điểm
                                </button>
                              </div>

                              <div className="flex flex-col gap-1.5 border-l-2 border-[var(--line-soft)] pl-2.5">
                                {group.items.length === 0 && (
                                  <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--line-soft)] bg-[var(--paper-bg)]/60 px-2.5 py-2 text-[11px] text-[var(--ink-muted)]">
                                    <span>Mục trống — kéo điểm vào đây hoặc bấm + Điểm</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setKeptEmptyGroups((prev) =>
                                          prev.filter(
                                            (g) =>
                                              !(
                                                g.dayDisplay === day.dayDisplay &&
                                                g.groupName === group.groupName
                                              )
                                          )
                                        )
                                      }
                                      className="shrink-0 cursor-pointer rounded px-2 py-1 text-xs font-semibold text-[var(--ink-muted)] hover:bg-[var(--paper-muted)] hover:text-[var(--danger)] sm:px-1.5 sm:py-0.5 sm:text-[10px]"
                                      title="Xóa mục trống"
                                    >
                                      Xóa
                                    </button>
                                  </div>
                                )}
                                {group.items.map((photo, itemIdx) => {
                                  const hasGps =
                                    photo.latitude !== null && photo.longitude !== null;
                                  const isActive = photo.id === activePhotoId;
                                  const photoCount = photo.galleryUrls?.length ?? 0;
                                  const otherGroups = hierarchy.flatMap((d) =>
                                    d.groups
                                      .filter(
                                        (g) =>
                                          !(
                                            d.dayDisplay === day.dayDisplay &&
                                            g.groupName === group.groupName
                                          )
                                      )
                                      .map((g) => ({
                                        dateIso: d.dateIso,
                                        dayDisplay: d.dayDisplay,
                                        groupName: g.groupName,
                                      }))
                                  );

                                  return (
                                    <div
                                      key={photo.id}
                                      draggable
                                      onDragStart={(e) => {
                                        setDraggingPhotoId(photo.id);
                                        e.dataTransfer.setData("text/plain", photo.id);
                                        e.dataTransfer.effectAllowed = "move";
                                      }}
                                      onDragEnd={() => {
                                        setDraggingPhotoId(null);
                                        setDragOverGroupKey(null);
                                      }}
                                      onClick={() => {
                                        setActivePhotoId(photo.id);
                                      }}
                                      className={`group flex cursor-pointer items-center gap-2 rounded-xl border p-1.5 transition-colors ${
                                        draggingPhotoId === photo.id ? "opacity-50" : ""
                                      } ${
                                        isActive
                                          ? "border-[var(--accent-pine)] bg-[var(--paper-bg)]"
                                          : "border-[var(--line-soft)] bg-[var(--paper-card)] hover:bg-[var(--paper-bg)]"
                                      }`}
                                    >
                                      <span
                                        className="hidden shrink-0 cursor-grab text-[var(--ink-muted)] active:cursor-grabbing sm:inline-flex"
                                        title="Nắm kéo sang mục khác"
                                        aria-hidden="true"
                                      >
                                        <GripVertical className="h-3.5 w-3.5" />
                                      </span>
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
                                              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded bg-[var(--danger-bg)] px-2 py-1 text-xs font-medium text-[var(--danger)] sm:px-1.5 sm:py-0.5 sm:text-[10px]"
                                            >
                                              <MapPinOff className="h-3 w-3" />
                                              Gắn vị trí
                                            </button>
                                          )}
                                          {photoCount > 1 && (
                                            <span className="shrink-0 rounded bg-[var(--paper-muted)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--ink-secondary)]">
                                              {photoCount} ảnh
                                            </span>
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
                                            className="absolute right-0 bottom-full z-40 mb-1 w-52 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-1 text-sm shadow-xl sm:w-48 sm:text-xs"
                                          >
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setItemMenuPhotoId(null);
                                                attachTargetPhotoIdRef.current = photo.id;
                                                placeAttachInputRef.current?.click();
                                              }}
                                              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:py-1.5"
                                            >
                                              <ImagePlus className="h-4 w-4 text-[var(--accent-pine)] sm:h-3.5 sm:w-3.5" />
                                              Thêm ảnh vào điểm này
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setItemMenuPhotoId(null);
                                                openPhotoDateTimeEditor(photo);
                                              }}
                                              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:py-1.5"
                                            >
                                              <Clock className="h-4 w-4 text-[var(--accent-amber)] sm:h-3.5 sm:w-3.5" />
                                              Chỉnh ngày giờ
                                            </button>
                                            {otherGroups.length > 0 && (
                                              <div className="my-1 border-t border-[var(--line-soft)] pt-1">
                                                <p className="px-2.5 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)]">
                                                  Chuyển sang mục
                                                </p>
                                                <div className="max-h-28 overflow-y-auto">
                                                  {otherGroups.map((og) => (
                                                    <button
                                                      key={`${og.dayDisplay}::${og.groupName}`}
                                                      type="button"
                                                      onClick={() => {
                                                        setItemMenuPhotoId(null);
                                                        void handleMovePhotoToGroup(
                                                          photo.id,
                                                          og.dateIso,
                                                          og.dayDisplay,
                                                          og.groupName
                                                        );
                                                      }}
                                                      className="flex w-full cursor-pointer items-center gap-1.5 truncate rounded-lg px-2.5 py-1 text-left text-[11px] text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                                                    >
                                                      <FolderOpen className="h-3 w-3 shrink-0 text-[var(--accent-pine)]" />
                                                      <span className="truncate">
                                                        {og.groupName}
                                                        {og.dayDisplay !== day.dayDisplay
                                                          ? ` (${og.dayDisplay})`
                                                          : ""}
                                                      </span>
                                                    </button>
                                                  ))}
                                                </div>
                                              </div>
                                            )}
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
            onDeleteGalleryPhoto={(photoId, idx) => {
              void handleDeleteGalleryPhoto(photoId, idx);
            }}
            onSetCoverPhoto={(photoId, idx) => {
              void handleSetCoverPhoto(photoId, idx);
            }}
            onUpdateWeather={(photoId, weatherLabel) => {
              void handleUpdateWeather(photoId, weatherLabel);
            }}
            onUpdateAudio={(photoId, audioUrl) => {
              void handleUpdateAudio(photoId, audioUrl);
            }}
          />

          {locatedPhotos.length > 0 && !pinTarget && (
            <div className="pointer-events-none absolute top-[98px] left-3 z-20 inline-flex items-center gap-2.5 rounded-full border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] shadow-md tabular-nums sm:top-[58px] sm:left-4">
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
              className="absolute top-[98px] left-3 z-30 cursor-pointer rounded-full border border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] shadow-md hover:bg-[var(--paper-muted)] sm:top-14 sm:left-1/2 sm:-translate-x-1/2 sm:px-3.5 sm:py-1.5 sm:text-xs"
            >
              Hủy gắn vị trí
            </button>
          )}

          {(toast || undoDeletedPhoto) && (
            <div className="ui-pop-in absolute top-4 right-14 z-30 flex max-w-[calc(100vw-80px)] items-center gap-2.5 rounded-xl bg-[var(--cinema-toast)] px-3.5 py-2 text-xs font-medium text-[var(--on-accent)] shadow-lg">
              <span>{toast ?? "Đã xóa điểm khỏi hành trình."}</span>
              {undoDeletedPhoto && (
                <button
                  type="button"
                  onClick={() => void handleUndoDeletePhoto()}
                  className="shrink-0 cursor-pointer rounded-md bg-[var(--accent-mustard,#e8b04a)] px-2 py-0.5 text-xs font-bold text-[#2b2a33] hover:opacity-90"
                >
                  Hoàn tác
                </button>
              )}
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
      {editingDateTime && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-datetime-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs"
          onClick={() => setEditingDateTime(null)}
        >
          <form
            onSubmit={(e) => void handleSaveDateTime(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 shadow-2xl"
          >
            <h2 id="edit-datetime-title" className="truncate text-sm font-bold text-[var(--ink-primary)]">
              {editingDateTime.title}
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
              Chọn lại ngày và giờ để sắp xếp đúng thứ tự thời gian.
            </p>
            <div className="mt-3 space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold text-[var(--ink-secondary)]">
                  Ngày
                </label>
                <TailwindDatePicker
                  value={draftDateIso}
                  onChange={setDraftDateIso}
                  ariaLabel="Chọn ngày mới"
                  className="mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-datetime-time"
                  className="text-[11px] font-semibold text-[var(--ink-secondary)]"
                >
                  Giờ
                </label>
                <input
                  id="edit-datetime-time"
                  type="time"
                  value={draftTimeStr}
                  onChange={(e) => setDraftTimeStr(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 text-xs font-medium text-[var(--ink-primary)] tabular-nums focus:border-[var(--accent-pine)] focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDateTime(null)}
                className="cursor-pointer rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:px-3 sm:py-1.5 sm:text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] sm:px-3.5 sm:py-1.5 sm:text-xs"
              >
                Lưu thời gian
              </button>
            </div>
          </form>
        </div>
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
                className="cursor-pointer rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:px-3.5 sm:py-2 sm:text-xs"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClearOpen(false);
                  void handleClearAll();
                }}
                className="cursor-pointer rounded-xl bg-[var(--danger)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] sm:px-3.5 sm:py-2 sm:text-xs"
              >
                Xóa toàn bộ
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteTripOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-current-trip-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs"
          onClick={() => !deletingTrip && setConfirmDeleteTripOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="delete-current-trip-title"
              className="text-sm font-bold text-[var(--ink-primary)]"
            >
              Xóa hành trình &ldquo;{settings.tripTitle}&rdquo;?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
              Hành trình này cùng toàn bộ địa điểm và ảnh sẽ bị xóa vĩnh viễn khỏi trình duyệt.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingTrip}
                onClick={() => setConfirmDeleteTripOpen(false)}
                className="cursor-pointer rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] disabled:opacity-50 sm:px-3.5 sm:py-2 sm:text-xs"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingTrip}
                onClick={() => {
                  if (deletingTrip) return;
                  setDeletingTrip(true);
                  void deleteTripAndPhotos(tripId)
                    .then(() => {
                      router.replace("/trips");
                    })
                    .finally(() => {
                      setDeletingTrip(false);
                    });
                }}
                className="cursor-pointer rounded-xl bg-[var(--danger)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50 sm:px-3.5 sm:py-2 sm:text-xs"
              >
                {deletingTrip ? "Đang xóa…" : "Xóa hành trình"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

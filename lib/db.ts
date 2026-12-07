import Dexie, { type Table } from "dexie";

export type LocationSource = "exif" | "manual" | "none";

export type PlaceCategory = "travel" | "food" | "memory" | "home" | "other";

export const PLACE_CATEGORIES: Array<{
  id: PlaceCategory;
  label: string;
}> = [
  { id: "travel", label: "Du lịch" },
  { id: "food", label: "Ăn uống" },
  { id: "memory", label: "Kỷ niệm" },
  { id: "home", label: "Nhà & Quen thuộc" },
  { id: "other", label: "Khác" },
];

export function getCategoryLabel(category?: PlaceCategory): string {
  return PLACE_CATEGORIES.find((c) => c.id === category)?.label ?? "Du lịch";
}

export function formatDateDDMMYY(input: number | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yy = String(date.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

export function formatDateTimeDDMMYY(input: number | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${formatDateDDMMYY(date)} ${hh}:${min}`;
}

export function getGroupKey(photo: Pick<MemoryPhoto, "capturedAtMs" | "dayKey" | "groupName">): string {
  const day = formatDateDDMMYY(photo.capturedAtMs) || photo.dayKey;
  const group = (photo.groupName ?? "Mặc định").trim() || "Mặc định";
  return `${day}::${group}`;
}

export function isStandalonePlace(photo: MemoryPhoto): boolean {
  return Boolean(photo.isStandalone) || photo.id.startsWith("place-");
}

export interface MemoryPhoto {
  id: string;
  fileName: string;
  fileSizeKB: number;
  isHeic: boolean;
  capturedAtMs: number;
  capturedAtLabel: string;
  dayKey: string;
  groupName?: string;
  latitude: number | null;
  longitude: number | null;
  camera: string | null;
  thumbnailUrl: string | null;
  storyUrl: string | null;
  galleryUrls?: string[];
  locationSource: LocationSource;
  placeName?: string;
  category?: PlaceCategory;
  isStandalone?: boolean;
  caption?: string;
  chapter?: string;
  provinceNew?: string | null;
  provinceOld?: string | null;
  isDuplicate?: boolean;
}

export interface TripSettings {
  id: string;
  tripTitle: string;
  homeLat: number | null;
  homeLng: number | null;
  privacyBlurEnabled: boolean;
  blurRadiusKm: number;
}

export const DEFAULT_TRIP_SETTINGS: TripSettings = {
  id: "default",
  tripTitle: "Hành trình ký ức của mình",
  homeLat: null,
  homeLng: null,
  privacyBlurEnabled: true,
  blurRadiusKm: 1,
};

class MemoryMapDatabase extends Dexie {
  photos!: Table<MemoryPhoto, string>;
  settings!: Table<TripSettings, string>;

  constructor() {
    super("memory-map-local-db");
    this.version(1).stores({
      photos: "id, capturedAtMs, dayKey, locationSource",
    });
    this.version(2).stores({
      photos: "id, capturedAtMs, dayKey, locationSource, chapter, provinceNew",
      settings: "id",
    });
  }
}

export const db = new MemoryMapDatabase();

export async function getAllPhotosSorted(): Promise<MemoryPhoto[]> {
  return db.photos.orderBy("capturedAtMs").toArray();
}

export async function savePhotosBatch(photos: MemoryPhoto[]): Promise<void> {
  if (photos.length === 0) return;
  await db.photos.bulkPut(photos);
}

export async function updatePhotoFields(
  photoId: string,
  changes: Partial<MemoryPhoto>
): Promise<void> {
  await db.photos.update(photoId, changes);
}

export async function assignLocationToPhoto(
  photoId: string,
  latitude: number,
  longitude: number,
  provinceNew?: string | null,
  provinceOld?: string | null
): Promise<void> {
  await db.photos.update(photoId, {
    latitude,
    longitude,
    locationSource: "manual",
    ...(provinceNew !== undefined ? { provinceNew } : {}),
    ...(provinceOld !== undefined ? { provinceOld } : {}),
  });
}

export async function assignLocationToDay(
  dayKey: string,
  latitude: number,
  longitude: number,
  onlyMissing = true,
  provinceNew?: string | null,
  provinceOld?: string | null
): Promise<number> {
  const allPhotos = await db.photos.toArray();
  const dayPhotos = allPhotos.filter(
    (p) => p.dayKey === dayKey || formatDateDDMMYY(p.capturedAtMs) === dayKey
  );
  const targets = onlyMissing
    ? dayPhotos.filter((p) => p.latitude === null || p.longitude === null)
    : dayPhotos;

  await db.photos.bulkPut(
    targets.map((p) => ({
      ...p,
      latitude,
      longitude,
      locationSource: "manual" as const,
      ...(provinceNew !== undefined ? { provinceNew } : {}),
      ...(provinceOld !== undefined ? { provinceOld } : {}),
    }))
  );

  return targets.length;
}

export async function deletePhotoById(photoId: string): Promise<void> {
  await db.photos.delete(photoId);
}

export async function createManualPlace(params: {
  placeName: string;
  groupName: string;
  dateMs?: number;
  category?: PlaceCategory;
  caption?: string;
  latitude: number;
  longitude: number;
  provinceNew?: string | null;
  provinceOld?: string | null;
  thumbnailUrl?: string | null;
  storyUrl?: string | null;
}): Promise<MemoryPhoto> {
  const targetDate = params.dateMs ? new Date(params.dateMs) : new Date();
  const ddmm = formatDateDDMMYY(targetDate);
  const cleanGroup = params.groupName.trim() || "Mặc định";

  const entry: MemoryPhoto = {
    id: `place-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fileName: params.placeName,
    placeName: params.placeName,
    groupName: cleanGroup,
    category: params.category ?? "travel",
    caption: params.caption?.trim() || undefined,
    fileSizeKB: 0,
    isHeic: false,
    capturedAtMs: targetDate.getTime(),
    capturedAtLabel: formatDateTimeDDMMYY(targetDate),
    dayKey: ddmm,
    latitude: params.latitude,
    longitude: params.longitude,
    camera: null,
    thumbnailUrl: params.thumbnailUrl ?? null,
    storyUrl: params.storyUrl ?? null,
    galleryUrls: params.storyUrl ? [params.storyUrl] : [],
    locationSource: "manual",
    isStandalone: true,
    provinceNew: params.provinceNew ?? null,
    provinceOld: params.provinceOld ?? null,
  };

  await db.photos.put(entry);
  return entry;
}

export async function renameGroupInDay(
  dayDisplay: string,
  oldGroupName: string,
  newGroupName: string
): Promise<void> {
  const trimmed = newGroupName.trim();
  if (!trimmed) return;
  const all = await db.photos.toArray();
  const targets = all.filter(
    (p) =>
      (formatDateDDMMYY(p.capturedAtMs) || p.dayKey) === dayDisplay &&
      (p.groupName?.trim() || "Mặc định") === oldGroupName
  );
  if (targets.length === 0) return;
  await db.photos.bulkPut(targets.map((p) => ({ ...p, groupName: trimmed })));
}

export async function clearAllPhotos(): Promise<void> {
  await db.photos.clear();
}

export async function getTripSettings(): Promise<TripSettings> {
  const saved = await db.settings.get("default");
  return saved ?? DEFAULT_TRIP_SETTINGS;
}

export async function saveTripSettings(partial: Partial<TripSettings>): Promise<TripSettings> {
  const current = await getTripSettings();
  const next: TripSettings = { ...current, ...partial, id: "default" };
  await db.settings.put(next);
  return next;
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  settings: TripSettings;
  photos: MemoryPhoto[];
}

export async function exportBackupPayload(): Promise<BackupPayload> {
  const [settings, photos] = await Promise.all([getTripSettings(), getAllPhotosSorted()]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    photos,
  };
}

export async function importBackupPayload(payload: BackupPayload): Promise<number> {
  if (!payload || !Array.isArray(payload.photos)) {
    throw new Error("File sao lưu không đúng định dạng.");
  }
  await db.transaction("rw", db.photos, db.settings, async () => {
    await db.photos.clear();
    if (payload.photos.length > 0) {
      await db.photos.bulkPut(payload.photos);
    }
    if (payload.settings) {
      await db.settings.put({ ...DEFAULT_TRIP_SETTINGS, ...payload.settings, id: "default" });
    }
  });
  return payload.photos.length;
}

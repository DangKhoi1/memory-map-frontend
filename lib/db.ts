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

export function toIsoDate(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getGroupKey(
  photo: Pick<MemoryPhoto, "capturedAtMs" | "dayKey" | "groupName">
): string {
  const day = formatDateDDMMYY(photo.capturedAtMs) || photo.dayKey;
  const group = (photo.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";
  return `${day}::${group}`;
}

export function isStandalonePlace(photo: MemoryPhoto): boolean {
  return Boolean(photo.isStandalone) || photo.id.startsWith("place-");
}

export function expandPhotosToStorySlides(photos: MemoryPhoto[]): MemoryPhoto[] {
  const result: MemoryPhoto[] = [];
  for (const photo of photos) {
    if (photo.isDuplicate) continue;
    const urls =
      photo.galleryUrls && photo.galleryUrls.length > 0
        ? photo.galleryUrls
        : photo.storyUrl || photo.thumbnailUrl
          ? [photo.storyUrl ?? photo.thumbnailUrl!]
          : [];
    urls.forEach((url, idx) => {
      result.push({
        ...photo,
        id: idx === 0 ? photo.id : `${photo.id}::gallery-${idx}`,
        storyUrl: url,
        thumbnailUrl: idx === 0 ? (photo.thumbnailUrl ?? url) : url,
      });
    });
  }
  return result;
}

export interface TripRecord {
  id: string;
  title: string;
  createdAtMs: number;
  updatedAtMs: number;
  homeLat: number | null;
  homeLng: number | null;
  privacyBlurEnabled: boolean;
  blurRadiusKm: number;
}

export interface MemoryPhoto {
  id: string;
  tripId: string;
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
  sortOrder?: number;
  caption?: string;
  chapter?: string;
  provinceNew?: string | null;
  provinceOld?: string | null;
  weatherLabel?: string | null;
  audioUrl?: string | null;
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

export const DEFAULT_TRIP_ID = "trip-default";

export const DEFAULT_TRIP_SETTINGS: TripSettings = {
  id: DEFAULT_TRIP_ID,
  tripTitle: "Hành trình ký ức của mình",
  homeLat: null,
  homeLng: null,
  privacyBlurEnabled: true,
  blurRadiusKm: 1,
};

class MemoryMapDatabase extends Dexie {
  trips!: Table<TripRecord, string>;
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
    this.version(3)
      .stores({
        trips: "id, updatedAtMs, createdAtMs",
        photos: "id, tripId, capturedAtMs, dayKey, locationSource, groupName, provinceNew",
        settings: "id",
      })
      .upgrade(async (tx) => {
        const photosTable = tx.table<MemoryPhoto>("photos");
        const tripsTable = tx.table<TripRecord>("trips");
        const settingsTable = tx.table<TripSettings>("settings");

        const existingPhotos = await photosTable.toArray();
        const legacySettings = await settingsTable.get("default");

        if (existingPhotos.length > 0 || legacySettings) {
          const now = Date.now();
          await tripsTable.put({
            id: DEFAULT_TRIP_ID,
            title: legacySettings?.tripTitle || "Hành trình ký ức của mình",
            createdAtMs: now,
            updatedAtMs: now,
            homeLat: legacySettings?.homeLat ?? null,
            homeLng: legacySettings?.homeLng ?? null,
            privacyBlurEnabled: legacySettings?.privacyBlurEnabled ?? true,
            blurRadiusKm: legacySettings?.blurRadiusKm ?? 1,
          });

          const toMigrate = existingPhotos.filter((p) => !p.tripId);
          if (toMigrate.length > 0) {
            await photosTable.bulkPut(
              toMigrate.map((p) => ({ ...p, tripId: DEFAULT_TRIP_ID }))
            );
          }
        }
      });
  }
}

export const db = new MemoryMapDatabase();

export async function getAllTrips(): Promise<TripRecord[]> {
  return db.trips.orderBy("updatedAtMs").reverse().toArray();
}

export async function getTripLibraryData(): Promise<
  Array<{ trip: TripRecord; photos: MemoryPhoto[] }>
> {
  const [trips, allPhotos] = await Promise.all([
    db.trips.orderBy("updatedAtMs").reverse().toArray(),
    db.photos.toArray(),
  ]);
  const byTrip = new Map<string, MemoryPhoto[]>();
  for (const photo of allPhotos) {
    const list = byTrip.get(photo.tripId) ?? [];
    list.push(photo);
    byTrip.set(photo.tripId, list);
  }
  return trips.map((trip) => {
    const photos = (byTrip.get(trip.id) ?? []).sort(
      (a, b) => (a.sortOrder ?? a.capturedAtMs) - (b.sortOrder ?? b.capturedAtMs)
    );
    return { trip, photos };
  });
}

export async function getTripById(tripId: string): Promise<TripRecord | undefined> {
  return db.trips.get(tripId);
}

export async function createTrip(title: string, customId?: string): Promise<TripRecord> {
  const now = Date.now();
  const trip: TripRecord = {
    id: customId ?? `trip-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: title.trim() || "Hành trình mới",
    createdAtMs: now,
    updatedAtMs: now,
    homeLat: null,
    homeLng: null,
    privacyBlurEnabled: true,
    blurRadiusKm: 1,
  };
  await db.trips.put(trip);
  return trip;
}

export async function updateTripRecord(
  tripId: string,
  changes: Partial<TripRecord>
): Promise<TripRecord | undefined> {
  await db.trips.update(tripId, { ...changes, updatedAtMs: Date.now() });
  return db.trips.get(tripId);
}

export async function deleteTripAndPhotos(tripId: string): Promise<void> {
  await db.transaction("rw", db.trips, db.photos, async () => {
    await db.photos.where("tripId").equals(tripId).delete();
    await db.trips.delete(tripId);
  });
}

export async function getPhotosByTripId(tripId: string): Promise<MemoryPhoto[]> {
  const list = await db.photos.where("tripId").equals(tripId).toArray();
  return list.sort(
    (a, b) => (a.sortOrder ?? a.capturedAtMs) - (b.sortOrder ?? b.capturedAtMs)
  );
}

export async function swapPhotoOrder(
  first: MemoryPhoto,
  second: MemoryPhoto
): Promise<void> {
  const firstOrder = first.sortOrder ?? first.capturedAtMs;
  const secondOrder = second.sortOrder ?? second.capturedAtMs;
  const normalizedFirst = firstOrder === secondOrder ? firstOrder - 1 : firstOrder;
  const normalizedSecond = firstOrder === secondOrder ? secondOrder + 1 : secondOrder;

  await db.transaction("rw", db.photos, async () => {
    await db.photos.update(first.id, { sortOrder: normalizedSecond });
    await db.photos.update(second.id, { sortOrder: normalizedFirst });
  });
}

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
  tripId: string,
  dayKey: string,
  latitude: number,
  longitude: number,
  onlyMissing = true,
  provinceNew?: string | null,
  provinceOld?: string | null
): Promise<number> {
  const tripPhotos = await db.photos.where("tripId").equals(tripId).toArray();
  const dayPhotos = tripPhotos.filter(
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

export async function clearTripPhotos(tripId: string): Promise<void> {
  await db.photos.where("tripId").equals(tripId).delete();
}

export async function createManualPlace(params: {
  tripId: string;
  placeName: string;
  groupName: string;
  dateMs?: number;
  category?: PlaceCategory;
  caption?: string;
  latitude: number | null;
  longitude: number | null;
  provinceNew?: string | null;
  provinceOld?: string | null;
  thumbnailUrl?: string | null;
  storyUrl?: string | null;
  galleryUrls?: string[];
}): Promise<MemoryPhoto> {
  const targetDate = params.dateMs ? new Date(params.dateMs) : new Date();
  const ddmm = formatDateDDMMYY(targetDate);
  const cleanGroup = params.groupName.trim() || "Mục mới";

  const entry: MemoryPhoto = {
    id: `place-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tripId: params.tripId,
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
    galleryUrls:
      params.galleryUrls && params.galleryUrls.length > 0
        ? params.galleryUrls
        : params.storyUrl
          ? [params.storyUrl]
          : [],
    locationSource:
      params.latitude !== null && params.longitude !== null ? "manual" : "none",
    isStandalone: true,
    provinceNew: params.provinceNew ?? null,
    provinceOld: params.provinceOld ?? null,
  };

  await db.photos.put(entry);
  return entry;
}

export async function renameGroupInDay(
  tripId: string,
  dayDisplay: string,
  oldGroupName: string,
  newGroupName: string
): Promise<void> {
  const trimmed = newGroupName.trim();
  if (!trimmed) return;
  const all = await db.photos.where("tripId").equals(tripId).toArray();
  const targets = all.filter(
    (p) =>
      (formatDateDDMMYY(p.capturedAtMs) || p.dayKey) === dayDisplay &&
      (p.groupName?.trim() || "Chuyến đi chính") === oldGroupName
  );
  if (targets.length === 0) return;
  await db.photos.bulkPut(targets.map((p) => ({ ...p, groupName: trimmed })));
}

export async function updateGroupDateTime(
  tripId: string,
  dayDisplay: string,
  groupName: string,
  newDateTimeMs: number
): Promise<void> {
  const all = await db.photos.where("tripId").equals(tripId).toArray();
  const targets = all
    .filter(
      (p) =>
        (formatDateDDMMYY(p.capturedAtMs) || p.dayKey) === dayDisplay &&
        (p.groupName?.trim() || "Chuyến đi chính") === groupName
    )
    .sort((a, b) => a.capturedAtMs - b.capturedAtMs);
  if (targets.length === 0) return;

  const baseMs = targets[0].capturedAtMs;
  const nextDayKey = formatDateDDMMYY(newDateTimeMs);

  await db.photos.bulkPut(
    targets.map((p, idx) => {
      // Giữ khoảng cách phút tương đối nếu cùng ngày, tối thiểu tăng 1 phút để không trùng thứ tự
      const offsetMs = Math.max(idx * 60_000, p.capturedAtMs - baseMs);
      const nextMs = idx === 0 ? newDateTimeMs : newDateTimeMs + offsetMs;
      return {
        ...p,
        capturedAtMs: nextMs,
        capturedAtLabel: formatDateTimeDDMMYY(nextMs),
        dayKey: formatDateDDMMYY(nextMs) || nextDayKey,
        sortOrder: undefined,
      };
    })
  );
}

export async function sortTripPhotosByTime(
  tripId: string,
  direction: "asc" | "desc" = "asc"
): Promise<MemoryPhoto[]> {
  const all = await db.photos.where("tripId").equals(tripId).toArray();
  const sorted = [...all].sort((a, b) =>
    direction === "asc" ? a.capturedAtMs - b.capturedAtMs : b.capturedAtMs - a.capturedAtMs
  );
  if (sorted.length > 0) {
    await db.photos.bulkPut(
      sorted.map((p, idx) => ({
        ...p,
        sortOrder: idx + 1,
      }))
    );
  }
  return sorted;
}

export function tripRecordToSettings(trip?: TripRecord): TripSettings {
  if (!trip) return DEFAULT_TRIP_SETTINGS;
  return {
    id: trip.id,
    tripTitle: trip.title,
    homeLat: trip.homeLat,
    homeLng: trip.homeLng,
    privacyBlurEnabled: trip.privacyBlurEnabled,
    blurRadiusKm: trip.blurRadiusKm,
  };
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  settings: TripSettings;
  photos: MemoryPhoto[];
}

export async function exportTripBackupPayload(tripId: string): Promise<BackupPayload> {
  const [trip, photos] = await Promise.all([getTripById(tripId), getPhotosByTripId(tripId)]);
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: tripRecordToSettings(trip),
    photos,
  };
}

export function isSafeMediaUrl(url: unknown): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("data:audio/") ||
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    (trimmed.startsWith("/") && !trimmed.startsWith("//"))
  );
}

function isValidPhotoRecord(value: unknown): value is MemoryPhoto {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<MemoryPhoto>;
  return (
    typeof p.id === "string" &&
    p.id.trim().length > 0 &&
    typeof p.capturedAtMs === "number" &&
    Number.isFinite(p.capturedAtMs) &&
    typeof p.dayKey === "string"
  );
}

function isValidTripRecord(value: unknown): value is TripRecord {
  if (!value || typeof value !== "object") return false;
  const t = value as Partial<TripRecord>;
  return (
    typeof t.id === "string" &&
    t.id.trim().length > 0 &&
    typeof t.title === "string" &&
    typeof t.createdAtMs === "number" &&
    Number.isFinite(t.createdAtMs)
  );
}

function sanitizePhotoMediaUrls(photo: MemoryPhoto): MemoryPhoto {
  return {
    ...photo,
    thumbnailUrl: isSafeMediaUrl(photo.thumbnailUrl) ? photo.thumbnailUrl : null,
    storyUrl: isSafeMediaUrl(photo.storyUrl) ? photo.storyUrl : null,
    audioUrl: isSafeMediaUrl(photo.audioUrl) ? photo.audioUrl : null,
    galleryUrls: Array.isArray(photo.galleryUrls)
      ? photo.galleryUrls.filter((u) => isSafeMediaUrl(u))
      : photo.galleryUrls,
  };
}

export function validateTripBackupPayload(payload: unknown): payload is BackupPayload {
  if (!payload || typeof payload !== "object") return false;
  const candidate = payload as Partial<BackupPayload>;
  return (
    Array.isArray(candidate.photos) &&
    candidate.photos.every((p) => isValidPhotoRecord(p))
  );
}

export function validateFullLibraryBackupPayload(
  payload: unknown
): payload is FullLibraryBackupPayload {
  if (!payload || typeof payload !== "object") return false;
  const candidate = payload as Partial<FullLibraryBackupPayload>;
  return (
    candidate.kind === "memory-map-full-library" &&
    Array.isArray(candidate.trips) &&
    Array.isArray(candidate.photos) &&
    candidate.trips.every((t) => isValidTripRecord(t)) &&
    candidate.photos.every((p) => isValidPhotoRecord(p))
  );
}

export async function importTripBackupPayload(
  tripId: string,
  payload: BackupPayload
): Promise<number> {
  if (!validateTripBackupPayload(payload)) {
    throw new Error("File sao lưu không đúng định dạng.");
  }
  const safePhotos = payload.photos.map((p) =>
    sanitizePhotoMediaUrls({ ...p, tripId })
  );
  await db.transaction("rw", db.photos, db.trips, async () => {
    await db.photos.where("tripId").equals(tripId).delete();
    if (safePhotos.length > 0) {
      await db.photos.bulkPut(safePhotos);
    }
    if (payload.settings && typeof payload.settings === "object") {
      await db.trips.update(tripId, {
        title: typeof payload.settings.tripTitle === "string" ? payload.settings.tripTitle : "Hành trình",
        homeLat: typeof payload.settings.homeLat === "number" ? payload.settings.homeLat : null,
        homeLng: typeof payload.settings.homeLng === "number" ? payload.settings.homeLng : null,
        privacyBlurEnabled: Boolean(payload.settings.privacyBlurEnabled),
        blurRadiusKm:
          typeof payload.settings.blurRadiusKm === "number" && payload.settings.blurRadiusKm > 0
            ? payload.settings.blurRadiusKm
            : 1,
        updatedAtMs: Date.now(),
      });
    }
  });
  return safePhotos.length;
}

export interface BackupTimeCapsule {
  id: string;
  title: string;
  message: string;
  unlockDateIso: string;
  createdAtMs: number;
}

export interface FullLibraryBackupPayload {
  version: number;
  kind: "memory-map-full-library";
  exportedAt: string;
  trips: TripRecord[];
  photos: MemoryPhoto[];
  timeCapsules?: BackupTimeCapsule[];
}

export async function exportFullLibraryBackup(): Promise<FullLibraryBackupPayload> {
  const [trips, photos] = await Promise.all([
    db.trips.orderBy("updatedAtMs").reverse().toArray(),
    db.photos.toArray(),
  ]);
  return {
    version: 3,
    kind: "memory-map-full-library",
    exportedAt: new Date().toISOString(),
    trips,
    photos,
  };
}

export async function importFullLibraryBackup(
  payload: FullLibraryBackupPayload
): Promise<{ tripCount: number; photoCount: number }> {
  if (!validateFullLibraryBackupPayload(payload)) {
    throw new Error("File sao lưu toàn bộ thư viện không đúng định dạng.");
  }

  const safePhotos = payload.photos.map((p) => sanitizePhotoMediaUrls(p));

  await db.transaction("rw", db.trips, db.photos, async () => {
    if (payload.trips.length > 0) {
      await db.trips.bulkPut(payload.trips);
    }
    if (safePhotos.length > 0) {
      await db.photos.bulkPut(safePhotos);
    }
  });

  return {
    tripCount: payload.trips.length,
    photoCount: safePhotos.length,
  };
}

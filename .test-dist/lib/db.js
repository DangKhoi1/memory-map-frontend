"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = exports.DEFAULT_TRIP_SETTINGS = exports.DEFAULT_TRIP_ID = exports.PLACE_CATEGORIES = void 0;
exports.getCategoryLabel = getCategoryLabel;
exports.formatDateDDMMYY = formatDateDDMMYY;
exports.formatDateTimeDDMMYY = formatDateTimeDDMMYY;
exports.toIsoDate = toIsoDate;
exports.getGroupKey = getGroupKey;
exports.isStandalonePlace = isStandalonePlace;
exports.expandPhotosToStorySlides = expandPhotosToStorySlides;
exports.getAllTrips = getAllTrips;
exports.getTripLibraryData = getTripLibraryData;
exports.getTripById = getTripById;
exports.createTrip = createTrip;
exports.updateTripRecord = updateTripRecord;
exports.deleteTripAndPhotos = deleteTripAndPhotos;
exports.getPhotosByTripId = getPhotosByTripId;
exports.swapPhotoOrder = swapPhotoOrder;
exports.getAllPhotosSorted = getAllPhotosSorted;
exports.savePhotosBatch = savePhotosBatch;
exports.updatePhotoFields = updatePhotoFields;
exports.assignLocationToPhoto = assignLocationToPhoto;
exports.assignLocationToDay = assignLocationToDay;
exports.deletePhotoById = deletePhotoById;
exports.clearTripPhotos = clearTripPhotos;
exports.createManualPlace = createManualPlace;
exports.renameGroupInDay = renameGroupInDay;
exports.updateGroupDateTime = updateGroupDateTime;
exports.sortTripPhotosByTime = sortTripPhotosByTime;
exports.tripRecordToSettings = tripRecordToSettings;
exports.exportTripBackupPayload = exportTripBackupPayload;
exports.isSafeMediaUrl = isSafeMediaUrl;
exports.validateTripBackupPayload = validateTripBackupPayload;
exports.validateFullLibraryBackupPayload = validateFullLibraryBackupPayload;
exports.importTripBackupPayload = importTripBackupPayload;
exports.exportFullLibraryBackup = exportFullLibraryBackup;
exports.importFullLibraryBackup = importFullLibraryBackup;
const dexie_1 = __importDefault(require("dexie"));
exports.PLACE_CATEGORIES = [
    { id: "travel", label: "Du lịch" },
    { id: "food", label: "Ăn uống" },
    { id: "memory", label: "Kỷ niệm" },
    { id: "home", label: "Nhà & Quen thuộc" },
    { id: "other", label: "Khác" },
];
function getCategoryLabel(category) {
    return exports.PLACE_CATEGORIES.find((c) => c.id === category)?.label ?? "Du lịch";
}
function formatDateDDMMYY(input) {
    const date = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(date.getTime()))
        return "";
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const yy = String(date.getFullYear()).slice(-2);
    return `${dd}/${mm}/${yy}`;
}
function formatDateTimeDDMMYY(input) {
    const date = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(date.getTime()))
        return "";
    const hh = String(date.getHours()).padStart(2, "0");
    const min = String(date.getMinutes()).padStart(2, "0");
    return `${formatDateDDMMYY(date)} ${hh}:${min}`;
}
function toIsoDate(ms) {
    const d = new Date(ms);
    if (Number.isNaN(d.getTime()))
        return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}
function getGroupKey(photo) {
    const day = formatDateDDMMYY(photo.capturedAtMs) || photo.dayKey;
    const group = (photo.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";
    return `${day}::${group}`;
}
function isStandalonePlace(photo) {
    return Boolean(photo.isStandalone) || photo.id.startsWith("place-");
}
function expandPhotosToStorySlides(photos) {
    const result = [];
    for (const photo of photos) {
        if (photo.isDuplicate)
            continue;
        const urls = photo.galleryUrls && photo.galleryUrls.length > 0
            ? photo.galleryUrls
            : photo.storyUrl || photo.thumbnailUrl
                ? [photo.storyUrl ?? photo.thumbnailUrl]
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
exports.DEFAULT_TRIP_ID = "trip-default";
exports.DEFAULT_TRIP_SETTINGS = {
    id: exports.DEFAULT_TRIP_ID,
    tripTitle: "Hành trình ký ức của mình",
    homeLat: null,
    homeLng: null,
    privacyBlurEnabled: true,
    blurRadiusKm: 1,
};
class MemoryMapDatabase extends dexie_1.default {
    trips;
    photos;
    settings;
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
            const photosTable = tx.table("photos");
            const tripsTable = tx.table("trips");
            const settingsTable = tx.table("settings");
            const existingPhotos = await photosTable.toArray();
            const legacySettings = await settingsTable.get("default");
            if (existingPhotos.length > 0 || legacySettings) {
                const now = Date.now();
                await tripsTable.put({
                    id: exports.DEFAULT_TRIP_ID,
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
                    await photosTable.bulkPut(toMigrate.map((p) => ({ ...p, tripId: exports.DEFAULT_TRIP_ID })));
                }
            }
        });
    }
}
exports.db = new MemoryMapDatabase();
async function getAllTrips() {
    return exports.db.trips.orderBy("updatedAtMs").reverse().toArray();
}
async function getTripLibraryData() {
    const [trips, allPhotos] = await Promise.all([
        exports.db.trips.orderBy("updatedAtMs").reverse().toArray(),
        exports.db.photos.toArray(),
    ]);
    const byTrip = new Map();
    for (const photo of allPhotos) {
        const list = byTrip.get(photo.tripId) ?? [];
        list.push(photo);
        byTrip.set(photo.tripId, list);
    }
    return trips.map((trip) => {
        const photos = (byTrip.get(trip.id) ?? []).sort((a, b) => (a.sortOrder ?? a.capturedAtMs) - (b.sortOrder ?? b.capturedAtMs));
        return { trip, photos };
    });
}
async function getTripById(tripId) {
    return exports.db.trips.get(tripId);
}
async function createTrip(title, customId) {
    const now = Date.now();
    const trip = {
        id: customId ?? `trip-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim() || "Hành trình mới",
        createdAtMs: now,
        updatedAtMs: now,
        homeLat: null,
        homeLng: null,
        privacyBlurEnabled: true,
        blurRadiusKm: 1,
    };
    await exports.db.trips.put(trip);
    return trip;
}
async function updateTripRecord(tripId, changes) {
    await exports.db.trips.update(tripId, { ...changes, updatedAtMs: Date.now() });
    return exports.db.trips.get(tripId);
}
async function deleteTripAndPhotos(tripId) {
    await exports.db.transaction("rw", exports.db.trips, exports.db.photos, async () => {
        await exports.db.photos.where("tripId").equals(tripId).delete();
        await exports.db.trips.delete(tripId);
    });
}
async function getPhotosByTripId(tripId) {
    const list = await exports.db.photos.where("tripId").equals(tripId).toArray();
    return list.sort((a, b) => (a.sortOrder ?? a.capturedAtMs) - (b.sortOrder ?? b.capturedAtMs));
}
async function swapPhotoOrder(first, second) {
    const firstOrder = first.sortOrder ?? first.capturedAtMs;
    const secondOrder = second.sortOrder ?? second.capturedAtMs;
    const normalizedFirst = firstOrder === secondOrder ? firstOrder - 1 : firstOrder;
    const normalizedSecond = firstOrder === secondOrder ? secondOrder + 1 : secondOrder;
    await exports.db.transaction("rw", exports.db.photos, async () => {
        await exports.db.photos.update(first.id, { sortOrder: normalizedSecond });
        await exports.db.photos.update(second.id, { sortOrder: normalizedFirst });
    });
}
async function getAllPhotosSorted() {
    return exports.db.photos.orderBy("capturedAtMs").toArray();
}
async function savePhotosBatch(photos) {
    if (photos.length === 0)
        return;
    await exports.db.photos.bulkPut(photos);
}
async function updatePhotoFields(photoId, changes) {
    await exports.db.photos.update(photoId, changes);
}
async function assignLocationToPhoto(photoId, latitude, longitude, provinceNew, provinceOld) {
    await exports.db.photos.update(photoId, {
        latitude,
        longitude,
        locationSource: "manual",
        ...(provinceNew !== undefined ? { provinceNew } : {}),
        ...(provinceOld !== undefined ? { provinceOld } : {}),
    });
}
async function assignLocationToDay(tripId, dayKey, latitude, longitude, onlyMissing = true, provinceNew, provinceOld) {
    const tripPhotos = await exports.db.photos.where("tripId").equals(tripId).toArray();
    const dayPhotos = tripPhotos.filter((p) => p.dayKey === dayKey || formatDateDDMMYY(p.capturedAtMs) === dayKey);
    const targets = onlyMissing
        ? dayPhotos.filter((p) => p.latitude === null || p.longitude === null)
        : dayPhotos;
    await exports.db.photos.bulkPut(targets.map((p) => ({
        ...p,
        latitude,
        longitude,
        locationSource: "manual",
        ...(provinceNew !== undefined ? { provinceNew } : {}),
        ...(provinceOld !== undefined ? { provinceOld } : {}),
    })));
    return targets.length;
}
async function deletePhotoById(photoId) {
    await exports.db.photos.delete(photoId);
}
async function clearTripPhotos(tripId) {
    await exports.db.photos.where("tripId").equals(tripId).delete();
}
async function createManualPlace(params) {
    const targetDate = params.dateMs ? new Date(params.dateMs) : new Date();
    const ddmm = formatDateDDMMYY(targetDate);
    const cleanGroup = params.groupName.trim() || "Mục mới";
    const entry = {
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
        galleryUrls: params.galleryUrls && params.galleryUrls.length > 0
            ? params.galleryUrls
            : params.storyUrl
                ? [params.storyUrl]
                : [],
        locationSource: params.latitude !== null && params.longitude !== null ? "manual" : "none",
        isStandalone: true,
        provinceNew: params.provinceNew ?? null,
        provinceOld: params.provinceOld ?? null,
    };
    await exports.db.photos.put(entry);
    return entry;
}
async function renameGroupInDay(tripId, dayDisplay, oldGroupName, newGroupName) {
    const trimmed = newGroupName.trim();
    if (!trimmed)
        return;
    const all = await exports.db.photos.where("tripId").equals(tripId).toArray();
    const targets = all.filter((p) => (formatDateDDMMYY(p.capturedAtMs) || p.dayKey) === dayDisplay &&
        (p.groupName?.trim() || "Chuyến đi chính") === oldGroupName);
    if (targets.length === 0)
        return;
    await exports.db.photos.bulkPut(targets.map((p) => ({ ...p, groupName: trimmed })));
}
async function updateGroupDateTime(tripId, dayDisplay, groupName, newDateTimeMs) {
    const all = await exports.db.photos.where("tripId").equals(tripId).toArray();
    const targets = all
        .filter((p) => (formatDateDDMMYY(p.capturedAtMs) || p.dayKey) === dayDisplay &&
        (p.groupName?.trim() || "Chuyến đi chính") === groupName)
        .sort((a, b) => a.capturedAtMs - b.capturedAtMs);
    if (targets.length === 0)
        return;
    const baseMs = targets[0].capturedAtMs;
    const nextDayKey = formatDateDDMMYY(newDateTimeMs);
    await exports.db.photos.bulkPut(targets.map((p, idx) => {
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
    }));
}
async function sortTripPhotosByTime(tripId, direction = "asc") {
    const all = await exports.db.photos.where("tripId").equals(tripId).toArray();
    const sorted = [...all].sort((a, b) => direction === "asc" ? a.capturedAtMs - b.capturedAtMs : b.capturedAtMs - a.capturedAtMs);
    if (sorted.length > 0) {
        await exports.db.photos.bulkPut(sorted.map((p, idx) => ({
            ...p,
            sortOrder: idx + 1,
        })));
    }
    return sorted;
}
function tripRecordToSettings(trip) {
    if (!trip)
        return exports.DEFAULT_TRIP_SETTINGS;
    return {
        id: trip.id,
        tripTitle: trip.title,
        homeLat: trip.homeLat,
        homeLng: trip.homeLng,
        privacyBlurEnabled: trip.privacyBlurEnabled,
        blurRadiusKm: trip.blurRadiusKm,
    };
}
async function exportTripBackupPayload(tripId) {
    const [trip, photos] = await Promise.all([getTripById(tripId), getPhotosByTripId(tripId)]);
    return {
        version: 2,
        exportedAt: new Date().toISOString(),
        settings: tripRecordToSettings(trip),
        photos,
    };
}
function isSafeMediaUrl(url) {
    if (typeof url !== "string")
        return false;
    const trimmed = url.trim();
    if (!trimmed)
        return false;
    return (trimmed.startsWith("data:image/") ||
        trimmed.startsWith("data:audio/") ||
        trimmed.startsWith("blob:") ||
        trimmed.startsWith("https://") ||
        trimmed.startsWith("http://") ||
        (trimmed.startsWith("/") && !trimmed.startsWith("//")));
}
function isValidPhotoRecord(value) {
    if (!value || typeof value !== "object")
        return false;
    const p = value;
    return (typeof p.id === "string" &&
        p.id.trim().length > 0 &&
        typeof p.capturedAtMs === "number" &&
        Number.isFinite(p.capturedAtMs) &&
        typeof p.dayKey === "string");
}
function isValidTripRecord(value) {
    if (!value || typeof value !== "object")
        return false;
    const t = value;
    return (typeof t.id === "string" &&
        t.id.trim().length > 0 &&
        typeof t.title === "string" &&
        typeof t.createdAtMs === "number" &&
        Number.isFinite(t.createdAtMs));
}
function sanitizePhotoMediaUrls(photo) {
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
function validateTripBackupPayload(payload) {
    if (!payload || typeof payload !== "object")
        return false;
    const candidate = payload;
    return (Array.isArray(candidate.photos) &&
        candidate.photos.every((p) => isValidPhotoRecord(p)));
}
function validateFullLibraryBackupPayload(payload) {
    if (!payload || typeof payload !== "object")
        return false;
    const candidate = payload;
    return (candidate.kind === "memory-map-full-library" &&
        Array.isArray(candidate.trips) &&
        Array.isArray(candidate.photos) &&
        candidate.trips.every((t) => isValidTripRecord(t)) &&
        candidate.photos.every((p) => isValidPhotoRecord(p)));
}
async function importTripBackupPayload(tripId, payload) {
    if (!validateTripBackupPayload(payload)) {
        throw new Error("File sao lưu không đúng định dạng.");
    }
    const safePhotos = payload.photos.map((p) => sanitizePhotoMediaUrls({ ...p, tripId }));
    await exports.db.transaction("rw", exports.db.photos, exports.db.trips, async () => {
        await exports.db.photos.where("tripId").equals(tripId).delete();
        if (safePhotos.length > 0) {
            await exports.db.photos.bulkPut(safePhotos);
        }
        if (payload.settings && typeof payload.settings === "object") {
            await exports.db.trips.update(tripId, {
                title: typeof payload.settings.tripTitle === "string" ? payload.settings.tripTitle : "Hành trình",
                homeLat: typeof payload.settings.homeLat === "number" ? payload.settings.homeLat : null,
                homeLng: typeof payload.settings.homeLng === "number" ? payload.settings.homeLng : null,
                privacyBlurEnabled: Boolean(payload.settings.privacyBlurEnabled),
                blurRadiusKm: typeof payload.settings.blurRadiusKm === "number" && payload.settings.blurRadiusKm > 0
                    ? payload.settings.blurRadiusKm
                    : 1,
                updatedAtMs: Date.now(),
            });
        }
    });
    return safePhotos.length;
}
async function exportFullLibraryBackup() {
    const [trips, photos] = await Promise.all([
        exports.db.trips.orderBy("updatedAtMs").reverse().toArray(),
        exports.db.photos.toArray(),
    ]);
    return {
        version: 3,
        kind: "memory-map-full-library",
        exportedAt: new Date().toISOString(),
        trips,
        photos,
    };
}
async function importFullLibraryBackup(payload) {
    if (!validateFullLibraryBackupPayload(payload)) {
        throw new Error("File sao lưu toàn bộ thư viện không đúng định dạng.");
    }
    const safePhotos = payload.photos.map((p) => sanitizePhotoMediaUrls(p));
    await exports.db.transaction("rw", exports.db.trips, exports.db.photos, async () => {
        if (payload.trips.length > 0) {
            await exports.db.trips.bulkPut(payload.trips);
        }
        if (safePhotos.length > 0) {
            await exports.db.photos.bulkPut(safePhotos);
        }
    });
    return {
        tripCount: payload.trips.length,
        photoCount: safePhotos.length,
    };
}

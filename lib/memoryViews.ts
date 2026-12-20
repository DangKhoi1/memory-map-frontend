import { getGroupKey, toIsoDate, type MemoryPhoto, type TripRecord } from "./db";

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareLibraryEntries(
  a: LibraryPhotoEntry,
  b: LibraryPhotoEntry,
  sortOrder: "asc" | "desc"
): number {
  const aFinite = Number.isFinite(a.photo.capturedAtMs);
  const bFinite = Number.isFinite(b.photo.capturedAtMs);
  if (aFinite !== bFinite) {
    return aFinite ? -1 : 1;
  }
  if (aFinite && bFinite && a.photo.capturedAtMs !== b.photo.capturedAtMs) {
    const diff = a.photo.capturedAtMs < b.photo.capturedAtMs ? -1 : 1;
    return sortOrder === "asc" ? diff : -diff;
  }
  const tripCmp = compareStrings(a.tripId, b.tripId);
  if (tripCmp !== 0) return tripCmp;
  return compareStrings(a.photo.id, b.photo.id);
}

export interface LibraryPhotoEntry {
  tripId: string;
  tripTitle: string;
  photo: MemoryPhoto;
}

export interface CalendarDayBucket {
  isoDate: string; // YYYY-MM-DD
  entries: LibraryPhotoEntry[];
  groupCount: number;
}

/**
 * Gom tất cả ký ức (bỏ ảnh trùng isDuplicate) theo ngày ISO YYYY-MM-DD.
 * Không tạo bản ghi trùng và giữ nguyên thông tin tripId gốc.
 */
export function buildCalendarDayMap(
  library: Array<{ trip: TripRecord; photos: MemoryPhoto[] }>
): Map<string, CalendarDayBucket> {
  const map = new Map<string, CalendarDayBucket>();
  const groupTracker = new Map<string, Set<string>>();

  for (const { trip, photos } of library) {
    for (const photo of photos) {
      if (photo.isDuplicate) continue;
      if (!Number.isFinite(photo.capturedAtMs)) continue;
      const isoDate = toIsoDate(photo.capturedAtMs);
      if (!isoDate) continue;

      let bucket = map.get(isoDate);
      if (!bucket) {
        bucket = { isoDate, entries: [], groupCount: 0 };
        map.set(isoDate, bucket);
      }
      bucket.entries.push({
        tripId: trip.id,
        tripTitle: trip.title,
        photo,
      });

      let gSet = groupTracker.get(isoDate);
      if (!gSet) {
        gSet = new Set<string>();
        groupTracker.set(isoDate, gSet);
      }
      gSet.add(`${trip.id}::${getGroupKey(photo)}`);
    }
  }

  for (const [isoDate, bucket] of map.entries()) {
    bucket.entries.sort((a, b) => compareLibraryEntries(a, b, "asc"));
    bucket.groupCount = groupTracker.get(isoDate)?.size ?? 0;
  }

  return map;
}

export function filterTimelineEntries(
  library: Array<{ trip: TripRecord; photos: MemoryPhoto[] }>,
  options?: {
    query?: string;
    tripId?: string;
    dateFrom?: string;
    dateTo?: string;
    sortOrder?: "desc" | "asc";
  }
): LibraryPhotoEntry[] {
  const query = options?.query?.trim().toLowerCase() ?? "";
  const tripFilter = options?.tripId ?? "all";
  const dateFrom = options?.dateFrom?.trim() ?? "";
  const dateTo = options?.dateTo?.trim() ?? "";
  const sortOrder = options?.sortOrder ?? "desc";

  if (dateFrom && dateTo && dateFrom > dateTo) return [];

  const entries: LibraryPhotoEntry[] = [];

  for (const { trip, photos } of library) {
    if (tripFilter !== "all" && trip.id !== tripFilter) continue;
    for (const photo of photos) {
      if (photo.isDuplicate) continue;
      const iso = Number.isFinite(photo.capturedAtMs) ? toIsoDate(photo.capturedAtMs) : "";
      if ((dateFrom || dateTo) && !iso) continue;
      if (dateFrom && iso < dateFrom) continue;
      if (dateTo && iso > dateTo) continue;

      if (query) {
        const haystack = [
          trip.title,
          photo.placeName,
          photo.caption,
          photo.groupName,
          photo.provinceNew,
          photo.provinceOld,
          photo.fileName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) continue;
      }

      entries.push({
        tripId: trip.id,
        tripTitle: trip.title,
        photo,
      });
    }
  }

  entries.sort((a, b) => compareLibraryEntries(a, b, sortOrder));

  return entries;
}

/**
 * Thu thập danh sách ký ức hợp lệ có ảnh (bỏ ảnh trùng isDuplicate và ảnh thiếu thumbnailUrl/storyUrl)
 * để gợi ý "Nhắc lại kỷ niệm", sắp xếp tất định theo thứ tự thời gian tăng dần.
 */
export function buildRediscoveryCandidates(
  library: Array<{ trip: TripRecord; photos: MemoryPhoto[] }>
): LibraryPhotoEntry[] {
  const candidates: LibraryPhotoEntry[] = [];

  for (const { trip, photos } of library) {
    for (const photo of photos) {
      if (photo.isDuplicate) continue;
      if (!photo.thumbnailUrl && !photo.storyUrl) continue;
      candidates.push({
        tripId: trip.id,
        tripTitle: trip.title,
        photo,
      });
    }
  }

  candidates.sort((a, b) => compareLibraryEntries(a, b, "asc"));

  return candidates;
}

/**
 * Chọn một ký ức từ danh sách gợi ý theo chỉ số, hỗ trợ xoay vòng âm/dương an toàn.
 */
export function pickRediscoveryMemory(
  candidates: LibraryPhotoEntry[],
  index: number
): LibraryPhotoEntry | null {
  const len = candidates.length;
  if (len === 0) return null;
  const wrapped = ((index % len) + len) % len;
  return candidates[wrapped];
}

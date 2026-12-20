"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCalendarDayMap = buildCalendarDayMap;
exports.filterTimelineEntries = filterTimelineEntries;
exports.buildRediscoveryCandidates = buildRediscoveryCandidates;
exports.pickRediscoveryMemory = pickRediscoveryMemory;
const db_1 = require("./db");
function compareStrings(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
}
function compareLibraryEntries(a, b, sortOrder) {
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
    if (tripCmp !== 0)
        return tripCmp;
    return compareStrings(a.photo.id, b.photo.id);
}
/**
 * Gom tất cả ký ức (bỏ ảnh trùng isDuplicate) theo ngày ISO YYYY-MM-DD.
 * Không tạo bản ghi trùng và giữ nguyên thông tin tripId gốc.
 */
function buildCalendarDayMap(library) {
    const map = new Map();
    const groupTracker = new Map();
    for (const { trip, photos } of library) {
        for (const photo of photos) {
            if (photo.isDuplicate)
                continue;
            if (!Number.isFinite(photo.capturedAtMs))
                continue;
            const isoDate = (0, db_1.toIsoDate)(photo.capturedAtMs);
            if (!isoDate)
                continue;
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
                gSet = new Set();
                groupTracker.set(isoDate, gSet);
            }
            gSet.add(`${trip.id}::${(0, db_1.getGroupKey)(photo)}`);
        }
    }
    for (const [isoDate, bucket] of map.entries()) {
        bucket.entries.sort((a, b) => compareLibraryEntries(a, b, "asc"));
        bucket.groupCount = groupTracker.get(isoDate)?.size ?? 0;
    }
    return map;
}
function filterTimelineEntries(library, options) {
    const query = options?.query?.trim().toLowerCase() ?? "";
    const tripFilter = options?.tripId ?? "all";
    const dateFrom = options?.dateFrom?.trim() ?? "";
    const dateTo = options?.dateTo?.trim() ?? "";
    const sortOrder = options?.sortOrder ?? "desc";
    if (dateFrom && dateTo && dateFrom > dateTo)
        return [];
    const entries = [];
    for (const { trip, photos } of library) {
        if (tripFilter !== "all" && trip.id !== tripFilter)
            continue;
        for (const photo of photos) {
            if (photo.isDuplicate)
                continue;
            const iso = Number.isFinite(photo.capturedAtMs) ? (0, db_1.toIsoDate)(photo.capturedAtMs) : "";
            if ((dateFrom || dateTo) && !iso)
                continue;
            if (dateFrom && iso < dateFrom)
                continue;
            if (dateTo && iso > dateTo)
                continue;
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
                if (!haystack.includes(query))
                    continue;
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
function buildRediscoveryCandidates(library) {
    const candidates = [];
    for (const { trip, photos } of library) {
        for (const photo of photos) {
            if (photo.isDuplicate)
                continue;
            if (!photo.thumbnailUrl && !photo.storyUrl)
                continue;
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
function pickRediscoveryMemory(candidates, index) {
    const len = candidates.length;
    if (len === 0)
        return null;
    const wrapped = ((index % len) + len) % len;
    return candidates[wrapped];
}

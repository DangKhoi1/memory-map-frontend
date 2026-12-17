"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildCalendarDayMap = buildCalendarDayMap;
exports.filterTimelineEntries = filterTimelineEntries;
const db_1 = require("./db");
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
            const groupName = (photo.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";
            gSet.add(`${trip.id}::${groupName}`);
        }
    }
    for (const [isoDate, bucket] of map.entries()) {
        bucket.entries.sort((a, b) => a.photo.capturedAtMs - b.photo.capturedAtMs);
        bucket.groupCount = groupTracker.get(isoDate)?.size ?? 0;
    }
    return map;
}
function filterTimelineEntries(library, options) {
    const query = options?.query?.trim().toLowerCase() ?? "";
    const tripFilter = options?.tripId ?? "all";
    const dateFrom = options?.dateFrom ?? "";
    const dateTo = options?.dateTo ?? "";
    const sortOrder = options?.sortOrder ?? "desc";
    const entries = [];
    for (const { trip, photos } of library) {
        if (tripFilter !== "all" && trip.id !== tripFilter)
            continue;
        for (const photo of photos) {
            if (photo.isDuplicate)
                continue;
            const iso = (0, db_1.toIsoDate)(photo.capturedAtMs);
            if (dateFrom && iso && iso < dateFrom)
                continue;
            if (dateTo && iso && iso > dateTo)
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
    entries.sort((a, b) => sortOrder === "asc"
        ? a.photo.capturedAtMs - b.photo.capturedAtMs
        : b.photo.capturedAtMs - a.photo.capturedAtMs);
    return entries;
}

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseGpxTrackPoints = parseGpxTrackPoints;
exports.matchPhotosWithGpxTrack = matchPhotosWithGpxTrack;
const provinces_1 = require("./provinces");
const TRKPT_BLOCK_RE = /<(?:trkpt|rtept|wpt)\b([^>]*)>([\s\S]*?)<\/(?:trkpt|rtept|wpt)>/gi;
const LAT_ATTR_RE = /\blat\s*=\s*["']([^"']+)["']/i;
const LON_ATTR_RE = /\blon\s*=\s*["']([^"']+)["']/i;
const TIME_TAG_RE = /<time>\s*([^<]+?)\s*<\/time>/i;
/**
 * Đọc danh sách điểm dấu vết (lat, lng, timeMs) từ nội dung XML của file GPX.
 */
function parseGpxTrackPoints(gpxXml) {
    const points = [];
    let match;
    TRKPT_BLOCK_RE.lastIndex = 0;
    while ((match = TRKPT_BLOCK_RE.exec(gpxXml)) !== null) {
        const attrs = match[1] ?? "";
        const body = match[2] ?? "";
        const latMatch = LAT_ATTR_RE.exec(attrs);
        const lonMatch = LON_ATTR_RE.exec(attrs);
        const timeMatch = TIME_TAG_RE.exec(body);
        if (!latMatch || !lonMatch || !timeMatch)
            continue;
        const lat = Number(latMatch[1]);
        const lng = Number(lonMatch[1]);
        const timeMs = Date.parse(timeMatch[1].trim());
        if (!Number.isFinite(lat) ||
            !Number.isFinite(lng) ||
            !Number.isFinite(timeMs) ||
            lat < -90 ||
            lat > 90 ||
            lng < -180 ||
            lng > 180) {
            continue;
        }
        points.push({ lat, lng, timeMs });
    }
    return points.sort((a, b) => a.timeMs - b.timeMs);
}
/**
 * So khớp giờ chụp ảnh với dấu vết GPX (hỗ trợ nội suy tuyến tính và bù lệch giờ máy ảnh).
 */
function matchPhotosWithGpxTrack(photos, trackPoints, options) {
    if (trackPoints.length === 0)
        return [];
    const sorted = [...trackPoints].sort((a, b) => a.timeMs - b.timeMs);
    const offsetMs = (options?.cameraOffsetMinutes ?? 0) * 60_000;
    const maxDiffMinutes = Math.max(1, options?.maxDiffMinutes ?? 10);
    const maxDiffMs = maxDiffMinutes * 60_000;
    const matches = [];
    for (const photo of photos) {
        if (photo.latitude !== null && photo.longitude !== null)
            continue;
        if (!Number.isFinite(photo.capturedAtMs))
            continue;
        const targetMs = photo.capturedAtMs + offsetMs;
        // Tìm điểm gần nhất bằng binary search
        let lo = 0;
        let hi = sorted.length - 1;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (sorted[mid].timeMs < targetMs)
                lo = mid + 1;
            else
                hi = mid;
        }
        const curr = sorted[lo];
        const prev = lo > 0 ? sorted[lo - 1] : null;
        let lat;
        let lng;
        let diffMs;
        if (prev &&
            prev.timeMs <= targetMs &&
            curr.timeMs >= targetMs &&
            targetMs - prev.timeMs <= maxDiffMs &&
            curr.timeMs - targetMs <= maxDiffMs &&
            curr.timeMs > prev.timeMs) {
            const ratio = (targetMs - prev.timeMs) / (curr.timeMs - prev.timeMs);
            lat = prev.lat + (curr.lat - prev.lat) * ratio;
            lng = prev.lng + (curr.lng - prev.lng) * ratio;
            diffMs = Math.min(targetMs - prev.timeMs, curr.timeMs - targetMs);
        }
        else {
            const currDiff = Math.abs(curr.timeMs - targetMs);
            const prevDiff = prev ? Math.abs(prev.timeMs - targetMs) : Number.POSITIVE_INFINITY;
            const chosen = prev && prevDiff < currDiff ? prev : curr;
            diffMs = Math.min(currDiff, prevDiff);
            if (diffMs > maxDiffMs)
                continue;
            lat = chosen.lat;
            lng = chosen.lng;
        }
        const prov = (0, provinces_1.lookupVietnamProvince)(lat, lng);
        matches.push({
            photoId: photo.id,
            fileName: photo.placeName || photo.fileName,
            latitude: Math.round(lat * 1_000_000) / 1_000_000,
            longitude: Math.round(lng * 1_000_000) / 1_000_000,
            timeDiffMinutes: Math.round((diffMs / 60_000) * 10) / 10,
            provinceNew: prov?.provinceNew ?? null,
            provinceOld: prov?.provinceOld ?? null,
        });
    }
    return matches;
}

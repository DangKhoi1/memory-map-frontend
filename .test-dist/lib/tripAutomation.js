"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.haversineDistanceKm = haversineDistanceKm;
exports.calculateTotalDistanceKm = calculateTotalDistanceKm;
exports.detectHomeLocation = detectHomeLocation;
exports.runJourneyAutomation = runJourneyAutomation;
exports.isNearHome = isNearHome;
const db_1 = require("./db");
const provinces_1 = require("./provinces");
const EARTH_RADIUS_KM = 6371;
function haversineDistanceKm(lat1, lng1, lat2, lng2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function calculateTotalDistanceKm(photos) {
    const geo = photos.filter((p) => p.latitude !== null && p.longitude !== null && !p.isDuplicate && !(0, db_1.isStandalonePlace)(p));
    let total = 0;
    for (let i = 1; i < geo.length; i++) {
        total += haversineDistanceKm(geo[i - 1].latitude, geo[i - 1].longitude, geo[i].latitude, geo[i].longitude);
    }
    return Math.round(total * 10) / 10;
}
/**
 * Đoán vị trí nhà dựa trên cụm tọa độ xuất hiện nhiều nhất (ưu tiên ảnh chụp buổi tối/đêm).
 */
function detectHomeLocation(photos) {
    const geo = photos.filter((p) => p.latitude !== null && p.longitude !== null);
    if (geo.length < 3)
        return null;
    const buckets = new Map();
    for (const p of geo) {
        // Gom ô ~2km
        const key = `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;
        const hour = new Date(p.capturedAtMs).getHours();
        const isNightOrMorning = hour >= 20 || hour <= 7;
        const weight = isNightOrMorning ? 2.5 : 1;
        const entry = buckets.get(key) ?? { latSum: 0, lngSum: 0, score: 0, count: 0 };
        entry.latSum += p.latitude;
        entry.lngSum += p.longitude;
        entry.score += weight;
        entry.count += 1;
        buckets.set(key, entry);
    }
    let bestEntry = null;
    for (const entry of buckets.values()) {
        if (!bestEntry || entry.score > bestEntry.score) {
            bestEntry = entry;
        }
    }
    if (!bestEntry || bestEntry.count < 2)
        return null;
    return {
        lat: bestEntry.latSum / bestEntry.count,
        lng: bestEntry.lngSum / bestEntry.count,
    };
}
/**
 * Chạy toàn bộ tự động hóa Giai đoạn 3:
 * 1. Gắn tên tỉnh mới & tên tỉnh cũ 2025
 * 2. Lọc ảnh gần trùng (< 3 phút và < 80m)
 * 3. Chia chuyến đi / chương theo khoảng nghỉ thời gian (> 36h) hoặc di chuyển xa (> 80km)
 */
function runJourneyAutomation(photos) {
    const sorted = [...photos].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
    const detectedHome = detectHomeLocation(sorted);
    let duplicateCount = 0;
    let chapterIndex = 1;
    let lastGeoRef = null;
    let lastPhotoMs = null;
    const chapterMap = new Map();
    const enriched = sorted.map((photo) => {
        const prov = (0, provinces_1.lookupVietnamProvince)(photo.latitude, photo.longitude);
        const hasGps = photo.latitude !== null && photo.longitude !== null;
        // Kiểm tra đổi chương (cách nhau > 36 giờ hoặc > 80 km)
        if (lastPhotoMs !== null) {
            const gapHours = (photo.capturedAtMs - lastPhotoMs) / (1000 * 60 * 60);
            let jumpKm = 0;
            if (hasGps && lastGeoRef) {
                jumpKm = haversineDistanceKm(lastGeoRef.latitude, lastGeoRef.longitude, photo.latitude, photo.longitude);
            }
            if (gapHours > 36 || jumpKm > 80) {
                chapterIndex += 1;
            }
        }
        // Kiểm tra ảnh gần trùng (< 3 phút và < 0.08 km)
        let isDuplicate = false;
        if (hasGps && lastGeoRef && lastPhotoMs !== null) {
            const diffMinutes = (photo.capturedAtMs - lastPhotoMs) / (1000 * 60);
            const distKm = haversineDistanceKm(lastGeoRef.latitude, lastGeoRef.longitude, photo.latitude, photo.longitude);
            if (diffMinutes < 3 && distKm < 0.08) {
                isDuplicate = true;
                duplicateCount += 1;
            }
        }
        if (!isDuplicate) {
            lastPhotoMs = photo.capturedAtMs;
            if (hasGps) {
                lastGeoRef = photo;
            }
        }
        const nextPhoto = {
            ...photo,
            provinceNew: prov?.provinceNew ?? photo.provinceNew ?? null,
            provinceOld: prov?.provinceOld ?? photo.provinceOld ?? null,
            isDuplicate,
            chapter: `Chặng ${chapterIndex}`,
        };
        const list = chapterMap.get(chapterIndex) ?? [];
        list.push(nextPhoto);
        chapterMap.set(chapterIndex, list);
        return nextPhoto;
    });
    // Đặt tên chương theo tỉnh phổ biến nhất trong chặng đó
    const chapterTitles = new Map();
    for (const [idx, items] of chapterMap.entries()) {
        const counts = new Map();
        for (const item of items) {
            if (item.provinceNew) {
                counts.set(item.provinceNew, (counts.get(item.provinceNew) ?? 0) + 1);
            }
        }
        let topProvince = null;
        let topCount = 0;
        for (const [provName, c] of counts.entries()) {
            if (c > topCount) {
                topProvince = provName;
                topCount = c;
            }
        }
        chapterTitles.set(`Chặng ${idx}`, topProvince ? `Chặng ${idx} · ${topProvince}` : `Chặng ${idx}`);
    }
    const finalPhotos = enriched.map((p) => ({
        ...p,
        chapter: p.chapter ? (chapterTitles.get(p.chapter) ?? p.chapter) : undefined,
    }));
    return {
        updatedPhotos: finalPhotos,
        detectedHome,
        duplicateCount,
        chapterCount: chapterMap.size,
    };
}
function isNearHome(lat, lng, homeLat, homeLng, radiusKm) {
    if (lat === null || lng === null || homeLat === null || homeLng === null)
        return false;
    return haversineDistanceKm(lat, lng, homeLat, homeLng) <= radiusKm;
}

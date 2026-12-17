"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.supabaseShareProviderPlaceholder = void 0;
exports.getShareHistory = getShareHistory;
exports.saveShareHistoryItem = saveShareHistoryItem;
exports.removeShareHistoryItem = removeShareHistoryItem;
exports.revokeShareLink = revokeShareLink;
exports.prepareShareablePhotos = prepareShareablePhotos;
const tripAutomation_1 = require("./tripAutomation");
const LOCAL_SHARE_PREFIX = "memory-map-shared::";
const SHARE_HISTORY_KEY = "memory-map-share-history";
function getShareHistory() {
    if (typeof window === "undefined")
        return [];
    try {
        const raw = window.localStorage.getItem(SHARE_HISTORY_KEY);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    }
    catch {
        return [];
    }
}
function saveShareHistoryItem(item) {
    if (typeof window === "undefined")
        return;
    try {
        const list = getShareHistory().filter((entry) => entry.slug !== item.slug);
        list.unshift(item);
        window.localStorage.setItem(SHARE_HISTORY_KEY, JSON.stringify(list.slice(0, 30)));
    }
    catch {
        // ignore storage errors
    }
}
function removeShareHistoryItem(slug) {
    if (typeof window === "undefined")
        return;
    try {
        const next = getShareHistory().filter((entry) => entry.slug !== slug);
        window.localStorage.setItem(SHARE_HISTORY_KEY, JSON.stringify(next));
    }
    catch {
        // ignore
    }
}
async function revokeShareLink(slug) {
    await exports.supabaseShareProviderPlaceholder.deleteTrip(slug);
    removeShareHistoryItem(slug);
}
/**
 * Lọc dữ liệu ảnh trước khi xem trước hoặc tải lên link chia sẻ:
 * - Xóa bỏ hoàn toàn thông tin thiết bị/EXIF thô (camera, fileName gốc).
 * - Nếu bật privacyBlurEnabled: ẩn tọa độ các điểm nằm trong bán kính quanh nhà.
 */
function prepareShareablePhotos(photos, settings) {
    const active = photos.filter((p) => !p.isDuplicate);
    return active.map((p) => {
        const hiddenNearHome = settings.privacyBlurEnabled &&
            (0, tripAutomation_1.isNearHome)(p.latitude, p.longitude, settings.homeLat, settings.homeLng, settings.blurRadiusKm);
        return {
            id: p.id,
            caption: p.caption,
            placeName: hiddenNearHome ? "Khu vực riêng tư" : p.placeName,
            dayKey: p.dayKey,
            groupName: p.groupName,
            provinceNew: p.provinceNew ?? null,
            provinceOld: p.provinceOld ?? null,
            latitude: hiddenNearHome ? null : p.latitude,
            longitude: hiddenNearHome ? null : p.longitude,
            imageDataUrl: p.storyUrl ?? p.thumbnailUrl ?? null,
        };
    });
}
function getSupabaseConfig() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if (!url || !anonKey)
        return null;
    return { url: url.replace(/\/+$/, ""), anonKey };
}
exports.supabaseShareProviderPlaceholder = {
    name: "Supabase Storage / Local Preview",
    isConfigured() {
        return Boolean(getSupabaseConfig());
    },
    async publishTrip(manifest) {
        const cfg = getSupabaseConfig();
        if (cfg) {
            const res = await fetch(`${cfg.url}/rest/v1/shared_trips`, {
                method: "POST",
                headers: {
                    apikey: cfg.anonKey,
                    Authorization: `Bearer ${cfg.anonKey}`,
                    "Content-Type": "application/json",
                    Prefer: "resolution=merge-duplicates",
                },
                body: JSON.stringify({
                    slug: manifest.slug,
                    title: manifest.title,
                    created_at_ms: manifest.createdAtMs,
                    manifest,
                }),
            });
            if (!res.ok) {
                throw new Error(`Không đẩy được link chia sẻ lên Supabase (${res.status}).`);
            }
            return {
                shareUrl: `/share/${manifest.slug}`,
                slug: manifest.slug,
                mode: "cloud",
            };
        }
        if (typeof window !== "undefined") {
            window.localStorage.setItem(`${LOCAL_SHARE_PREFIX}${manifest.slug}`, JSON.stringify(manifest));
        }
        return {
            shareUrl: `/share/${manifest.slug}`,
            slug: manifest.slug,
            mode: "local",
        };
    },
    async loadTrip(slug) {
        const cfg = getSupabaseConfig();
        if (cfg) {
            const res = await fetch(`${cfg.url}/rest/v1/shared_trips?slug=eq.${encodeURIComponent(slug)}&select=manifest`, {
                headers: {
                    apikey: cfg.anonKey,
                    Authorization: `Bearer ${cfg.anonKey}`,
                },
            });
            if (res.ok) {
                const rows = (await res.json());
                if (rows[0]?.manifest)
                    return rows[0].manifest;
            }
        }
        if (typeof window !== "undefined") {
            const raw = window.localStorage.getItem(`${LOCAL_SHARE_PREFIX}${slug}`);
            if (raw) {
                try {
                    return JSON.parse(raw);
                }
                catch {
                    return null;
                }
            }
        }
        return null;
    },
    async deleteTrip(slug) {
        const cfg = getSupabaseConfig();
        if (cfg) {
            await fetch(`${cfg.url}/rest/v1/shared_trips?slug=eq.${encodeURIComponent(slug)}`, {
                method: "DELETE",
                headers: {
                    apikey: cfg.anonKey,
                    Authorization: `Bearer ${cfg.anonKey}`,
                },
            });
        }
        if (typeof window !== "undefined") {
            window.localStorage.removeItem(`${LOCAL_SHARE_PREFIX}${slug}`);
        }
    },
};

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.supabaseShareProviderPlaceholder = void 0;
exports.getShareHistory = getShareHistory;
exports.saveShareHistoryItem = saveShareHistoryItem;
exports.removeShareHistoryItem = removeShareHistoryItem;
exports.revokeShareLink = revokeShareLink;
exports.prepareShareablePhotos = prepareShareablePhotos;
exports.stripExifAndResizeDataUrl = stripExifAndResizeDataUrl;
exports.prepareShareablePhotosAsync = prepareShareablePhotosAsync;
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
 * - Nếu bật privacyBlurEnabled: ẩn tọa độ và tên tỉnh/địa điểm các điểm nằm trong bán kính quanh nhà.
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
            provinceNew: hiddenNearHome ? null : (p.provinceNew ?? null),
            provinceOld: hiddenNearHome ? null : (p.provinceOld ?? null),
            latitude: hiddenNearHome ? null : p.latitude,
            longitude: hiddenNearHome ? null : p.longitude,
            imageDataUrl: p.storyUrl ?? p.thumbnailUrl ?? null,
        };
    });
}
/**
 * Vẽ lại ảnh qua Canvas để đảm bảo xóa sạch 100% metadata EXIF/GPS nhúng trong bytes
 * và thu gọn cạnh dài tối đa `maxSize` (mặc định 1920px).
 */
async function stripExifAndResizeDataUrl(src, maxSize = 1920, quality = 0.84) {
    if (!src)
        return null;
    if (typeof document === "undefined" ||
        typeof Image === "undefined" ||
        !(src.startsWith("data:image/") || src.startsWith("blob:"))) {
        return src.startsWith("https://") || src.startsWith("/") ? src : null;
    }
    try {
        const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error("image_decode_failed"));
            el.src = src;
        });
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w <= 0 || h <= 0)
            return null;
        const scale = Math.min(1, maxSize / Math.max(w, h));
        const width = Math.max(1, Math.round(w * scale));
        const height = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx)
            return null;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, width, height);
        return canvas.toDataURL("image/jpeg", quality);
    }
    catch {
        return null;
    }
}
async function prepareShareablePhotosAsync(photos, settings) {
    const base = prepareShareablePhotos(photos, settings);
    return Promise.all(base.map(async (item) => ({
        ...item,
        imageDataUrl: await stripExifAndResizeDataUrl(item.imageDataUrl, 1920, 0.84),
    })));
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

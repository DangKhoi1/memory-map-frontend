import type { MemoryPhoto, TripSettings } from "./db";
import { isNearHome } from "./tripAutomation";

export interface ShareablePhotoPayload {
  id: string;
  caption?: string;
  placeName?: string;
  dayKey: string;
  groupName?: string;
  provinceNew?: string | null;
  provinceOld?: string | null;
  /** Tọa độ đã được lọc/ẩn nếu nằm trong vùng riêng tư quanh nhà */
  latitude: number | null;
  longitude: number | null;
  /** Data URL hoặc object key đã xóa sạch EXIF, cạnh dài tối đa 1920px */
  imageDataUrl: string | null;
}

export interface SharedTripManifest {
  slug: string;
  title: string;
  createdAtMs: number;
  photos: ShareablePhotoPayload[];
}

export interface ShareStorageProvider {
  readonly name: string;
  isConfigured(): boolean;
  publishTrip(
    manifest: SharedTripManifest
  ): Promise<{ shareUrl: string; slug: string; mode: "cloud" | "local" }>;
  loadTrip(slug: string): Promise<SharedTripManifest | null>;
  deleteTrip(slug: string): Promise<void>;
}

const LOCAL_SHARE_PREFIX = "memory-map-shared::";
const SHARE_HISTORY_KEY = "memory-map-share-history";

export interface ShareHistoryItem {
  slug: string;
  tripId: string;
  tripTitle: string;
  shareUrl: string;
  mode: "cloud" | "local";
  createdAtMs: number;
}

export function getShareHistory(): ShareHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SHARE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ShareHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveShareHistoryItem(item: ShareHistoryItem): void {
  if (typeof window === "undefined") return;
  try {
    const list = getShareHistory().filter((entry) => entry.slug !== item.slug);
    list.unshift(item);
    window.localStorage.setItem(SHARE_HISTORY_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {
    // ignore storage errors
  }
}

export function removeShareHistoryItem(slug: string): void {
  if (typeof window === "undefined") return;
  try {
    const next = getShareHistory().filter((entry) => entry.slug !== slug);
    window.localStorage.setItem(SHARE_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export async function revokeShareLink(slug: string): Promise<void> {
  await supabaseShareProviderPlaceholder.deleteTrip(slug);
  removeShareHistoryItem(slug);
}

/**
 * Lọc dữ liệu ảnh trước khi xem trước hoặc tải lên link chia sẻ:
 * - Xóa bỏ hoàn toàn thông tin thiết bị/EXIF thô (camera, fileName gốc).
 * - Nếu bật privacyBlurEnabled: ẩn tọa độ và tên tỉnh/địa điểm các điểm nằm trong bán kính quanh nhà.
 */
export function prepareShareablePhotos(
  photos: MemoryPhoto[],
  settings: TripSettings
): ShareablePhotoPayload[] {
  const active = photos.filter((p) => !p.isDuplicate);
  return active.map((p) => {
    const hiddenNearHome =
      settings.privacyBlurEnabled &&
      isNearHome(p.latitude, p.longitude, settings.homeLat, settings.homeLng, settings.blurRadiusKm);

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
export async function stripExifAndResizeDataUrl(
  src: string | null,
  maxSize = 1920,
  quality = 0.84
): Promise<string | null> {
  if (!src) return null;
  if (
    typeof document === "undefined" ||
    typeof Image === "undefined" ||
    !(src.startsWith("data:image/") || src.startsWith("blob:"))
  ) {
    return src.startsWith("https://") || src.startsWith("/") ? src : null;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("image_decode_failed"));
      el.src = src;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w <= 0 || h <= 0) return null;
    const scale = Math.min(1, maxSize / Math.max(w, h));
    const width = Math.max(1, Math.round(w * scale));
    const height = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return null;
  }
}

export async function prepareShareablePhotosAsync(
  photos: MemoryPhoto[],
  settings: TripSettings
): Promise<ShareablePhotoPayload[]> {
  const base = prepareShareablePhotos(photos, settings);
  return Promise.all(
    base.map(async (item) => ({
      ...item,
      imageDataUrl: await stripExifAndResizeDataUrl(item.imageDataUrl, 1920, 0.84),
    }))
  );
}

function getSupabaseConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url: url.replace(/\/+$/, ""), anonKey };
}

export const supabaseShareProviderPlaceholder: ShareStorageProvider = {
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
      window.localStorage.setItem(
        `${LOCAL_SHARE_PREFIX}${manifest.slug}`,
        JSON.stringify(manifest)
      );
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
      const res = await fetch(
        `${cfg.url}/rest/v1/shared_trips?slug=eq.${encodeURIComponent(slug)}&select=manifest`,
        {
          headers: {
            apikey: cfg.anonKey,
            Authorization: `Bearer ${cfg.anonKey}`,
          },
        }
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<{ manifest?: SharedTripManifest }>;
        if (rows[0]?.manifest) return rows[0].manifest;
      }
    }

    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem(`${LOCAL_SHARE_PREFIX}${slug}`);
      if (raw) {
        try {
          return JSON.parse(raw) as SharedTripManifest;
        } catch {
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

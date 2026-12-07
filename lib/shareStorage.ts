import type { MemoryPhoto, TripSettings } from "./db";
import { isNearHome } from "./tripAutomation";

export interface ShareablePhotoPayload {
  id: string;
  caption?: string;
  placeName?: string;
  dayKey: string;
  provinceNew?: string | null;
  provinceOld?: string | null;
  /** Tọa độ đã được lọc/ẩn nếu nằm trong vùng riêng tư quanh nhà */
  latitude: number | null;
  longitude: number | null;
  /** Data URL hoặc object key đã xóa sạch EXIF, cạnh dài tối đa 1600px */
  imageDataUrl: string | null;
}

export interface SharedTripManifest {
  slug: string;
  title: string;
  createdAtMs: number;
  photos: ShareablePhotoPayload[];
}

/**
 * Interface trừu tượng cho kho lưu trữ link chia sẻ (Supabase Storage / Cloudflare R2).
 */
export interface ShareStorageProvider {
  readonly name: string;
  isConfigured(): boolean;
  publishTrip(manifest: SharedTripManifest): Promise<{ shareUrl: string; slug: string }>;
  deleteTrip(slug: string): Promise<void>;
}

/**
 * Lọc dữ liệu ảnh trước khi xem trước hoặc tải lên link chia sẻ:
 * - Xóa bỏ hoàn toàn thông tin thiết bị/EXIF thô (camera, fileName gốc).
 * - Nếu bật privacyBlurEnabled: ẩn tọa độ các điểm nằm trong bán kính quanh nhà.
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
      provinceNew: p.provinceNew ?? null,
      provinceOld: p.provinceOld ?? null,
      latitude: hiddenNearHome ? null : p.latitude,
      longitude: hiddenNearHome ? null : p.longitude,
      imageDataUrl: p.storyUrl ?? p.thumbnailUrl ?? null,
    };
  });
}

export const supabaseShareProviderPlaceholder: ShareStorageProvider = {
  name: "Supabase Storage (chưa cấu hình)",
  isConfigured() {
    return Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );
  },
  async publishTrip() {
    throw new Error(
      "Chưa có NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY. Xem BACKLOG.md để cấu hình."
    );
  },
  async deleteTrip() {
    throw new Error("Chưa cấu hình Supabase.");
  },
};

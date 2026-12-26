import exifr from "exifr";
import { formatDateDDMMYY, formatDateTimeDDMMYY, type MemoryPhoto } from "./db";
import { lookupVietnamProvince } from "./provinces";

const EXIF_PICK_TAGS = [
  "DateTimeOriginal",
  "CreateDate",
  "ModifyDate",
  "Make",
  "Model",
  "GPSLatitude",
  "GPSLongitude",
  "GPSLatitudeRef",
  "GPSLongitudeRef",
  "Orientation",
];

const STORY_MAX_DIMENSION = 1920;
const STORY_JPEG_QUALITY = 0.86;
const THUMB_MAX_DIMENSION = 480;
const THUMB_JPEG_QUALITY = 0.82;

function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".heic") ||
    name.endsWith(".heif") ||
    file.type === "image/heic" ||
    file.type === "image/heif"
  );
}

function readFileAsDataUrl(file: File): Promise<string | null> {
  if (typeof FileReader === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

async function loadDrawableSource(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void } | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback sang Image element nếu createImageBitmap không giải mã được
    }
  }

  if (typeof Image === "undefined" || typeof URL === "undefined") {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("image_decode_failed"));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
    return null;
  }
}

async function createScaledDataUrls(
  file: File
): Promise<{ thumbnailUrl: string | null; storyUrl: string | null }> {
  const loaded = await loadDrawableSource(file);

  if (!loaded) {
    // Fallback nếu trình duyệt không decode được (ví dụ HEIC trên Chrome desktop)
    const fallbackUrl = file.size <= 4 * 1024 * 1024 ? await readFileAsDataUrl(file) : null;
    return { thumbnailUrl: fallbackUrl, storyUrl: fallbackUrl };
  }

  try {
    const renderSize = (maxSize: number, quality: number): string | null => {
      const scale = Math.min(1, maxSize / Math.max(loaded.width, loaded.height));
      const width = Math.max(1, Math.round(loaded.width * scale));
      const height = Math.max(1, Math.round(loaded.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(loaded.source, 0, 0, width, height);
      return canvas.toDataURL("image/jpeg", quality);
    };

    // Nén & vẽ lại qua canvas để giảm mạnh dung lượng IndexedDB và xóa sạch EXIF khỏi bản lưu
    const thumbnailUrl = renderSize(THUMB_MAX_DIMENSION, THUMB_JPEG_QUALITY);
    const storyUrl = renderSize(STORY_MAX_DIMENSION, STORY_JPEG_QUALITY) ?? thumbnailUrl;
    return { thumbnailUrl, storyUrl };
  } catch {
    return { thumbnailUrl: null, storyUrl: null };
  } finally {
    loaded.cleanup();
  }
}

function resolveDateInfo(raw: unknown, fallbackMs: number): {
  capturedAtMs: number;
  capturedAtLabel: string;
  dayKey: string;
} {
  let date = new Date(fallbackMs);
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    date = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      date = parsed;
    }
  }

  return {
    capturedAtMs: date.getTime(),
    capturedAtLabel: formatDateTimeDDMMYY(date),
    dayKey: formatDateDDMMYY(date),
  };
}

export async function parsePhotoForMemoryMap(
  file: File,
  tripId = "trip-default"
): Promise<MemoryPhoto> {
  const heic = isHeicFile(file);
  const uniqueSuffix = Math.random().toString(36).slice(2, 7);
  const id = `${tripId}::${file.name}-${file.size}-${file.lastModified}-${uniqueSuffix}`;

  try {
    const [parsed, scaled] = await Promise.all([
      exifr
        .parse(file, {
          tiff: true,
          exif: true,
          gps: true,
          pick: EXIF_PICK_TAGS,
        })
        .catch(() => null),
      createScaledDataUrls(file),
    ]);

    const rawDate = parsed?.DateTimeOriginal ?? parsed?.CreateDate ?? parsed?.ModifyDate;
    const dateInfo = resolveDateInfo(rawDate, file.lastModified);

    const make = typeof parsed?.Make === "string" ? parsed.Make.trim() : "";
    const model = typeof parsed?.Model === "string" ? parsed.Model.trim() : "";
    const camera = [make, model].filter(Boolean).join(" ") || null;

    const latitude = typeof parsed?.latitude === "number" ? parsed.latitude : null;
    const longitude = typeof parsed?.longitude === "number" ? parsed.longitude : null;
    const hasGps = latitude !== null && longitude !== null;
    const province = lookupVietnamProvince(latitude, longitude);

    return {
      id,
      tripId,
      fileName: file.name,
      fileSizeKB: Math.round(file.size / 1024),
      isHeic: heic,
      capturedAtMs: dateInfo.capturedAtMs,
      capturedAtLabel: dateInfo.capturedAtLabel,
      dayKey: dateInfo.dayKey,
      groupName: "Chuyến đi chính",
      latitude,
      longitude,
      camera,
      thumbnailUrl: scaled.thumbnailUrl,
      storyUrl: scaled.storyUrl,
      locationSource: hasGps ? "exif" : "none",
      provinceNew: province?.provinceNew ?? null,
      provinceOld: province?.provinceOld ?? null,
    };
  } catch {
    const dateInfo = resolveDateInfo(null, file.lastModified);
    return {
      id,
      tripId,
      fileName: file.name,
      fileSizeKB: Math.round(file.size / 1024),
      isHeic: heic,
      capturedAtMs: dateInfo.capturedAtMs,
      capturedAtLabel: dateInfo.capturedAtLabel,
      dayKey: dateInfo.dayKey,
      groupName: "Chuyến đi chính",
      latitude: null,
      longitude: null,
      camera: null,
      thumbnailUrl: null,
      storyUrl: null,
      locationSource: "none",
    };
  }
}

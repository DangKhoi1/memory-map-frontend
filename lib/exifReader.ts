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

const MAX_ORIGINAL_BYTES = 25 * 1024 * 1024;

function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".heic") ||
    name.endsWith(".heif") ||
    file.type === "image/heic" ||
    file.type === "image/heif"
  );
}

function isStandardWebImage(file: File): boolean {
  if (isHeicFile(file)) return false;
  const name = file.name.toLowerCase();
  return (
    file.type === "image/jpeg" ||
    file.type === "image/jpg" ||
    file.type === "image/png" ||
    file.type === "image/webp" ||
    file.type === "image/gif" ||
    /\.(jpe?g|png|webp|gif)$/i.test(name)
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
  const keepOriginal = isStandardWebImage(file) && file.size <= MAX_ORIGINAL_BYTES;
  const [originalUrl, loaded] = await Promise.all([
    keepOriginal ? readFileAsDataUrl(file) : Promise.resolve(null),
    loadDrawableSource(file),
  ]);

  if (!loaded) {
    return { thumbnailUrl: originalUrl, storyUrl: originalUrl };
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

    const thumbnailUrl = renderSize(480, 0.88);
    const storyUrl =
      originalUrl ?? renderSize(Math.max(loaded.width, loaded.height), 0.98);
    return { thumbnailUrl, storyUrl };
  } catch {
    return { thumbnailUrl: originalUrl, storyUrl: originalUrl };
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
  const id = `${tripId}::${file.name}-${file.size}-${file.lastModified}`;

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
      latitude: null,
      longitude: null,
      camera: null,
      thumbnailUrl: null,
      storyUrl: null,
      locationSource: "none",
    };
  }
}

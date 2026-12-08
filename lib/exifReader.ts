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

function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".heic") ||
    name.endsWith(".heif") ||
    file.type === "image/heic" ||
    file.type === "image/heif"
  );
}

async function createScaledDataUrls(
  file: File
): Promise<{ thumbnailUrl: string | null; storyUrl: string | null }> {
  if (typeof createImageBitmap !== "function") {
    return { thumbnailUrl: null, storyUrl: null };
  }

  try {
    const bitmap = await createImageBitmap(file);
    try {
      const renderSize = (maxSize: number, quality: number): string | null => {
        const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(bitmap, 0, 0, width, height);
        return canvas.toDataURL("image/jpeg", quality);
      };

      const thumbnailUrl = renderSize(200, 0.72);
      const storyUrl = renderSize(960, 0.82);
      return { thumbnailUrl, storyUrl };
    } finally {
      bitmap.close();
    }
  } catch {
    return { thumbnailUrl: null, storyUrl: null };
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
      exifr.parse(file, {
        tiff: true,
        exif: true,
        gps: true,
        pick: EXIF_PICK_TAGS,
      }),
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

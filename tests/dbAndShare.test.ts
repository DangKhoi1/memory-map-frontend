import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_TRIP_SETTINGS,
  expandPhotosToStorySlides,
  formatDateDDMMYY,
  getGroupKey,
  isSafeMediaUrl,
  toIsoDate,
  validateFullLibraryBackupPayload,
  validateTripBackupPayload,
  type MemoryPhoto,
} from "../lib/db";
import { prepareShareablePhotos } from "../lib/shareStorage";
import { getCaptionSuggestions } from "../lib/storyPrompts";
import { describeWmoWeatherCode } from "../lib/weather";

function makePhoto(overrides: Partial<MemoryPhoto> = {}): MemoryPhoto {
  return {
    id: "p-1",
    tripId: "trip-1",
    fileName: "sample.jpg",
    fileSizeKB: 100,
    isHeic: false,
    capturedAtMs: new Date(2026, 10, 22, 10, 30).getTime(),
    capturedAtLabel: "22/11/26 10:30",
    dayKey: "22/11/26",
    groupName: "Chuyến đi chính",
    latitude: 10.03,
    longitude: 105.78,
    camera: null,
    thumbnailUrl: "data:image/jpeg;base64,thumb",
    storyUrl: "data:image/jpeg;base64,story1",
    locationSource: "exif",
    isDuplicate: false,
    ...overrides,
  };
}

test("expandPhotosToStorySlides expands galleryUrls and skips duplicates", () => {
  const photos: MemoryPhoto[] = [
    makePhoto({
      id: "place-1",
      storyUrl: "url-1",
      galleryUrls: ["url-1", "url-2", "url-3"],
    }),
    makePhoto({
      id: "dup-1",
      isDuplicate: true,
      storyUrl: "url-dup",
    }),
    makePhoto({
      id: "single-1",
      storyUrl: "url-single",
      galleryUrls: undefined,
    }),
  ];

  const slides = expandPhotosToStorySlides(photos);
  assert.equal(slides.length, 4);
  assert.deepEqual(
    slides.map((s) => s.id),
    ["place-1", "place-1::gallery-1", "place-1::gallery-2", "single-1"]
  );
  assert.deepEqual(
    slides.map((s) => s.storyUrl),
    ["url-1", "url-2", "url-3", "url-single"]
  );
});

test("prepareShareablePhotos blurs coordinates near home when enabled", () => {
  const photos: MemoryPhoto[] = [
    makePhoto({
      id: "near",
      placeName: "Nhà riêng",
      provinceNew: "TP. Hồ Chí Minh",
      provinceOld: "TP. Hồ Chí Minh",
      latitude: 10.7765,
      longitude: 106.7009,
    }),
    makePhoto({
      id: "far",
      placeName: "Đà Lạt",
      provinceNew: "Lâm Đồng",
      provinceOld: "Lâm Đồng",
      latitude: 11.9404,
      longitude: 108.4583,
    }),
  ];

  const shared = prepareShareablePhotos(photos, {
    ...DEFAULT_TRIP_SETTINGS,
    homeLat: 10.7765,
    homeLng: 106.7009,
    privacyBlurEnabled: true,
    blurRadiusKm: 1,
  });

  assert.equal(shared[0].latitude, null);
  assert.equal(shared[0].longitude, null);
  assert.equal(shared[0].placeName, "Khu vực riêng tư");
  assert.equal(shared[0].provinceNew, null);
  assert.equal(shared[0].provinceOld, null);
  assert.equal(shared[1].latitude, 11.9404);
  assert.equal(shared[1].placeName, "Đà Lạt");
  assert.equal(shared[1].provinceNew, "Lâm Đồng");
});

test("date and group helpers format consistently and guard invalid timestamps", () => {
  const ms = new Date(2026, 0, 5, 9, 5).getTime();
  assert.equal(formatDateDDMMYY(ms), "05/01/26");
  assert.equal(toIsoDate(ms), "2026-01-05");
  assert.equal(formatDateDDMMYY(Number.NaN), "");
  assert.equal(toIsoDate(Number.NaN), "");

  const key = getGroupKey({
    capturedAtMs: ms,
    dayKey: "05/01/26",
    groupName: "  Ăn sáng  ",
  });
  assert.equal(key, "05/01/26::Ăn sáng");
});

test("getCaptionSuggestions and describeWmoWeatherCode generate contextual Vietnamese labels", () => {
  assert.equal(describeWmoWeatherCode(0), "Trời quang");
  assert.equal(describeWmoWeatherCode(61), "Có mưa");
  assert.equal(describeWmoWeatherCode(null), "Thời tiết ôn hòa");

  const prompts = getCaptionSuggestions({
    placeName: "Hồ Xuân Hương",
    category: "travel",
    capturedAtMs: new Date(2026, 4, 1, 16, 0).getTime(),
    provinceNew: "Lâm Đồng",
    weatherLabel: "22°C · Trời quang",
  });
  assert.equal(prompts.length, 3);
  assert.ok(prompts[0].includes("Hồ Xuân Hương"));
  assert.ok(prompts[0].includes("buổi chiều"));
});

test("validateTripBackupPayload and validateFullLibraryBackupPayload guard malformed JSON", () => {
  assert.equal(validateTripBackupPayload(null), false);
  assert.equal(validateTripBackupPayload({ photos: "not-array" }), false);
  assert.equal(validateTripBackupPayload({ photos: [{ id: "" }] }), false);
  assert.equal(validateTripBackupPayload({ version: 2, photos: [makePhoto()] }), true);

  assert.equal(validateFullLibraryBackupPayload(null), false);
  assert.equal(
    validateFullLibraryBackupPayload({ kind: "wrong", trips: [], photos: [] }),
    false
  );
  assert.equal(
    validateFullLibraryBackupPayload({
      version: 3,
      kind: "memory-map-full-library",
      exportedAt: new Date().toISOString(),
      trips: [{ id: "bad-trip" }],
      photos: [],
    }),
    false
  );
  assert.equal(
    validateFullLibraryBackupPayload({
      version: 3,
      kind: "memory-map-full-library",
      exportedAt: new Date().toISOString(),
      trips: [],
      photos: [makePhoto()],
    }),
    true
  );

  assert.equal(isSafeMediaUrl("data:image/jpeg;base64,abc"), true);
  assert.equal(isSafeMediaUrl("data:audio/webm;base64,abc"), true);
  assert.equal(isSafeMediaUrl("https://example.com/photo.jpg"), true);
  assert.equal(isSafeMediaUrl("/assets/illustrations/default-trip-cover.svg"), true);
  assert.equal(isSafeMediaUrl("javascript:alert(1)"), false);
  assert.equal(isSafeMediaUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isSafeMediaUrl("//evil.example/x.jpg"), false);
});

test("getGroupKey isolates identical coordinates in different memory groups on the same day", () => {
  const dayMs = new Date(2026, 2, 14, 10, 0).getTime();
  const morningAtSpot = makePhoto({
    id: "spot-morning",
    capturedAtMs: dayMs,
    dayKey: "14/03/26",
    groupName: "Buổi sáng",
    latitude: 11.9404,
    longitude: 108.4583,
  });
  const eveningAtSameSpot = makePhoto({
    id: "spot-evening",
    capturedAtMs: dayMs + 8 * 3600 * 1000,
    dayKey: "14/03/26",
    groupName: "Buổi tối",
    latitude: 11.9404,
    longitude: 108.4583,
  });

  assert.equal(getGroupKey(morningAtSpot), "14/03/26::Buổi sáng");
  assert.equal(getGroupKey(eveningAtSameSpot), "14/03/26::Buổi tối");
  assert.notEqual(getGroupKey(morningAtSpot), getGroupKey(eveningAtSameSpot));
});

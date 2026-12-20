import test from "node:test";
import assert from "node:assert/strict";
import { askMyMemories } from "../lib/askMemories";
import type { MemoryPhoto, TripRecord } from "../lib/db";

const sampleTrip: TripRecord = {
  id: "trip-1",
  title: "Đà Lạt 2 ngày 1 đêm",
  createdAtMs: new Date(2026, 2, 14).getTime(),
  updatedAtMs: new Date(2026, 2, 15).getTime(),
  homeLat: null,
  homeLng: null,
  privacyBlurEnabled: false,
  blurRadiusKm: 1,
};

function makePhoto(overrides: Partial<MemoryPhoto>): MemoryPhoto {
  return {
    id: overrides.id ?? "p-1",
    tripId: sampleTrip.id,
    fileName: "photo.jpg",
    fileSizeKB: 100,
    isHeic: false,
    capturedAtMs: overrides.capturedAtMs ?? new Date(2026, 2, 14, 9, 0).getTime(),
    capturedAtLabel: "14/03/26 09:00",
    dayKey: "14/03/26",
    groupName: "Buổi sáng",
    latitude: 11.9404,
    longitude: 108.4583,
    camera: null,
    thumbnailUrl: "data:image/jpeg;base64,abc",
    storyUrl: "data:image/jpeg;base64,abc",
    locationSource: "exif",
    provinceNew: "Lâm Đồng",
    provinceOld: "Lâm Đồng",
    ...overrides,
  };
}

test("askMyMemories handles empty library gracefully", () => {
  const res = askMyMemories("Đà Lạt", []);
  assert.equal(res.entries.length, 0);
  assert.ok(res.answer.includes("chưa có ký ức"));
});

test("askMyMemories answers province count, year filter, and missing GPS", () => {
  const library = [
    {
      trip: sampleTrip,
      photos: [
        makePhoto({ id: "p-1", placeName: "Hồ Xuân Hương", caption: "Cà phê sáng" }),
        makePhoto({
          id: "p-2",
          placeName: "Quảng trường Lâm Viên",
          latitude: null,
          longitude: null,
          provinceNew: null,
          locationSource: "none",
        }),
      ],
    },
  ];

  const provRes = askMyMemories("Tôi đã đi bao nhiêu tỉnh?", library);
  assert.ok(provRes.answer.includes("1/34"));
  assert.ok(provRes.answer.includes("Lâm Đồng"));

  const yearRes = askMyMemories("Ký ức năm 2026", library);
  assert.equal(yearRes.entries.length, 2);

  const missingRes = askMyMemories("Ảnh chưa có vị trí GPS", library);
  assert.equal(missingRes.entries.length, 1);
  assert.equal(missingRes.entries[0].photo.id, "p-2");

  const kwRes = askMyMemories("cà phê", library);
  assert.equal(kwRes.entries.length, 1);
  assert.equal(kwRes.entries[0].photo.id, "p-1");
});

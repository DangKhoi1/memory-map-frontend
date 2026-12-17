import assert from "node:assert/strict";
import test from "node:test";
import type { MemoryPhoto, TripRecord } from "../lib/db";
import { aggregateMyPlaces } from "../lib/myPlaces";

function makeTrip(id: string, title: string): TripRecord {
  return {
    id,
    title,
    createdAtMs: 1_700_000_000_000,
    updatedAtMs: 1_700_000_000_000,
    homeLat: null,
    homeLng: null,
    privacyBlurEnabled: true,
    blurRadiusKm: 1,
  };
}

function makePhoto(overrides: Partial<MemoryPhoto>): MemoryPhoto {
  return {
    id: "p1",
    tripId: "t1",
    fileName: "photo.jpg",
    fileSizeKB: 100,
    isHeic: false,
    capturedAtMs: new Date(2025, 0, 10, 10, 0).getTime(),
    capturedAtLabel: "10/01/25 10:00",
    dayKey: "10/01/25",
    groupName: "Đi chơi",
    latitude: 11.9404,
    longitude: 108.4583,
    camera: null,
    thumbnailUrl: "thumb",
    storyUrl: "story",
    locationSource: "exif",
    ...overrides,
  };
}

test("aggregateMyPlaces merges revisits across trips without mutating source data", () => {
  const t1 = makeTrip("t1", "Đà Lạt 2025");
  const t2 = makeTrip("t2", "Đà Lạt 2026");

  const places = aggregateMyPlaces([
    {
      trip: t1,
      photos: [
        makePhoto({
          id: "p1",
          tripId: "t1",
          placeName: "Hồ Xuân Hương",
          capturedAtMs: new Date(2025, 0, 10, 9, 0).getTime(),
          provinceNew: "Lâm Đồng",
        }),
      ],
    },
    {
      trip: t2,
      photos: [
        makePhoto({
          id: "p2",
          tripId: "t2",
          placeName: "Hồ Xuân Hương",
          latitude: 11.9406,
          longitude: 108.4585,
          capturedAtMs: new Date(2026, 0, 12, 16, 0).getTime(),
          provinceNew: "Lâm Đồng",
        }),
      ],
    },
  ]);

  assert.equal(places.length, 1);
  assert.equal(places[0].visitCount, 2);
  assert.equal(places[0].tripCount, 2);
  assert.equal(places[0].hasThenAndNow, true);
  assert.equal(places[0].provinceNew, "Lâm Đồng");
});

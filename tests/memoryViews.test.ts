import assert from "node:assert/strict";
import test from "node:test";
import type { MemoryPhoto, TripRecord } from "../lib/db";
import { buildCalendarDayMap, filterTimelineEntries } from "../lib/memoryViews";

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
    capturedAtMs: new Date(2026, 11, 17, 10, 0).getTime(),
    capturedAtLabel: "17/12/26 10:00",
    dayKey: "17/12/26",
    groupName: "Đi chơi",
    latitude: 11.94,
    longitude: 108.45,
    camera: null,
    thumbnailUrl: null,
    storyUrl: null,
    locationSource: "exif",
    ...overrides,
  };
}

test("buildCalendarDayMap groups photos by ISO date without duplicating entries", () => {
  const trip = makeTrip("t1", "Đà Lạt");
  const photos = [
    makePhoto({ id: "a", groupName: "Đi chơi", capturedAtMs: new Date(2026, 11, 17, 9, 0).getTime() }),
    makePhoto({ id: "b", groupName: "Ăn uống", capturedAtMs: new Date(2026, 11, 17, 12, 0).getTime() }),
    makePhoto({ id: "dup", isDuplicate: true, capturedAtMs: new Date(2026, 11, 17, 12, 1).getTime() }),
  ];

  const map = buildCalendarDayMap([{ trip, photos }]);
  const bucket = map.get("2026-12-17");
  assert.ok(bucket);
  assert.equal(bucket.entries.length, 2);
  assert.equal(bucket.groupCount, 2);
  assert.equal(bucket.entries[0].photo.id, "a");
});

test("filterTimelineEntries filters by query, date range, and tripId", () => {
  const t1 = makeTrip("t1", "Đà Lạt");
  const t2 = makeTrip("t2", "Cần Thơ");
  const library = [
    {
      trip: t1,
      photos: [
        makePhoto({
          id: "p1",
          tripId: "t1",
          placeName: "Hồ Xuân Hương",
          capturedAtMs: new Date(2026, 0, 10, 8, 0).getTime(),
        }),
      ],
    },
    {
      trip: t2,
      photos: [
        makePhoto({
          id: "p2",
          tripId: "t2",
          placeName: "Bến Ninh Kiều",
          capturedAtMs: new Date(2026, 5, 20, 17, 0).getTime(),
        }),
      ],
    },
  ];

  const byQuery = filterTimelineEntries(library, { query: "Ninh Kiều" });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].tripId, "t2");

  const byDate = filterTimelineEntries(library, {
    dateFrom: "2026-01-01",
    dateTo: "2026-02-01",
  });
  assert.equal(byDate.length, 1);
  assert.equal(byDate[0].photo.id, "p1");
});

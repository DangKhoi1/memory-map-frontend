import assert from "node:assert/strict";
import test from "node:test";
import type { MemoryPhoto, TripRecord } from "../lib/db";
import {
  buildCalendarDayMap,
  buildRediscoveryCandidates,
  filterTimelineEntries,
  pickRediscoveryMemory,
} from "../lib/memoryViews";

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

test("empty library and empty photo lists return empty results", () => {
  const trip = makeTrip("t1", "Empty");
  assert.equal(buildCalendarDayMap([]).size, 0);
  assert.equal(buildCalendarDayMap([{ trip, photos: [] }]).size, 0);
  assert.deepEqual(filterTimelineEntries([]), []);
  assert.deepEqual(filterTimelineEntries([{ trip, photos: [] }]), []);
});

test("non-finite capturedAtMs are skipped in calendar map and handled properly in timeline", () => {
  const trip = makeTrip("t1", "Edge");
  const validMs = new Date(2026, 4, 10, 9, 0).getTime();
  const library = [
    {
      trip,
      photos: [
        makePhoto({ id: "nan", capturedAtMs: Number.NaN }),
        makePhoto({ id: "pos-inf", capturedAtMs: Number.POSITIVE_INFINITY }),
        makePhoto({ id: "neg-inf", capturedAtMs: Number.NEGATIVE_INFINITY }),
        makePhoto({ id: "valid", capturedAtMs: validMs }),
      ],
    },
  ];

  const map = buildCalendarDayMap(library);
  assert.equal(map.size, 1);
  const bucket = map.get("2026-05-10");
  assert.ok(bucket);
  assert.deepEqual(
    bucket.entries.map((e) => e.photo.id),
    ["valid"]
  );

  // Without date filters, non-finite timestamps are retained at the end
  const descEntries = filterTimelineEntries(library, { sortOrder: "desc" });
  assert.deepEqual(
    descEntries.map((e) => e.photo.id),
    ["valid", "nan", "neg-inf", "pos-inf"]
  );
  const ascEntries = filterTimelineEntries(library, { sortOrder: "asc" });
  assert.deepEqual(
    ascEntries.map((e) => e.photo.id),
    ["valid", "nan", "neg-inf", "pos-inf"]
  );

  // With dateFrom or dateTo set, non-finite timestamps are excluded
  assert.deepEqual(
    filterTimelineEntries(library, { dateFrom: "2026-01-01" }).map((e) => e.photo.id),
    ["valid"]
  );
  assert.deepEqual(
    filterTimelineEntries(library, { dateTo: "2026-12-31" }).map((e) => e.photo.id),
    ["valid"]
  );
});

test("filterTimelineEntries trims dateFrom/dateTo and returns [] for inverted range", () => {
  const trip = makeTrip("t1", "Trim");
  const library = [
    {
      trip,
      photos: [
        makePhoto({ id: "jan", capturedAtMs: new Date(2026, 0, 15, 10, 0).getTime() }),
        makePhoto({ id: "invalid", capturedAtMs: Number.NaN }),
      ],
    },
  ];

  // Whitespace-only filters behave as no date filter (invalid timestamp kept)
  assert.equal(
    filterTimelineEntries(library, { dateFrom: "   ", dateTo: "\t " }).length,
    2
  );

  // Trimmed valid range excludes invalid timestamp and keeps matching date
  assert.deepEqual(
    filterTimelineEntries(library, { dateFrom: " 2026-01-01 ", dateTo: " 2026-01-31 " }).map(
      (e) => e.photo.id
    ),
    ["jan"]
  );

  // Inverted range returns []
  assert.deepEqual(
    filterTimelineEntries(library, { dateFrom: "2026-05-01", dateTo: "2026-01-01" }),
    []
  );
  assert.deepEqual(
    filterTimelineEntries(library, { dateFrom: " 2026-05-01 ", dateTo: " 2026-01-01 " }),
    []
  );
});

test("filterTimelineEntries sorts deterministically by sortOrder, tripId, then photo.id", () => {
  const t1 = makeTrip("t1", "Trip 1");
  const t2 = makeTrip("t2", "Trip 2");
  const early = new Date(2026, 2, 1, 8, 0).getTime();
  const late = new Date(2026, 2, 2, 8, 0).getTime();

  const library = [
    {
      trip: t2,
      photos: [
        makePhoto({ id: "b", tripId: "t2", capturedAtMs: early }),
        makePhoto({ id: "a", tripId: "t2", capturedAtMs: Number.NaN }),
      ],
    },
    {
      trip: t1,
      photos: [
        makePhoto({ id: "p2", tripId: "t1", capturedAtMs: early }),
        makePhoto({ id: "p1", tripId: "t1", capturedAtMs: early }),
        makePhoto({ id: "late", tripId: "t1", capturedAtMs: late }),
        makePhoto({ id: "z", tripId: "t1", capturedAtMs: Number.POSITIVE_INFINITY }),
      ],
    },
  ];

  assert.deepEqual(
    filterTimelineEntries(library, { sortOrder: "asc" }).map((e) => `${e.tripId}:${e.photo.id}`),
    ["t1:p1", "t1:p2", "t2:b", "t1:late", "t1:z", "t2:a"]
  );

  assert.deepEqual(
    filterTimelineEntries(library, { sortOrder: "desc" }).map((e) => `${e.tripId}:${e.photo.id}`),
    ["t1:late", "t1:p1", "t1:p2", "t2:b", "t1:z", "t2:a"]
  );
});

test("buildCalendarDayMap counts groups via getGroupKey across trips and blank groupName", () => {
  const t1 = makeTrip("t1", "Trip 1");
  const t2 = makeTrip("t2", "Trip 2");
  const ts = new Date(2026, 7, 20, 10, 0).getTime();

  const map = buildCalendarDayMap([
    {
      trip: t1,
      photos: [
        makePhoto({ id: "p1", tripId: "t1", groupName: undefined, capturedAtMs: ts }),
        makePhoto({ id: "p2", tripId: "t1", groupName: "   ", capturedAtMs: ts }),
        makePhoto({ id: "p3", tripId: "t1", groupName: "Chuyến đi chính", capturedAtMs: ts }),
        makePhoto({ id: "p4", tripId: "t1", groupName: "Ăn tối", capturedAtMs: ts }),
      ],
    },
    {
      trip: t2,
      photos: [
        makePhoto({ id: "p5", tripId: "t2", groupName: "", capturedAtMs: ts }),
      ],
    },
  ]);

  const bucket = map.get("2026-08-20");
  assert.ok(bucket);
  // t1 has 2 distinct groups (default + "Ăn tối"), t2 has 1 distinct group (default)
  assert.equal(bucket.groupCount, 3);
  assert.deepEqual(
    bucket.entries.map((e) => `${e.tripId}:${e.photo.id}`),
    ["t1:p1", "t1:p2", "t1:p3", "t1:p4", "t2:p5"]
  );
});

test("buildRediscoveryCandidates excludes duplicates and imageless photos with deterministic ordering", () => {
  const t1 = makeTrip("t1", "Trip 1");
  const t2 = makeTrip("t2", "Trip 2");
  const early = new Date(2026, 1, 10, 9, 0).getTime();
  const late = new Date(2026, 3, 5, 14, 0).getTime();

  const candidates = buildRediscoveryCandidates([
    {
      trip: t2,
      photos: [
        makePhoto({ id: "b", tripId: "t2", capturedAtMs: early, thumbnailUrl: "thumb-b" }),
        makePhoto({ id: "no-img", tripId: "t2", capturedAtMs: early, thumbnailUrl: null, storyUrl: null }),
        makePhoto({ id: "dup", tripId: "t2", isDuplicate: true, capturedAtMs: early, thumbnailUrl: "thumb-dup" }),
      ],
    },
    {
      trip: t1,
      photos: [
        makePhoto({ id: "late", tripId: "t1", capturedAtMs: late, storyUrl: "story-late" }),
        makePhoto({ id: "a2", tripId: "t1", capturedAtMs: early, thumbnailUrl: "thumb-a2" }),
        makePhoto({ id: "a1", tripId: "t1", capturedAtMs: early, thumbnailUrl: "thumb-a1" }),
        makePhoto({ id: "nan", tripId: "t1", capturedAtMs: Number.NaN, storyUrl: "story-nan" }),
      ],
    },
  ]);

  assert.deepEqual(
    candidates.map((c) => `${c.tripId}:${c.photo.id}`),
    ["t1:a1", "t1:a2", "t2:b", "t1:late", "t1:nan"]
  );
});

test("pickRediscoveryMemory handles empty, single-item, positive, negative, and wrap-around indices", () => {
  const t1 = makeTrip("t1", "Trip 1");
  assert.equal(pickRediscoveryMemory([], 0), null);
  assert.equal(pickRediscoveryMemory([], 5), null);

  const single = buildRediscoveryCandidates([
    { trip: t1, photos: [makePhoto({ id: "only", thumbnailUrl: "thumb-only" })] },
  ]);
  assert.equal(pickRediscoveryMemory(single, 0)?.photo.id, "only");
  assert.equal(pickRediscoveryMemory(single, 7)?.photo.id, "only");
  assert.equal(pickRediscoveryMemory(single, -3)?.photo.id, "only");

  const multi = buildRediscoveryCandidates([
    {
      trip: t1,
      photos: [
        makePhoto({ id: "p1", capturedAtMs: 1000, thumbnailUrl: "t1" }),
        makePhoto({ id: "p2", capturedAtMs: 2000, thumbnailUrl: "t2" }),
        makePhoto({ id: "p3", capturedAtMs: 3000, thumbnailUrl: "t3" }),
      ],
    },
  ]);
  assert.equal(pickRediscoveryMemory(multi, 0)?.photo.id, "p1");
  assert.equal(pickRediscoveryMemory(multi, 1)?.photo.id, "p2");
  assert.equal(pickRediscoveryMemory(multi, 3)?.photo.id, "p1");
  assert.equal(pickRediscoveryMemory(multi, 5)?.photo.id, "p3");
  assert.equal(pickRediscoveryMemory(multi, -1)?.photo.id, "p3");
  assert.equal(pickRediscoveryMemory(multi, -4)?.photo.id, "p3");
});

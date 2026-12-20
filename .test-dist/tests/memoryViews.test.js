"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const memoryViews_1 = require("../lib/memoryViews");
function makeTrip(id, title) {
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
function makePhoto(overrides) {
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
(0, node_test_1.default)("buildCalendarDayMap groups photos by ISO date without duplicating entries", () => {
    const trip = makeTrip("t1", "Đà Lạt");
    const photos = [
        makePhoto({ id: "a", groupName: "Đi chơi", capturedAtMs: new Date(2026, 11, 17, 9, 0).getTime() }),
        makePhoto({ id: "b", groupName: "Ăn uống", capturedAtMs: new Date(2026, 11, 17, 12, 0).getTime() }),
        makePhoto({ id: "dup", isDuplicate: true, capturedAtMs: new Date(2026, 11, 17, 12, 1).getTime() }),
    ];
    const map = (0, memoryViews_1.buildCalendarDayMap)([{ trip, photos }]);
    const bucket = map.get("2026-12-17");
    strict_1.default.ok(bucket);
    strict_1.default.equal(bucket.entries.length, 2);
    strict_1.default.equal(bucket.groupCount, 2);
    strict_1.default.equal(bucket.entries[0].photo.id, "a");
});
(0, node_test_1.default)("filterTimelineEntries filters by query, date range, and tripId", () => {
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
    const byQuery = (0, memoryViews_1.filterTimelineEntries)(library, { query: "Ninh Kiều" });
    strict_1.default.equal(byQuery.length, 1);
    strict_1.default.equal(byQuery[0].tripId, "t2");
    const byDate = (0, memoryViews_1.filterTimelineEntries)(library, {
        dateFrom: "2026-01-01",
        dateTo: "2026-02-01",
    });
    strict_1.default.equal(byDate.length, 1);
    strict_1.default.equal(byDate[0].photo.id, "p1");
});
(0, node_test_1.default)("empty library and empty photo lists return empty results", () => {
    const trip = makeTrip("t1", "Empty");
    strict_1.default.equal((0, memoryViews_1.buildCalendarDayMap)([]).size, 0);
    strict_1.default.equal((0, memoryViews_1.buildCalendarDayMap)([{ trip, photos: [] }]).size, 0);
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)([]), []);
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)([{ trip, photos: [] }]), []);
});
(0, node_test_1.default)("non-finite capturedAtMs are skipped in calendar map and handled properly in timeline", () => {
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
    const map = (0, memoryViews_1.buildCalendarDayMap)(library);
    strict_1.default.equal(map.size, 1);
    const bucket = map.get("2026-05-10");
    strict_1.default.ok(bucket);
    strict_1.default.deepEqual(bucket.entries.map((e) => e.photo.id), ["valid"]);
    // Without date filters, non-finite timestamps are retained at the end
    const descEntries = (0, memoryViews_1.filterTimelineEntries)(library, { sortOrder: "desc" });
    strict_1.default.deepEqual(descEntries.map((e) => e.photo.id), ["valid", "nan", "neg-inf", "pos-inf"]);
    const ascEntries = (0, memoryViews_1.filterTimelineEntries)(library, { sortOrder: "asc" });
    strict_1.default.deepEqual(ascEntries.map((e) => e.photo.id), ["valid", "nan", "neg-inf", "pos-inf"]);
    // With dateFrom or dateTo set, non-finite timestamps are excluded
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)(library, { dateFrom: "2026-01-01" }).map((e) => e.photo.id), ["valid"]);
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)(library, { dateTo: "2026-12-31" }).map((e) => e.photo.id), ["valid"]);
});
(0, node_test_1.default)("filterTimelineEntries trims dateFrom/dateTo and returns [] for inverted range", () => {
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
    strict_1.default.equal((0, memoryViews_1.filterTimelineEntries)(library, { dateFrom: "   ", dateTo: "\t " }).length, 2);
    // Trimmed valid range excludes invalid timestamp and keeps matching date
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)(library, { dateFrom: " 2026-01-01 ", dateTo: " 2026-01-31 " }).map((e) => e.photo.id), ["jan"]);
    // Inverted range returns []
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)(library, { dateFrom: "2026-05-01", dateTo: "2026-01-01" }), []);
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)(library, { dateFrom: " 2026-05-01 ", dateTo: " 2026-01-01 " }), []);
});
(0, node_test_1.default)("filterTimelineEntries sorts deterministically by sortOrder, tripId, then photo.id", () => {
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
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)(library, { sortOrder: "asc" }).map((e) => `${e.tripId}:${e.photo.id}`), ["t1:p1", "t1:p2", "t2:b", "t1:late", "t1:z", "t2:a"]);
    strict_1.default.deepEqual((0, memoryViews_1.filterTimelineEntries)(library, { sortOrder: "desc" }).map((e) => `${e.tripId}:${e.photo.id}`), ["t1:late", "t1:p1", "t1:p2", "t2:b", "t1:z", "t2:a"]);
});
(0, node_test_1.default)("buildCalendarDayMap counts groups via getGroupKey across trips and blank groupName", () => {
    const t1 = makeTrip("t1", "Trip 1");
    const t2 = makeTrip("t2", "Trip 2");
    const ts = new Date(2026, 7, 20, 10, 0).getTime();
    const map = (0, memoryViews_1.buildCalendarDayMap)([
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
    strict_1.default.ok(bucket);
    // t1 has 2 distinct groups (default + "Ăn tối"), t2 has 1 distinct group (default)
    strict_1.default.equal(bucket.groupCount, 3);
    strict_1.default.deepEqual(bucket.entries.map((e) => `${e.tripId}:${e.photo.id}`), ["t1:p1", "t1:p2", "t1:p3", "t1:p4", "t2:p5"]);
});
(0, node_test_1.default)("buildRediscoveryCandidates excludes duplicates and imageless photos with deterministic ordering", () => {
    const t1 = makeTrip("t1", "Trip 1");
    const t2 = makeTrip("t2", "Trip 2");
    const early = new Date(2026, 1, 10, 9, 0).getTime();
    const late = new Date(2026, 3, 5, 14, 0).getTime();
    const candidates = (0, memoryViews_1.buildRediscoveryCandidates)([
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
    strict_1.default.deepEqual(candidates.map((c) => `${c.tripId}:${c.photo.id}`), ["t1:a1", "t1:a2", "t2:b", "t1:late", "t1:nan"]);
});
(0, node_test_1.default)("pickRediscoveryMemory handles empty, single-item, positive, negative, and wrap-around indices", () => {
    const t1 = makeTrip("t1", "Trip 1");
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)([], 0), null);
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)([], 5), null);
    const single = (0, memoryViews_1.buildRediscoveryCandidates)([
        { trip: t1, photos: [makePhoto({ id: "only", thumbnailUrl: "thumb-only" })] },
    ]);
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(single, 0)?.photo.id, "only");
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(single, 7)?.photo.id, "only");
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(single, -3)?.photo.id, "only");
    const multi = (0, memoryViews_1.buildRediscoveryCandidates)([
        {
            trip: t1,
            photos: [
                makePhoto({ id: "p1", capturedAtMs: 1000, thumbnailUrl: "t1" }),
                makePhoto({ id: "p2", capturedAtMs: 2000, thumbnailUrl: "t2" }),
                makePhoto({ id: "p3", capturedAtMs: 3000, thumbnailUrl: "t3" }),
            ],
        },
    ]);
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(multi, 0)?.photo.id, "p1");
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(multi, 1)?.photo.id, "p2");
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(multi, 3)?.photo.id, "p1");
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(multi, 5)?.photo.id, "p3");
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(multi, -1)?.photo.id, "p3");
    strict_1.default.equal((0, memoryViews_1.pickRediscoveryMemory)(multi, -4)?.photo.id, "p3");
});

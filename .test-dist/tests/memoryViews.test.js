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

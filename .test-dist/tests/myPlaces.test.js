"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const myPlaces_1 = require("../lib/myPlaces");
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
(0, node_test_1.default)("aggregateMyPlaces merges revisits across trips without mutating source data", () => {
    const t1 = makeTrip("t1", "Đà Lạt 2025");
    const t2 = makeTrip("t2", "Đà Lạt 2026");
    const places = (0, myPlaces_1.aggregateMyPlaces)([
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
    strict_1.default.equal(places.length, 1);
    strict_1.default.equal(places[0].visitCount, 2);
    strict_1.default.equal(places[0].tripCount, 2);
    strict_1.default.equal(places[0].hasThenAndNow, true);
    strict_1.default.equal(places[0].provinceNew, "Lâm Đồng");
});

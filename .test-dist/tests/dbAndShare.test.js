"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const db_1 = require("../lib/db");
const shareStorage_1 = require("../lib/shareStorage");
const storyPrompts_1 = require("../lib/storyPrompts");
const weather_1 = require("../lib/weather");
function makePhoto(overrides = {}) {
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
(0, node_test_1.default)("expandPhotosToStorySlides expands galleryUrls and skips duplicates", () => {
    const photos = [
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
    const slides = (0, db_1.expandPhotosToStorySlides)(photos);
    strict_1.default.equal(slides.length, 4);
    strict_1.default.deepEqual(slides.map((s) => s.id), ["place-1", "place-1::gallery-1", "place-1::gallery-2", "single-1"]);
    strict_1.default.deepEqual(slides.map((s) => s.storyUrl), ["url-1", "url-2", "url-3", "url-single"]);
});
(0, node_test_1.default)("prepareShareablePhotos blurs coordinates near home when enabled", () => {
    const photos = [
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
    const shared = (0, shareStorage_1.prepareShareablePhotos)(photos, {
        ...db_1.DEFAULT_TRIP_SETTINGS,
        homeLat: 10.7765,
        homeLng: 106.7009,
        privacyBlurEnabled: true,
        blurRadiusKm: 1,
    });
    strict_1.default.equal(shared[0].latitude, null);
    strict_1.default.equal(shared[0].longitude, null);
    strict_1.default.equal(shared[0].placeName, "Khu vực riêng tư");
    strict_1.default.equal(shared[0].provinceNew, null);
    strict_1.default.equal(shared[0].provinceOld, null);
    strict_1.default.equal(shared[1].latitude, 11.9404);
    strict_1.default.equal(shared[1].placeName, "Đà Lạt");
    strict_1.default.equal(shared[1].provinceNew, "Lâm Đồng");
});
(0, node_test_1.default)("date and group helpers format consistently and guard invalid timestamps", () => {
    const ms = new Date(2026, 0, 5, 9, 5).getTime();
    strict_1.default.equal((0, db_1.formatDateDDMMYY)(ms), "05/01/26");
    strict_1.default.equal((0, db_1.toIsoDate)(ms), "2026-01-05");
    strict_1.default.equal((0, db_1.formatDateDDMMYY)(Number.NaN), "");
    strict_1.default.equal((0, db_1.toIsoDate)(Number.NaN), "");
    const key = (0, db_1.getGroupKey)({
        capturedAtMs: ms,
        dayKey: "05/01/26",
        groupName: "  Ăn sáng  ",
    });
    strict_1.default.equal(key, "05/01/26::Ăn sáng");
});
(0, node_test_1.default)("getCaptionSuggestions and describeWmoWeatherCode generate contextual Vietnamese labels", () => {
    strict_1.default.equal((0, weather_1.describeWmoWeatherCode)(0), "Trời quang");
    strict_1.default.equal((0, weather_1.describeWmoWeatherCode)(61), "Có mưa");
    strict_1.default.equal((0, weather_1.describeWmoWeatherCode)(null), "Thời tiết ôn hòa");
    const prompts = (0, storyPrompts_1.getCaptionSuggestions)({
        placeName: "Hồ Xuân Hương",
        category: "travel",
        capturedAtMs: new Date(2026, 4, 1, 16, 0).getTime(),
        provinceNew: "Lâm Đồng",
        weatherLabel: "22°C · Trời quang",
    });
    strict_1.default.equal(prompts.length, 3);
    strict_1.default.ok(prompts[0].includes("Hồ Xuân Hương"));
    strict_1.default.ok(prompts[0].includes("buổi chiều"));
});
(0, node_test_1.default)("validateTripBackupPayload and validateFullLibraryBackupPayload guard malformed JSON", () => {
    strict_1.default.equal((0, db_1.validateTripBackupPayload)(null), false);
    strict_1.default.equal((0, db_1.validateTripBackupPayload)({ photos: "not-array" }), false);
    strict_1.default.equal((0, db_1.validateTripBackupPayload)({ photos: [{ id: "" }] }), false);
    strict_1.default.equal((0, db_1.validateTripBackupPayload)({ version: 2, photos: [makePhoto()] }), true);
    strict_1.default.equal((0, db_1.validateFullLibraryBackupPayload)(null), false);
    strict_1.default.equal((0, db_1.validateFullLibraryBackupPayload)({ kind: "wrong", trips: [], photos: [] }), false);
    strict_1.default.equal((0, db_1.validateFullLibraryBackupPayload)({
        version: 3,
        kind: "memory-map-full-library",
        exportedAt: new Date().toISOString(),
        trips: [{ id: "bad-trip" }],
        photos: [],
    }), false);
    strict_1.default.equal((0, db_1.validateFullLibraryBackupPayload)({
        version: 3,
        kind: "memory-map-full-library",
        exportedAt: new Date().toISOString(),
        trips: [],
        photos: [makePhoto()],
    }), true);
    strict_1.default.equal((0, db_1.isSafeMediaUrl)("data:image/jpeg;base64,abc"), true);
    strict_1.default.equal((0, db_1.isSafeMediaUrl)("data:audio/webm;base64,abc"), true);
    strict_1.default.equal((0, db_1.isSafeMediaUrl)("https://example.com/photo.jpg"), true);
    strict_1.default.equal((0, db_1.isSafeMediaUrl)("/assets/illustrations/default-trip-cover.svg"), true);
    strict_1.default.equal((0, db_1.isSafeMediaUrl)("javascript:alert(1)"), false);
    strict_1.default.equal((0, db_1.isSafeMediaUrl)("data:text/html,<script>alert(1)</script>"), false);
    strict_1.default.equal((0, db_1.isSafeMediaUrl)("//evil.example/x.jpg"), false);
});
(0, node_test_1.default)("getGroupKey isolates identical coordinates in different memory groups on the same day", () => {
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
    strict_1.default.equal((0, db_1.getGroupKey)(morningAtSpot), "14/03/26::Buổi sáng");
    strict_1.default.equal((0, db_1.getGroupKey)(eveningAtSameSpot), "14/03/26::Buổi tối");
    strict_1.default.notEqual((0, db_1.getGroupKey)(morningAtSpot), (0, db_1.getGroupKey)(eveningAtSameSpot));
});

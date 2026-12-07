"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const provinces_1 = require("../lib/provinces");
const tripAutomation_1 = require("../lib/tripAutomation");
function makePhoto(overrides = {}) {
    return {
        id: `p-${Math.random().toString(36).slice(2, 8)}`,
        tripId: "trip-1",
        fileName: "img.jpg",
        fileSizeKB: 120,
        isHeic: false,
        capturedAtMs: new Date("2025-04-10T09:00:00Z").getTime(),
        capturedAtLabel: "10/04/25 09:00",
        dayKey: "10/04/25",
        groupName: "Chuyến đi",
        latitude: 11.9404,
        longitude: 108.4583,
        camera: null,
        thumbnailUrl: null,
        storyUrl: null,
        locationSource: "exif",
        isDuplicate: false,
        ...overrides,
    };
}
(0, node_test_1.default)("haversineDistanceKm computes 0 for identical coordinates and accurate inter-city distance", () => {
    strict_1.default.equal((0, tripAutomation_1.haversineDistanceKm)(11.94, 108.45, 11.94, 108.45), 0);
    const hnToHcm = (0, tripAutomation_1.haversineDistanceKm)(21.0285, 105.8542, 10.8231, 106.6297);
    strict_1.default.ok(hnToHcm > 1100 && hnToHcm < 1200, `Expected ~1140km, got ${hnToHcm}`);
});
(0, node_test_1.default)("detectHomeLocation returns null for fewer than 3 photos and detects night cluster", () => {
    const two = [makePhoto({ id: "1" }), makePhoto({ id: "2" })];
    strict_1.default.equal((0, tripAutomation_1.detectHomeLocation)(two), null);
    const homeCluster = [
        makePhoto({
            id: "h1",
            latitude: 10.776,
            longitude: 106.701,
            capturedAtMs: new Date("2025-04-01T22:00:00").getTime(),
        }),
        makePhoto({
            id: "h2",
            latitude: 10.777,
            longitude: 106.702,
            capturedAtMs: new Date("2025-04-02T23:00:00").getTime(),
        }),
        makePhoto({
            id: "away",
            latitude: 11.94,
            longitude: 108.45,
            capturedAtMs: new Date("2025-04-05T12:00:00").getTime(),
        }),
    ];
    const home = (0, tripAutomation_1.detectHomeLocation)(homeCluster);
    strict_1.default.ok(home !== null);
    strict_1.default.ok(Math.abs(home.lat - 10.7765) < 0.01);
    strict_1.default.ok(Math.abs(home.lng - 106.7015) < 0.01);
});
(0, node_test_1.default)("isNearHome respects radiusKm and handles missing coordinates", () => {
    strict_1.default.equal((0, tripAutomation_1.isNearHome)(null, 106.7, 10.77, 106.7, 1), false);
    strict_1.default.equal((0, tripAutomation_1.isNearHome)(10.771, 106.701, 10.77, 106.7, 1), true);
    strict_1.default.equal((0, tripAutomation_1.isNearHome)(10.85, 106.7, 10.77, 106.7, 1), false);
});
(0, node_test_1.default)("runJourneyAutomation detects near-duplicate photos and splits chapters", () => {
    const t0 = new Date("2025-04-10T08:00:00Z").getTime();
    const photos = [
        makePhoto({ id: "a", capturedAtMs: t0, latitude: 11.94, longitude: 108.45 }),
        // Within 60s and same location -> duplicate
        makePhoto({ id: "a-dup", capturedAtMs: t0 + 30_000, latitude: 11.94, longitude: 108.45 }),
        // 48h later -> new chapter
        makePhoto({
            id: "b",
            capturedAtMs: t0 + 48 * 3600 * 1000,
            latitude: 12.2388,
            longitude: 109.1967,
        }),
    ];
    const res = (0, tripAutomation_1.runJourneyAutomation)(photos);
    strict_1.default.equal(res.duplicateCount, 1);
    strict_1.default.equal(res.chapterCount, 2);
    strict_1.default.equal(res.updatedPhotos.find((p) => p.id === "a-dup")?.isDuplicate, true);
    strict_1.default.ok((0, tripAutomation_1.calculateTotalDistanceKm)(res.updatedPhotos) > 50);
});
(0, node_test_1.default)("lookupVietnamProvince identifies Da Lat and labels outside Vietnam", () => {
    const dalat = (0, provinces_1.lookupVietnamProvince)(11.9404, 108.4583);
    strict_1.default.ok(dalat !== null);
    strict_1.default.match(dalat.provinceNew, /Lâm Đồng/i);
    const outside = (0, provinces_1.lookupVietnamProvince)(35.6762, 139.6503);
    strict_1.default.deepEqual(outside, { provinceNew: "Ngoài Việt Nam", provinceOld: "Quốc tế" });
});

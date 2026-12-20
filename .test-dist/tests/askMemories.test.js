"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const askMemories_1 = require("../lib/askMemories");
const sampleTrip = {
    id: "trip-1",
    title: "Đà Lạt 2 ngày 1 đêm",
    createdAtMs: new Date(2026, 2, 14).getTime(),
    updatedAtMs: new Date(2026, 2, 15).getTime(),
    homeLat: null,
    homeLng: null,
    privacyBlurEnabled: false,
    blurRadiusKm: 1,
};
function makePhoto(overrides) {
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
(0, node_test_1.default)("askMyMemories handles empty library gracefully", () => {
    const res = (0, askMemories_1.askMyMemories)("Đà Lạt", []);
    strict_1.default.equal(res.entries.length, 0);
    strict_1.default.ok(res.answer.includes("chưa có ký ức"));
});
(0, node_test_1.default)("askMyMemories answers province count, year filter, and missing GPS", () => {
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
    const provRes = (0, askMemories_1.askMyMemories)("Tôi đã đi bao nhiêu tỉnh?", library);
    strict_1.default.ok(provRes.answer.includes("1/34"));
    strict_1.default.ok(provRes.answer.includes("Lâm Đồng"));
    const yearRes = (0, askMemories_1.askMyMemories)("Ký ức năm 2026", library);
    strict_1.default.equal(yearRes.entries.length, 2);
    const missingRes = (0, askMemories_1.askMyMemories)("Ảnh chưa có vị trí GPS", library);
    strict_1.default.equal(missingRes.entries.length, 1);
    strict_1.default.equal(missingRes.entries[0].photo.id, "p-2");
    const kwRes = (0, askMemories_1.askMyMemories)("cà phê", library);
    strict_1.default.equal(kwRes.entries.length, 1);
    strict_1.default.equal(kwRes.entries[0].photo.id, "p-1");
});

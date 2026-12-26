"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const passport_1 = require("../lib/passport");
const speechReader_1 = require("../lib/speechReader");
const voiceJournal_1 = require("../lib/voiceJournal");
(0, node_test_1.default)("inferCategoryFromTranscript classifies Vietnamese spoken notes", () => {
    strict_1.default.equal((0, voiceJournal_1.inferCategoryFromTranscript)("Sáng nay ăn phở cùng bạn ở Đà Lạt"), "food");
    strict_1.default.equal((0, voiceJournal_1.inferCategoryFromTranscript)("Về nhà nấu cơm với bố mẹ"), "home");
    strict_1.default.equal((0, voiceJournal_1.inferCategoryFromTranscript)("Kỷ niệm sinh nhật thật vui"), "memory");
    strict_1.default.equal((0, voiceJournal_1.inferCategoryFromTranscript)("Chuyến đi biển ngắm hoàng hôn"), "travel");
    strict_1.default.equal((0, voiceJournal_1.inferCategoryFromTranscript)("   "), null);
});
(0, node_test_1.default)("buildSlideNarrationText formats natural Vietnamese story narration", () => {
    const text = (0, speechReader_1.buildSlideNarrationText)({
        placeName: "Hồ Xuân Hương",
        caption: "Trời se lạnh và yên bình",
        capturedAtMs: new Date(2026, 10, 22, 7, 30).getTime(),
        provinceNew: "Lâm Đồng",
        weatherLabel: "18°C · Ít mây",
    });
    strict_1.default.ok(text.includes("Ngày 22 tháng 11 năm 2026"));
    strict_1.default.ok(text.includes("tại Hồ Xuân Hương"));
    strict_1.default.ok(text.includes("thời tiết 18°C · Ít mây"));
    strict_1.default.ok(text.includes("Trời se lạnh và yên bình"));
});
(0, node_test_1.default)("computePassportBadges tracks unlocked milestones accurately", () => {
    const empty = (0, passport_1.computePassportBadges)(0, 34);
    strict_1.default.equal(empty.unlockedCount, 0);
    strict_1.default.equal(empty.nextMilestone?.id, "first-step");
    const mid = (0, passport_1.computePassportBadges)(3, 34);
    strict_1.default.equal(mid.unlockedCount, 2);
    strict_1.default.equal(mid.nextMilestone?.id, "nomad-10");
    const all = (0, passport_1.computePassportBadges)(34, 34);
    strict_1.default.equal(all.unlockedCount, 5);
    strict_1.default.equal(all.nextMilestone, null);
});

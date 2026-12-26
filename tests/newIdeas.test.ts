import assert from "node:assert/strict";
import test from "node:test";
import { computePassportBadges } from "../lib/passport";
import { buildSlideNarrationText } from "../lib/speechReader";
import { inferCategoryFromTranscript } from "../lib/voiceJournal";

test("inferCategoryFromTranscript classifies Vietnamese spoken notes", () => {
  assert.equal(inferCategoryFromTranscript("Sáng nay ăn phở cùng bạn ở Đà Lạt"), "food");
  assert.equal(inferCategoryFromTranscript("Về nhà nấu cơm với bố mẹ"), "home");
  assert.equal(inferCategoryFromTranscript("Kỷ niệm sinh nhật thật vui"), "memory");
  assert.equal(inferCategoryFromTranscript("Chuyến đi biển ngắm hoàng hôn"), "travel");
  assert.equal(inferCategoryFromTranscript("   "), null);
});

test("buildSlideNarrationText formats natural Vietnamese story narration", () => {
  const text = buildSlideNarrationText({
    placeName: "Hồ Xuân Hương",
    caption: "Trời se lạnh và yên bình",
    capturedAtMs: new Date(2026, 10, 22, 7, 30).getTime(),
    provinceNew: "Lâm Đồng",
    weatherLabel: "18°C · Ít mây",
  });
  assert.ok(text.includes("Ngày 22 tháng 11 năm 2026"));
  assert.ok(text.includes("tại Hồ Xuân Hương"));
  assert.ok(text.includes("thời tiết 18°C · Ít mây"));
  assert.ok(text.includes("Trời se lạnh và yên bình"));
});

test("computePassportBadges tracks unlocked milestones accurately", () => {
  const empty = computePassportBadges(0, 34);
  assert.equal(empty.unlockedCount, 0);
  assert.equal(empty.nextMilestone?.id, "first-step");

  const mid = computePassportBadges(3, 34);
  assert.equal(mid.unlockedCount, 2);
  assert.equal(mid.nextMilestone?.id, "nomad-10");

  const all = computePassportBadges(34, 34);
  assert.equal(all.unlockedCount, 5);
  assert.equal(all.nextMilestone, null);
});

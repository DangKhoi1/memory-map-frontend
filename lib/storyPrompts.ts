import type { PlaceCategory } from "./db";

function getTimeOfDayPhrase(ms: number): string {
  const hour = new Date(ms).getHours();
  if (hour >= 5 && hour < 9) return "buổi sáng sớm";
  if (hour >= 9 && hour < 12) return "buổi sáng";
  if (hour >= 12 && hour < 14) return "buổi trưa";
  if (hour >= 14 && hour < 18) return "buổi chiều";
  if (hour >= 18 && hour < 22) return "buổi tối";
  return "đêm muộn";
}

export function getCaptionSuggestions(params: {
  placeName?: string;
  category?: PlaceCategory;
  capturedAtMs: number;
  provinceNew?: string | null;
  weatherLabel?: string | null;
}): string[] {
  const { placeName, category = "travel", capturedAtMs, provinceNew, weatherLabel } = params;
  const timePhrase = getTimeOfDayPhrase(capturedAtMs);
  const place = placeName?.trim();
  const prov = provinceNew && provinceNew !== "Ngoài Việt Nam" ? provinceNew : "";
  const locationText = place && prov ? `${place} (${prov})` : place || prov || "nơi này";
  const weatherTail = weatherLabel ? `, trời ${weatherLabel.toLowerCase()}` : "";

  if (category === "food") {
    return [
      `Ghép bàn thưởng thức món ngon tại ${locationText} vào ${timePhrase}.`,
      `Hương vị khó quên ở ${locationText}${weatherTail}.`,
      `Một bữa ăn đáng nhớ cùng nhau tại ${locationText}.`,
    ];
  }

  if (category === "memory") {
    return [
      `Khoảnh khắc đáng nhớ tại ${locationText} vào ${timePhrase}.`,
      `Lưu lại kỷ niệm đẹp ở ${locationText}${weatherTail}.`,
      `Ngày quay lại ${locationText}, cảm xúc vẫn vẹn nguyên.`,
    ];
  }

  if (category === "home") {
    return [
      `Góc quen thuộc tại ${locationText} vào ${timePhrase}.`,
      `Những ngày bình yên ở ${locationText}${weatherTail}.`,
      `Một chiều nhẹ nhàng quanh ${locationText}.`,
    ];
  }

  return [
    `Dừng chân khám phá ${locationText} vào ${timePhrase}${weatherTail}.`,
    `Một góc nhìn thật đẹp tại ${locationText}.`,
    `Ghi dấu hành trình qua ${locationText}.`,
  ];
}

export type StoryDraftStyle = "journal" | "travelogue" | "nostalgic";

/**
 * Tạo bản nháp câu chuyện chỉ từ metadata người dùng đã chọn (không gửi ảnh ra ngoài, không tự bịa sự kiện).
 */
export function generateEditorialStoryDraft(params: {
  tripTitle: string;
  items: Array<{
    dayKey: string;
    placeName?: string;
    caption?: string;
    provinceNew?: string | null;
    weatherLabel?: string | null;
  }>;
  style: StoryDraftStyle;
}): string {
  const { tripTitle, items, style } = params;
  if (items.length === 0) return "";

  const uniqueProvinces = Array.from(
    new Set(items.map((i) => i.provinceNew).filter((p): p is string => Boolean(p)))
  );
  const placesList = items
    .map((i) => i.placeName?.trim() || i.caption?.trim())
    .filter((v): v is string => Boolean(v));

  const header =
    style === "journal"
      ? `Nhật ký ${tripTitle}`
      : style === "travelogue"
        ? `Du ký: ${tripTitle}`
        : `Hồi ức về ${tripTitle}`;

  const placeLine =
    placesList.length > 0
      ? `Các điểm đã đi qua: ${placesList.slice(0, 6).join(" → ")}${placesList.length > 6 ? "…" : ""}.`
      : `Ghi lại ${items.length} khoảnh khắc trên bản đồ.`;

  const provLine =
    uniqueProvinces.length > 0 ? ` Vùng đất: ${uniqueProvinces.join(", ")}.` : "";

  const closing =
    style === "nostalgic"
      ? " Mỗi điểm dừng đều mang một mảnh ký ức riêng để sau này mở lại."
      : style === "travelogue"
        ? " Một hành trình gọn gàng theo từng ngày và từng mục riêng biệt."
        : " Đã lưu lại trọn vẹn theo ngày tháng và tọa độ trên máy.";

  return `${header} — ${placeLine}${provLine}${closing}`;
}

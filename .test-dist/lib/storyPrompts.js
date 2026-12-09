"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCaptionSuggestions = getCaptionSuggestions;
function getTimeOfDayPhrase(ms) {
    const hour = new Date(ms).getHours();
    if (hour >= 5 && hour < 9)
        return "buổi sáng sớm";
    if (hour >= 9 && hour < 12)
        return "buổi sáng";
    if (hour >= 12 && hour < 14)
        return "buổi trưa";
    if (hour >= 14 && hour < 18)
        return "buổi chiều";
    if (hour >= 18 && hour < 22)
        return "buổi tối";
    return "đêm muộn";
}
function getCaptionSuggestions(params) {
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

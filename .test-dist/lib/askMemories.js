"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_ASK_SUGGESTIONS = void 0;
exports.askMyMemories = askMyMemories;
const db_1 = require("./db");
const myPlaces_1 = require("./myPlaces");
exports.DEFAULT_ASK_SUGGESTIONS = [
    "Tôi đã đi bao nhiêu tỉnh?",
    "Những nơi tôi ghé nhiều nhất?",
    "Ký ức năm 2026",
    "Ký ức gần đây nhất",
    "Ảnh chưa có vị trí GPS",
];
function normalizeText(value) {
    return value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .trim();
}
function collectActiveEntries(library) {
    const entries = [];
    for (const { trip, photos } of library) {
        for (const photo of photos) {
            if (photo.isDuplicate)
                continue;
            entries.push({ tripId: trip.id, tripTitle: trip.title, photo });
        }
    }
    return entries.sort((a, b) => {
        const aValid = Number.isFinite(a.photo.capturedAtMs);
        const bValid = Number.isFinite(b.photo.capturedAtMs);
        if (aValid && bValid)
            return b.photo.capturedAtMs - a.photo.capturedAtMs;
        if (aValid)
            return -1;
        if (bValid)
            return 1;
        return 0;
    });
}
/**
 * Local-first natural-language query engine over the user's IndexedDB memories.
 * Runs 100% on-device with zero API cost and never invents facts.
 */
function askMyMemories(question, library) {
    const entries = collectActiveEntries(library);
    const rawQ = question.trim();
    const q = normalizeText(rawQ);
    if (entries.length === 0) {
        return {
            answer: "Hiện bạn chưa có ký ức nào được lưu. Hãy tạo hành trình hoặc dùng nút Lưu ký ức nhanh trên Trang chủ để bắt đầu!",
            entries: [],
            suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
        };
    }
    if (!q) {
        return {
            answer: "Bạn muốn tìm lại ký ức nào? Thử hỏi theo tên địa điểm, tỉnh thành, năm hoặc ghi chú nhé.",
            entries: entries.slice(0, 6),
            suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
        };
    }
    // 1. Stats: provinces / total overview
    if (q.includes("bao nhieu tinh") || q.includes("tinh nao") || q.includes("cac tinh")) {
        const provinces = new Set();
        for (const e of entries) {
            if (e.photo.provinceNew && e.photo.provinceNew !== "Ngoài Việt Nam") {
                provinces.add(e.photo.provinceNew);
            }
        }
        const list = Array.from(provinces).sort((a, b) => a.localeCompare(b, "vi"));
        return {
            answer: list.length > 0
                ? `Bạn đã đặt chân tới ${list.length}/34 tỉnh thành: ${list.join(", ")}.`
                : "Chưa có ký ức nào gắn tọa độ thuộc tỉnh thành Việt Nam.",
            entries: entries.filter((e) => e.photo.provinceNew && e.photo.provinceNew !== "Ngoài Việt Nam").slice(0, 8),
            suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
        };
    }
    // 2. Most visited / revisited places
    if (q.includes("nhieu nhat") ||
        q.includes("quay lai") ||
        q.includes("ghe tham nhieu") ||
        q.includes("thuong den")) {
        const places = (0, myPlaces_1.aggregateMyPlaces)(library).sort((a, b) => b.visitCount - a.visitCount);
        const top = places.slice(0, 3);
        if (top.length === 0) {
            return {
                answer: "Chưa có đủ dữ liệu địa điểm để thống kê nơi ghé nhiều nhất.",
                entries: [],
                suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
            };
        }
        const summary = top.map((p) => `${p.name} (${p.visitCount} lần)`).join(", ");
        const topNames = new Set(top.map((p) => normalizeText(p.name)));
        const matched = entries.filter((e) => topNames.has(normalizeText(e.photo.placeName || "")));
        return {
            answer: `Những nơi bạn ghé nhiều nhất: ${summary}.`,
            entries: (matched.length > 0 ? matched : entries).slice(0, 8),
            suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
        };
    }
    // 3. Missing GPS photos
    if (q.includes("chua co vi tri") || q.includes("thieu gps") || q.includes("chua co gps")) {
        const missing = entries.filter((e) => e.photo.latitude === null || e.photo.longitude === null);
        return {
            answer: missing.length > 0
                ? `Hiện có ${missing.length} ký ức chưa có tọa độ GPS. Bạn có thể mở hành trình tương ứng và chọn tab "Bổ sung vị trí" để gắn thủ công hoặc nhập file GPX.`
                : "Tuyệt vời! Tất cả ký ức của bạn đều đã có tọa độ GPS.",
            entries: missing.slice(0, 12),
            suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
        };
    }
    // 4. Recent memories
    if (q.includes("gan day") || q.includes("moi nhat") || q.includes("vua luu")) {
        const recent = entries.slice(0, 6);
        const latest = recent[0];
        const dateLabel = Number.isFinite(latest.photo.capturedAtMs)
            ? (0, db_1.formatDateDDMMYY)(latest.photo.capturedAtMs)
            : "không rõ ngày";
        return {
            answer: `Ký ức gần đây nhất là "${latest.photo.placeName || latest.photo.caption || latest.tripTitle}" (${dateLabel}) trong hành trình "${latest.tripTitle}".`,
            entries: recent,
            suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
        };
    }
    // 5. Year filter (e.g. "nam 2026" or "2026")
    const yearMatch = q.match(/\b(19|20)\d{2}\b/);
    if (yearMatch) {
        const year = Number(yearMatch[0]);
        const matched = entries.filter((e) => Number.isFinite(e.photo.capturedAtMs) &&
            new Date(e.photo.capturedAtMs).getFullYear() === year);
        return {
            answer: matched.length > 0
                ? `Tìm thấy ${matched.length} ký ức trong năm ${year}.`
                : `Không có ký ức nào được ghi nhận trong năm ${year}.`,
            entries: matched.slice(0, 12),
            suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
        };
    }
    // 6. Keyword matching across placeName, caption, province, tripTitle, groupName, category
    const stopWords = new Set([
        "toi",
        "minh",
        "da",
        "di",
        "o",
        "tai",
        "khi",
        "nao",
        "ky",
        "uc",
        "anh",
        "hinh",
        "co",
        "nhung",
        "cai",
        "gi",
        "va",
        "voi",
        "cho",
        "tim",
        "xem",
        "cac",
        "cua",
        "la",
    ]);
    const tokens = q
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2 && !stopWords.has(t));
    const matched = tokens.length > 0
        ? entries.filter((e) => {
            const haystack = normalizeText([
                e.tripTitle,
                e.photo.placeName ?? "",
                e.photo.caption ?? "",
                e.photo.provinceNew ?? "",
                e.photo.provinceOld ?? "",
                e.photo.groupName ?? "",
                (0, db_1.getCategoryLabel)(e.photo.category),
            ].join(" "));
            return tokens.every((tk) => haystack.includes(tk));
        })
        : [];
    if (matched.length > 0) {
        const tripNames = Array.from(new Set(matched.map((m) => m.tripTitle)));
        return {
            answer: `Tìm thấy ${matched.length} ký ức khớp "${rawQ}" trong ${tripNames.length} hành trình (${tripNames.slice(0, 3).join(", ")}).`,
            entries: matched.slice(0, 12),
            suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
        };
    }
    return {
        answer: `Mình chưa tìm thấy ký ức nào khớp "${rawQ}". Bạn thử hỏi tên tỉnh thành, tên hành trình, năm (ví dụ: 2026) hoặc chọn một gợi ý bên dưới nhé.`,
        entries: [],
        suggestions: exports.DEFAULT_ASK_SUGGESTIONS,
    };
}

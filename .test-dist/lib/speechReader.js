"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSpeechSynthesisSupported = isSpeechSynthesisSupported;
exports.buildSlideNarrationText = buildSlideNarrationText;
exports.stopSpeaking = stopSpeaking;
exports.speakVietnamese = speakVietnamese;
const db_1 = require("./db");
function isSpeechSynthesisSupported() {
    return (typeof window !== "undefined" &&
        typeof window.speechSynthesis !== "undefined" &&
        typeof window.SpeechSynthesisUtterance !== "undefined");
}
/**
 * Dựng lời kể tự nhiên bằng tiếng Việt từ thông tin slide ký ức.
 */
function buildSlideNarrationText(photo) {
    const parts = [];
    const dateLabel = Number.isFinite(photo.capturedAtMs) ? (0, db_1.formatDateDDMMYY)(photo.capturedAtMs) : "";
    if (dateLabel) {
        const [dd, mm, yy] = dateLabel.split("/");
        if (dd && mm && yy) {
            parts.push(`Ngày ${Number(dd)} tháng ${Number(mm)} năm 20${yy}`);
        }
        else {
            parts.push(`Ngày ${dateLabel}`);
        }
    }
    if (photo.placeName?.trim()) {
        parts.push(`tại ${photo.placeName.trim()}`);
    }
    else if (photo.provinceNew?.trim() && photo.provinceNew !== "Ngoài Việt Nam") {
        parts.push(`tại ${photo.provinceNew.trim()}`);
    }
    if (photo.weatherLabel?.trim()) {
        parts.push(`thời tiết ${photo.weatherLabel.trim()}`);
    }
    if (photo.caption?.trim()) {
        parts.push(photo.caption.trim());
    }
    return parts.join(". ").trim() || "Một khoảnh khắc đáng nhớ trong hành trình của bạn.";
}
function stopSpeaking() {
    if (!isSpeechSynthesisSupported())
        return;
    try {
        window.speechSynthesis.cancel();
    }
    catch {
        // ignore
    }
}
function speakVietnamese(text, callbacks) {
    if (!isSpeechSynthesisSupported() || !text.trim())
        return false;
    try {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(text);
        utterance.lang = "vi-VN";
        utterance.rate = 0.96;
        const voices = window.speechSynthesis.getVoices();
        const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith("vi"));
        if (viVoice) {
            utterance.voice = viVoice;
        }
        utterance.onend = () => callbacks?.onEnd?.();
        utterance.onerror = () => callbacks?.onError?.();
        window.speechSynthesis.speak(utterance);
        return true;
    }
    catch {
        callbacks?.onError?.();
        return false;
    }
}

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.describeWmoWeatherCode = describeWmoWeatherCode;
exports.fetchHistoricalWeather = fetchHistoricalWeather;
const db_1 = require("./db");
const WMO_LABELS = [
    { codes: [0], label: "Trời quang" },
    { codes: [1, 2], label: "Ít mây" },
    { codes: [3], label: "Nhiều mây" },
    { codes: [45, 48], label: "Sương mù" },
    { codes: [51, 53, 55, 56, 57], label: "Mưa phùn" },
    { codes: [61, 63, 65, 66, 67, 80, 81, 82], label: "Có mưa" },
    { codes: [71, 73, 75, 77, 85, 86], label: "Tuyết rơi" },
    { codes: [95, 96, 99], label: "Dông" },
];
function describeWmoWeatherCode(code) {
    if (typeof code !== "number")
        return "Thời tiết ôn hòa";
    const match = WMO_LABELS.find((item) => item.codes.includes(code));
    return match?.label ?? "Thời tiết ôn hòa";
}
const weatherCache = new Map();
async function fetchHistoricalWeather(latitude, longitude, capturedAtMs) {
    const isoDate = (0, db_1.toIsoDate)(capturedAtMs);
    if (!isoDate)
        return null;
    const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)}::${isoDate}`;
    const cached = weatherCache.get(cacheKey);
    if (cached)
        return cached;
    const now = Date.now();
    const ageDays = (now - capturedAtMs) / (1000 * 60 * 60 * 24);
    if (ageDays < -1)
        return null;
    const baseUrl = ageDays > 5
        ? "https://archive-api.open-meteo.com/v1/archive"
        : "https://api.open-meteo.com/v1/forecast";
    const params = new URLSearchParams({
        latitude: latitude.toFixed(4),
        longitude: longitude.toFixed(4),
        start_date: isoDate,
        end_date: isoDate,
        daily: "weather_code,temperature_2m_max,temperature_2m_min",
        timezone: "auto",
    });
    try {
        const res = await fetch(`${baseUrl}?${params.toString()}`);
        if (!res.ok)
            return null;
        const data = (await res.json());
        const code = data.daily?.weather_code?.[0];
        const tMax = data.daily?.temperature_2m_max?.[0];
        const tMin = data.daily?.temperature_2m_min?.[0];
        if (typeof tMax !== "number" && typeof tMin !== "number")
            return null;
        const avgTemp = typeof tMax === "number" && typeof tMin === "number"
            ? Math.round((tMax + tMin) / 2)
            : Math.round((tMax ?? tMin));
        const label = `${avgTemp}°C · ${describeWmoWeatherCode(code)}`;
        weatherCache.set(cacheKey, label);
        return label;
    }
    catch {
        return null;
    }
}

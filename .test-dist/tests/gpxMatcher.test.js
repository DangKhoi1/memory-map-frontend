"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = __importDefault(require("node:test"));
const gpxMatcher_1 = require("../lib/gpxMatcher");
function makePhoto(id, isoTime, lat = null) {
    return {
        id,
        tripId: "trip-gpx",
        fileName: `${id}.jpg`,
        fileSizeKB: 120,
        isHeic: false,
        capturedAtMs: Date.parse(isoTime),
        capturedAtLabel: isoTime,
        dayKey: "17/12/26",
        latitude: lat,
        longitude: lat,
        camera: null,
        thumbnailUrl: null,
        storyUrl: null,
        locationSource: lat === null ? "none" : "exif",
    };
}
(0, node_test_1.default)("parseGpxTrackPoints parses trkpt entries, sorts by time, and ignores invalid entries", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <gpx version="1.1">
      <trk><trkseg>
        <trkpt lat="11.946" lon="108.442"><time>2026-12-17T08:10:00Z</time></trkpt>
        <trkpt lat="invalid" lon="108.440"><time>2026-12-17T08:05:00Z</time></trkpt>
        <trkpt lat="11.940" lon="108.438"><time>2026-12-17T08:00:00Z</time></trkpt>
      </trkseg></trk>
    </gpx>`;
    const points = (0, gpxMatcher_1.parseGpxTrackPoints)(xml);
    strict_1.default.equal(points.length, 2);
    strict_1.default.equal(points[0].lat, 11.94);
    strict_1.default.equal(points[1].lat, 11.946);
});
(0, node_test_1.default)("matchPhotosWithGpxTrack interpolates coordinates, applies camera offset, and respects maxDiffMinutes", () => {
    const track = [
        { lat: 11.94, lng: 108.44, timeMs: Date.parse("2026-12-17T08:00:00Z") },
        { lat: 11.95, lng: 108.45, timeMs: Date.parse("2026-12-17T08:10:00Z") },
    ];
    const photos = [
        makePhoto("mid", "2026-12-17T08:05:00Z"),
        makePhoto("offset", "2026-12-17T07:05:00Z"), // needs +60 min offset
        makePhoto("too-far", "2026-12-17T10:00:00Z"),
    ];
    const matchedDefault = (0, gpxMatcher_1.matchPhotosWithGpxTrack)(photos, track, {
        cameraOffsetMinutes: 0,
        maxDiffMinutes: 10,
    });
    strict_1.default.equal(matchedDefault.length, 1);
    strict_1.default.equal(matchedDefault[0].photoId, "mid");
    strict_1.default.ok(Math.abs(matchedDefault[0].latitude - 11.945) < 0.0001);
    strict_1.default.equal(matchedDefault[0].provinceNew, "Lâm Đồng");
    const matchedOffset = (0, gpxMatcher_1.matchPhotosWithGpxTrack)([photos[1]], track, {
        cameraOffsetMinutes: 60,
        maxDiffMinutes: 10,
    });
    strict_1.default.equal(matchedOffset.length, 1);
    strict_1.default.ok(Math.abs(matchedOffset[0].latitude - 11.945) < 0.0001);
});

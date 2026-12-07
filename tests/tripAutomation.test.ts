import assert from "node:assert/strict";
import test from "node:test";
import type { MemoryPhoto } from "../lib/db";
import { lookupVietnamProvince } from "../lib/provinces";
import {
  calculateTotalDistanceKm,
  detectHomeLocation,
  haversineDistanceKm,
  isNearHome,
  runJourneyAutomation,
} from "../lib/tripAutomation";

function makePhoto(overrides: Partial<MemoryPhoto> = {}): MemoryPhoto {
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

test("haversineDistanceKm computes 0 for identical coordinates and accurate inter-city distance", () => {
  assert.equal(haversineDistanceKm(11.94, 108.45, 11.94, 108.45), 0);
  const hnToHcm = haversineDistanceKm(21.0285, 105.8542, 10.8231, 106.6297);
  assert.ok(hnToHcm > 1100 && hnToHcm < 1200, `Expected ~1140km, got ${hnToHcm}`);
});

test("detectHomeLocation returns null for fewer than 3 photos and detects night cluster", () => {
  const two = [makePhoto({ id: "1" }), makePhoto({ id: "2" })];
  assert.equal(detectHomeLocation(two), null);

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

  const home = detectHomeLocation(homeCluster);
  assert.ok(home !== null);
  assert.ok(Math.abs(home.lat - 10.7765) < 0.01);
  assert.ok(Math.abs(home.lng - 106.7015) < 0.01);
});

test("isNearHome respects radiusKm and handles missing coordinates", () => {
  assert.equal(isNearHome(null, 106.7, 10.77, 106.7, 1), false);
  assert.equal(isNearHome(10.771, 106.701, 10.77, 106.7, 1), true);
  assert.equal(isNearHome(10.85, 106.7, 10.77, 106.7, 1), false);
});

test("runJourneyAutomation detects near-duplicate photos and splits chapters", () => {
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

  const res = runJourneyAutomation(photos);
  assert.equal(res.duplicateCount, 1);
  assert.equal(res.chapterCount, 2);
  assert.equal(res.updatedPhotos.find((p) => p.id === "a-dup")?.isDuplicate, true);
  assert.ok(calculateTotalDistanceKm(res.updatedPhotos) > 50);
});

test("lookupVietnamProvince identifies Da Lat and labels outside Vietnam", () => {
  const dalat = lookupVietnamProvince(11.9404, 108.4583);
  assert.ok(dalat !== null);
  assert.match(dalat.provinceNew, /Lâm Đồng/i);

  const outside = lookupVietnamProvince(35.6762, 139.6503);
  assert.deepEqual(outside, { provinceNew: "Ngoài Việt Nam", provinceOld: "Quốc tế" });
});

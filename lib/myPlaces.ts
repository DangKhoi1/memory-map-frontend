import type { MemoryPhoto, TripRecord } from "./db";
import { haversineDistanceKm } from "./tripAutomation";

export interface PlaceVisit {
  tripId: string;
  tripTitle: string;
  photo: MemoryPhoto;
  capturedAtMs: number;
  groupName: string;
}

export interface AggregatedPlace {
  id: string;
  name: string;
  provinceNew: string | null;
  latitude: number;
  longitude: number;
  visitCount: number;
  tripCount: number;
  firstVisitedMs: number;
  lastVisitedMs: number;
  visits: PlaceVisit[];
  hasThenAndNow: boolean;
}

/**
 * Tổng hợp các địa điểm từng ghé thăm từ toàn bộ thư viện mà không làm thay đổi dữ liệu gốc
 * hay quy tắc nối tuyến của từng nhóm ký ức.
 */
export function aggregateMyPlaces(
  library: Array<{ trip: TripRecord; photos: MemoryPhoto[] }>
): AggregatedPlace[] {
  const clusters: Array<{
    lat: number;
    lng: number;
    name: string;
    provinceNew: string | null;
    visits: PlaceVisit[];
  }> = [];

  for (const { trip, photos } of library) {
    for (const photo of photos) {
      if (photo.isDuplicate) continue;
      if (photo.latitude === null || photo.longitude === null) continue;

      const label = (photo.placeName || photo.caption || photo.fileName).trim();
      const groupName = (photo.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";

      const match = clusters.find((c) => {
        const dist = haversineDistanceKm(c.lat, c.lng, photo.latitude!, photo.longitude!);
        if (dist <= 0.15) return true;
        if (
          photo.placeName &&
          c.name.toLowerCase() === photo.placeName.trim().toLowerCase() &&
          dist <= 1.0
        ) {
          return true;
        }
        return false;
      });

      const visit: PlaceVisit = {
        tripId: trip.id,
        tripTitle: trip.title,
        photo,
        capturedAtMs: photo.capturedAtMs,
        groupName,
      };

      if (match) {
        match.visits.push(visit);
        if (!match.provinceNew && photo.provinceNew) {
          match.provinceNew = photo.provinceNew;
        }
      } else {
        clusters.push({
          lat: photo.latitude,
          lng: photo.longitude,
          name: label,
          provinceNew: photo.provinceNew ?? null,
          visits: [visit],
        });
      }
    }
  }

  return clusters
    .map((cluster, idx) => {
      const sorted = [...cluster.visits].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
      const uniqueTrips = new Set(sorted.map((v) => v.tripId));
      const firstVisitedMs = sorted[0].capturedAtMs;
      const lastVisitedMs = sorted[sorted.length - 1].capturedAtMs;
      const daySpan = (lastVisitedMs - firstVisitedMs) / (1000 * 60 * 60 * 24);
      const photoVisits = sorted.filter((v) => Boolean(v.photo.storyUrl || v.photo.thumbnailUrl));

      return {
        id: `myplace-${idx}-${sorted[0].photo.id}`,
        name: cluster.name,
        provinceNew: cluster.provinceNew,
        latitude: cluster.lat,
        longitude: cluster.lng,
        visitCount: sorted.length,
        tripCount: uniqueTrips.size,
        firstVisitedMs,
        lastVisitedMs,
        visits: sorted,
        hasThenAndNow: photoVisits.length >= 2 && daySpan >= 1,
      };
    })
    .sort((a, b) => b.visitCount - a.visitCount || b.lastVisitedMs - a.lastVisitedMs);
}

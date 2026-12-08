export interface PlaceSearchSuggestion {
  id: string;
  name: string;
  address: string;
  source: "vietmap" | "nominatim";
  refId?: string;
  lat?: number;
  lng?: number;
}

export interface PlaceCoordinates {
  lat: number;
  lng: number;
  label: string;
}

interface VietmapAutocompleteItem {
  ref_id?: string;
  name?: string;
  address?: string;
  display?: string;
}

interface VietmapPlaceResponse {
  lat?: number;
  lng?: number;
  name?: string;
  display?: string;
}

interface NominatimItem {
  place_id?: number;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
}

// Nếu key hiện tại là Tilemap Key (không có quyền Services API -> 401/403/423),
// đánh dấu để các lần gõ sau đi thẳng qua Nominatim fallback mà không tốn thêm request lỗi.
let vietmapServicesUnavailable = false;

function getVietmapSearchKey(): string | undefined {
  const servicesKey = process.env.NEXT_PUBLIC_VIETMAP_SERVICES_KEY?.trim();
  if (servicesKey) return servicesKey;
  return process.env.NEXT_PUBLIC_VIETMAP_API_KEY?.trim() || undefined;
}

async function searchWithNominatim(
  trimmed: string,
  signal?: AbortSignal
): Promise<PlaceSearchSuggestion[]> {
  const nomParams = new URLSearchParams({
    format: "json",
    q: trimmed,
    limit: "6",
    "accept-language": "vi",
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${nomParams.toString()}`, {
    signal,
  });
  if (!res.ok) {
    throw new Error(`Tìm kiếm địa điểm lỗi (${res.status})`);
  }
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) return [];

  return (data as NominatimItem[])
    .map((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
      const full = item.display_name?.trim() ?? "";
      const firstPart = item.name?.trim() || full.split(",")[0]?.trim() || trimmed;
      return {
        id: String(item.place_id ?? `${lat},${lng}`),
        name: firstPart,
        address: full,
        source: "nominatim" as const,
        lat,
        lng,
      } satisfies PlaceSearchSuggestion;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

export async function searchPlaceSuggestions(
  query: string,
  focus?: { lat: number; lng: number },
  signal?: AbortSignal
): Promise<PlaceSearchSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const vietmapKey = getVietmapSearchKey();

  if (vietmapKey && !vietmapServicesUnavailable) {
    try {
      const params = new URLSearchParams({
        apikey: vietmapKey,
        text: trimmed,
        display_type: "1",
      });
      if (focus) {
        params.set("focus", `${focus.lat.toFixed(6)},${focus.lng.toFixed(6)}`);
      }

      const res = await fetch(
        `https://maps.vietmap.vn/api/autocomplete/v4?${params.toString()}`,
        { signal }
      );
      if (res.ok) {
        const data = (await res.json()) as unknown;
        if (Array.isArray(data)) {
          return (data as VietmapAutocompleteItem[])
            .filter((item): item is VietmapAutocompleteItem & { ref_id: string } =>
              Boolean(item?.ref_id)
            )
            .slice(0, 6)
            .map((item) => ({
              id: item.ref_id,
              refId: item.ref_id,
              name: item.name?.trim() || item.display?.trim() || trimmed,
              address: item.address?.trim() || item.display?.trim() || "",
              source: "vietmap" as const,
            }));
        }
      } else if (res.status === 401 || res.status === 403 || res.status === 423) {
        vietmapServicesUnavailable = true;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        throw err;
      }
      // VietMap trả 423 (Locked) hoặc thiếu CORS header khi dùng Tilemap key -> chuyển hẳn sang Nominatim
      vietmapServicesUnavailable = true;
    }
  }

  return searchWithNominatim(trimmed, signal);
}

export async function resolvePlaceCoordinates(
  suggestion: PlaceSearchSuggestion
): Promise<PlaceCoordinates | null> {
  if (
    suggestion.source === "nominatim" &&
    typeof suggestion.lat === "number" &&
    typeof suggestion.lng === "number"
  ) {
    return {
      lat: suggestion.lat,
      lng: suggestion.lng,
      label: suggestion.name,
    };
  }

  const vietmapKey = getVietmapSearchKey();
  if (!vietmapKey || !suggestion.refId) return null;

  const params = new URLSearchParams({
    apikey: vietmapKey,
    refid: suggestion.refId,
  });
  const res = await fetch(`https://maps.vietmap.vn/api/place/v4?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`VietMap Place lỗi (${res.status})`);
  }
  const data = (await res.json()) as VietmapPlaceResponse;
  if (typeof data.lat !== "number" || typeof data.lng !== "number") {
    return null;
  }

  return {
    lat: data.lat,
    lng: data.lng,
    label: data.name?.trim() || data.display?.trim() || suggestion.name,
  };
}

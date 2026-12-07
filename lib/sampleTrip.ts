import { formatDateDDMMYY, formatDateTimeDDMMYY, type MemoryPhoto } from "./db";

function createPostcardSvg(title: string, subtitle: string, bgTop: string, bgBottom: string): string {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="720" height="540" viewBox="0 0 720 540">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${bgTop}" />
          <stop offset="100%" stop-color="${bgBottom}" />
        </linearGradient>
      </defs>
      <rect width="720" height="540" fill="url(#g)" />
      <circle cx="560" cy="130" r="56" fill="rgba(255,255,255,0.22)" />
      <path d="M0 400 Q180 310 360 370 T720 340 L720 540 L0 540 Z" fill="rgba(27,67,50,0.45)" />
      <path d="M0 440 Q220 380 440 430 T720 410 L720 540 L0 540 Z" fill="rgba(20,19,17,0.55)" />
      <text x="360" y="455" text-anchor="middle" font-family="sans-serif" font-size="32" font-weight="700" fill="#faf7f2">${title}</text>
      <text x="360" y="492" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#e7e0d4">${subtitle}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function createSampleDalatTrip(tripId = "trip-sample-dalat"): MemoryPhoto[] {
  const stops = [
    {
      id: "sample-dalat-1",
      fileName: "Quảng trường Lâm Viên.jpg",
      placeName: "Quảng trường Lâm Viên",
      groupName: "Chuyến đi ban ngày",
      capturedAtMs: new Date("2026-03-14T08:30:00+07:00").getTime(),
      dayKey: "14/03/26",
      latitude: 11.940419,
      longitude: 108.442258,
      title: "Quảng trường Lâm Viên",
      subtitle: "Sáng sớm se lạnh bên hồ Xuân Hương",
      colors: ["#f59e0b", "#1b4332"] as const,
      hasGps: true,
    },
    {
      id: "sample-dalat-2",
      fileName: "Ga Đà Lạt.jpg",
      placeName: "Ga Đà Lạt",
      groupName: "Chuyến đi ban ngày",
      capturedAtMs: new Date("2026-03-14T14:15:00+07:00").getTime(),
      dayKey: "14/03/26",
      latitude: 11.94205,
      longitude: 108.45457,
      title: "Ga Đà Lạt",
      subtitle: "Toa tàu gỗ cổ màu vàng cam",
      colors: ["#d97706", "#78350f"] as const,
      hasGps: true,
    },
    {
      id: "sample-dalat-3",
      fileName: "Đồi chè Cầu Đất.jpg",
      placeName: "Đồi chè Cầu Đất",
      groupName: "Săn mây buổi sáng",
      capturedAtMs: new Date("2026-03-15T06:20:00+07:00").getTime(),
      dayKey: "15/03/26",
      latitude: null,
      longitude: null,
      title: "Săn mây Cầu Đất",
      subtitle: "Ảnh gửi qua Zalo — hãy thử gắn vị trí trên bản đồ",
      colors: ["#0284c7", "#1e293b"] as const,
      hasGps: false,
    },
    {
      id: "sample-dalat-4",
      fileName: "Hồ Tuyền Lâm.jpg",
      placeName: "Hồ Tuyền Lâm",
      groupName: "Hoàng hôn riêng tư",
      capturedAtMs: new Date("2026-03-15T16:40:00+07:00").getTime(),
      dayKey: "15/03/26",
      latitude: 11.89427,
      longitude: 108.43103,
      title: "Hồ Tuyền Lâm",
      subtitle: "Hoàng hôn giữa rừng thông",
      colors: ["#b45309", "#1c1917"] as const,
      hasGps: true,
    },
  ];

  return stops.map((s) => {
    const img = createPostcardSvg(s.title, s.subtitle, s.colors[0], s.colors[1]);
    return {
      id: `${tripId}-${s.id}`,
      tripId,
      fileName: s.fileName,
      placeName: s.placeName,
      groupName: s.groupName,
      fileSizeKB: 420,
      isHeic: false,
      capturedAtMs: s.capturedAtMs,
      capturedAtLabel: formatDateTimeDDMMYY(s.capturedAtMs),
      dayKey: formatDateDDMMYY(s.capturedAtMs),
      latitude: s.latitude,
      longitude: s.longitude,
      camera: "Mẫu hành trình",
      thumbnailUrl: img,
      storyUrl: img,
      locationSource: s.hasGps ? "exif" : "none",
      caption: s.subtitle,
      chapter: "Chặng 1 · Lâm Đồng",
      provinceNew: s.hasGps ? "Lâm Đồng" : null,
      provinceOld: s.hasGps ? "Lâm Đồng · Bình Thuận · Đắk Nông" : null,
    };
  });
}

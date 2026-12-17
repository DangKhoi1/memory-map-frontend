import { expandPhotosToStorySlides, isStandalonePlace, type MemoryPhoto } from "./db";
import { calculateTotalDistanceKm, isNearHome } from "./tripAutomation";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Không tải được ảnh"));
    img.src = src;
  });
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
) {
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  ctx.fillText(`${clipped}…`, x, y);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export interface SummaryStats {
  provinceCount: number;
  provincesList: Array<{ provinceNew: string; provinceOld: string | null }>;
  totalDistanceKm: number;
  stopCount: number;
  photoCount: number;
}

export function computeSummaryStats(photos: MemoryPhoto[]): SummaryStats {
  const active = photos.filter((p) => !p.isDuplicate);
  const provMap = new Map<string, string | null>();

  for (const p of active) {
    if (p.provinceNew && p.provinceNew !== "Ngoài Việt Nam") {
      if (!provMap.has(p.provinceNew)) {
        provMap.set(p.provinceNew, p.provinceOld ?? null);
      }
    }
  }

  const located = active.filter((p) => p.latitude !== null && p.longitude !== null);

  return {
    provinceCount: provMap.size,
    provincesList: Array.from(provMap.entries()).map(([provinceNew, provinceOld]) => ({
      provinceNew,
      provinceOld,
    })),
    totalDistanceKm: calculateTotalDistanceKm(active),
    stopCount: located.length,
    photoCount: photos.length,
  };
}

export async function exportSummaryCardPng(params: {
  tripTitle: string;
  photos: MemoryPhoto[];
  homeLat: number | null;
  homeLng: number | null;
  privacyBlurEnabled: boolean;
  blurRadiusKm: number;
}): Promise<void> {
  const { tripTitle, photos, homeLat, homeLng, privacyBlurEnabled, blurRadiusKm } = params;
  const stats = computeSummaryStats(photos);

  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ Canvas 2D.");

  // Nền giấy ấm + họa tiết đồng mức & tuyến chấm nhẹ nhàng
  ctx.fillStyle = "#f6efe3";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.strokeStyle = "rgba(31, 95, 91, 0.08)";
  ctx.lineWidth = 2;
  for (let r = 140; r <= 420; r += 56) {
    ctx.beginPath();
    ctx.ellipse(980, 140, r, r * 0.72, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(120, 1210, r * 0.9, r * 0.65, 0.25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = "rgba(217, 102, 59, 0.16)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(70, 180);
  ctx.bezierCurveTo(340, 90, 720, 260, 1010, 160);
  ctx.stroke();
  ctx.restore();

  // Khung viền tinh tế
  ctx.strokeStyle = "#e2d6c3";
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 40, 40, 1000, 1270, 28);
  ctx.stroke();

  // Tiêu đề hành trình
  ctx.fillStyle = "#2b2a33";
  ctx.font = "700 48px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.fillText(tripTitle.slice(0, 32), 84, 132);

  ctx.fillStyle = "#57534e";
  ctx.font = "500 24px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.fillText("Bản đồ Ký ức Cá nhân · Tổng kết hành trình", 84, 176);

  // 3 ô chỉ số
  const metricCards = [
    { label: "Tỉnh đã đi", value: String(stats.provinceCount) },
    { label: "Quãng đường (ước tính)", value: `${stats.totalDistanceKm} km` },
    { label: "Điểm kỷ niệm", value: String(stats.stopCount) },
  ];

  metricCards.forEach((m, i) => {
    const x = 84 + i * 312;
    const y = 220;
    ctx.fillStyle = "#f2ece1";
    drawRoundedRect(ctx, x, y, 288, 136, 18);
    ctx.fill();

    ctx.fillStyle = "#78716c";
    ctx.font = "500 22px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(m.label, x + 24, y + 48);

    ctx.fillStyle = i === 0 ? "#1f5f5b" : "#2b2a33";
    ctx.font = "700 44px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(m.value, x + 24, y + 106);
  });

  // Khung bản đồ tuyến đường
  const mapX = 84;
  const mapY = 396;
  const mapW = 912;
  const mapH = 480;
  ctx.fillStyle = "#efe8dc";
  drawRoundedRect(ctx, mapX, mapY, mapW, mapH, 22);
  ctx.fill();

  const geo = photos.filter(
    (p): p is MemoryPhoto & { latitude: number; longitude: number } =>
      p.latitude !== null &&
      p.longitude !== null &&
      !p.isDuplicate &&
      !isStandalonePlace(p) &&
      !(privacyBlurEnabled && isNearHome(p.latitude, p.longitude, homeLat, homeLng, blurRadiusKm))
  );

  if (geo.length > 0) {
    const lats = geo.map((g) => g.latitude);
    const lngs = geo.map((g) => g.longitude);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const padLat = Math.max(0.02, (maxLat - minLat) * 0.18);
    const padLng = Math.max(0.02, (maxLng - minLng) * 0.18);

    const project = (lat: number, lng: number) => {
      const nx = (lng - (minLng - padLng)) / (maxLng - minLng + padLng * 2);
      const ny = 1 - (lat - (minLat - padLat)) / (maxLat - minLat + padLat * 2);
      return {
        x: mapX + 48 + nx * (mapW - 96),
        y: mapY + 48 + ny * (mapH - 96),
      };
    };

    const points = geo.map((g) => project(g.latitude, g.longitude));

    // Vẽ đường nối nét liền mảnh
    ctx.strokeStyle = "#d9663b";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();

    // Vẽ các điểm dừng
    points.forEach((pt, idx) => {
      ctx.fillStyle = idx === 0 || idx === points.length - 1 ? "#d9663b" : "#1f5f5b";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.stroke();
    });
  } else {
    ctx.fillStyle = "#78716c";
    ctx.font = "500 24px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText("Chưa có tọa độ ngoài vùng nhà để vẽ tuyến đường", mapX + 170, mapY + 245);
  }

  // Danh sách các tỉnh đã đi
  ctx.fillStyle = "#2b2a33";
  ctx.font = "700 28px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.fillText("Các tỉnh thành đã ghé qua", 84, 940);

  const visibleProvinces = stats.provincesList.slice(0, 6);
  visibleProvinces.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 84 + col * 468;
    const y = 980 + row * 82;

    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, x, y, 444, 68, 14);
    ctx.fill();
    ctx.strokeStyle = "#e7e0d4";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#1f5f5b";
    ctx.font = "700 22px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    drawFittedText(ctx, p.provinceNew, x + 20, y + 30, 404);

    if (p.provinceOld) {
      ctx.fillStyle = "#78716c";
      ctx.font = "400 17px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      drawFittedText(ctx, `Trước sáp nhập: ${p.provinceOld}`, x + 20, y + 54, 404);
    }
  });

  // Footer
  ctx.fillStyle = "#78716c";
  ctx.font = "500 20px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
  ctx.fillText("Tạo trên máy cá nhân · Bảo vệ vị trí riêng tư", 84, 1268);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Không tạo được file PNG.");

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tong-ket-hanh-trinh.png`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportStoryVideo9x16(params: {
  tripTitle: string;
  photos: MemoryPhoto[];
  slideDurationSec?: number;
  includeAmbientAudio?: boolean;
  onProgress: (percent: number) => void;
}): Promise<{ blob: Blob; extension: string }> {
  const {
    tripTitle,
    photos,
    slideDurationSec = 2.4,
    includeAmbientAudio = false,
    onProgress,
  } = params;

  if (typeof MediaRecorder === "undefined") {
    throw new Error("Trình duyệt này chưa hỗ trợ ghi video MediaRecorder.");
  }

  const slides = expandPhotosToStorySlides(photos).slice(0, 24);
  if (slides.length === 0) {
    throw new Error("Cần ít nhất 1 ảnh có thể xem trước để xuất video.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không khởi tạo được Canvas 2D.");

  const mimeCandidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm",
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "video/webm";
  const extension = mimeType.includes("mp4") ? "mp4" : "webm";

  const stream = canvas.captureStream(30);
  let audioCtx: AudioContext | null = null;
  let audioTimer: number | null = null;

  if (includeAmbientAudio && typeof AudioContext !== "undefined") {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      const masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.08;
      masterGain.connect(dest);

      const chords = [
        [261.63, 329.63, 392.0],
        [220.0, 261.63, 329.63],
        [174.61, 220.0, 261.63],
        [196.0, 246.94, 293.66],
      ];
      let step = 0;
      const playChord = () => {
        if (!audioCtx || audioCtx.state === "closed") return;
        const notes = chords[step % chords.length];
        step += 1;
        const now = audioCtx.currentTime;
        for (const freq of notes) {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.3, now + 0.4);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 2.3);
          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(now);
          osc.stop(now + 2.35);
        }
      };

      playChord();
      audioTimer = window.setInterval(playChord, 2200);
      for (const track of dest.stream.getAudioTracks()) {
        stream.addTrack(track);
      }
    } catch {
      // Bỏ qua nếu trình duyệt chặn AudioContext
    }
  }

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const loadedImages = await Promise.all(
    slides.map(async (s) => {
      const src = s.storyUrl ?? s.thumbnailUrl!;
      try {
        return await loadImage(src);
      } catch {
        return null;
      }
    })
  );

  const FPS = 30;
  const SECONDS_PER_SLIDE = Math.min(5, Math.max(1.2, slideDurationSec));
  const FRAMES_PER_SLIDE = Math.round(FPS * SECONDS_PER_SLIDE);
  const TOTAL_FRAMES = slides.length * FRAMES_PER_SLIDE;

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  recorder.start(250);

  for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
    const slideIdx = Math.floor(frame / FRAMES_PER_SLIDE);
    const localProgress = (frame % FRAMES_PER_SLIDE) / FRAMES_PER_SLIDE;
    const slide = slides[slideIdx];
    const img = loadedImages[slideIdx];

    // Nền tối ấm kiểu rạp chiếu
    ctx.fillStyle = "#141311";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (img) {
      const boxX = 28;
      const boxY = 140;
      const boxW = 664;
      const boxH = 920;
      const imgRatio = img.width / img.height;
      const boxRatio = boxW / boxH;

      // Lớp nền mờ cover theo tỷ lệ hộp để giữ không khí liền mạch
      let bgW = boxW * 1.1;
      let bgH = (boxW / imgRatio) * 1.1;
      if (imgRatio > boxRatio) {
        bgH = boxH * 1.1;
        bgW = bgH * imgRatio;
      }
      const bgX = boxX + (boxW - bgW) / 2;
      const bgY = boxY + (boxH - bgH) / 2;

      // Ảnh chính contain để giữ 100% khung hình gốc, không cắt người hai bên
      const zoom = 1 + localProgress * 0.03;
      let drawW = boxW * zoom;
      let drawH = (boxW / imgRatio) * zoom;
      if (imgRatio < boxRatio) {
        drawH = boxH * zoom;
        drawW = drawH * imgRatio;
      }
      const dx = boxX + (boxW - drawW) / 2;
      const dy = boxY + (boxH - drawH) / 2;

      ctx.save();
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
      ctx.clip();
      ctx.fillStyle = "#0b0f17";
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.save();
      ctx.filter = "blur(22px)";
      ctx.globalAlpha = 0.35;
      ctx.drawImage(img, bgX, bgY, bgW, bgH);
      ctx.restore();
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
    }

    // Thanh tiến trình ở trên
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    drawRoundedRect(ctx, 28, 46, 664, 6, 3);
    ctx.fill();
    ctx.fillStyle = "#e8b04a";
    drawRoundedRect(ctx, 28, 46, 664 * ((frame + 1) / TOTAL_FRAMES), 6, 3);
    ctx.fill();

    // Tiêu đề & Tỉnh thành
    ctx.fillStyle = "#f6efe3";
    ctx.font = "700 28px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(tripTitle.slice(0, 34), 32, 102);

    // Phần chú thích phía dưới
    const provLabel = slide.provinceNew
      ? `${slide.provinceNew}${slide.provinceOld ? ` (${slide.provinceOld})` : ""}`
      : slide.dayKey;

    ctx.fillStyle = "#e8b04a";
    ctx.font = "600 22px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(provLabel.slice(0, 44), 32, 1120);

    ctx.fillStyle = "#f6efe3";
    ctx.font = "600 26px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    const captionText = (slide.caption?.trim() || slide.fileName).slice(0, 42);
    ctx.fillText(captionText, 32, 1164);

    ctx.fillStyle = "#a8a29e";
    ctx.font = "500 20px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.fillText(`${slide.capturedAtLabel} · Điểm ${slideIdx + 1}/${slides.length}`, 32, 1206);

    onProgress(Math.round(((frame + 1) / TOTAL_FRAMES) * 100));
    await new Promise((r) => setTimeout(r, 1000 / FPS));
  }

  recorder.stop();
  const blob = await stopped;
  if (audioTimer !== null) window.clearInterval(audioTimer);
  if (audioCtx && audioCtx.state !== "closed") {
    void audioCtx.close();
  }
  return { blob, extension };
}

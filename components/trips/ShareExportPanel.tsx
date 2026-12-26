"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Download,
  ExternalLink,
  Eye,
  Film,
  Image as ImageIcon,
  Share2,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import {
  exportTripBackupPayload,
  formatDateDDMMYY,
  getGroupKey,
  importTripBackupPayload,
  type BackupPayload,
  type MemoryPhoto,
  type TripSettings,
} from "@/lib/db";
import { TailwindDropdown } from "@/components/ui/TailwindDropdown";
import {
  computeSummaryStats,
  exportStoryVideo9x16,
  exportSummaryCardPng,
} from "@/lib/exportMedia";
import {
  prepareShareablePhotos,
  prepareShareablePhotosAsync,
  revokeShareLink,
  saveShareHistoryItem,
  supabaseShareProviderPlaceholder,
} from "@/lib/shareStorage";

interface ShareExportPanelProps {
  tripId: string;
  photos: MemoryPhoto[];
  settings: TripSettings;
  onTogglePrivacyBlur: (enabled: boolean) => void;
  onRestored: () => Promise<void>;
  onClose: () => void;
  variant?: "modal" | "page";
}

export function ShareExportPanel({
  tripId,
  photos,
  settings,
  onTogglePrivacyBlur,
  onRestored,
  onClose,
  variant = "modal",
}: ShareExportPanelProps) {
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [videoGroupKey, setVideoGroupKey] = useState<string>("all");
  const [videoSlideSec, setVideoSlideSec] = useState<number>(2.4);
  const [includeMusic, setIncludeMusic] = useState<boolean>(true);
  const [publishingShare, setPublishingShare] = useState(false);
  const [sharedUrl, setSharedUrl] = useState<string | null>(null);

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const stats = computeSummaryStats(photos);

  const groupOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of photos) {
      if (p.isDuplicate) continue;
      const key = getGroupKey(p);
      if (!map.has(key)) {
        const day = formatDateDDMMYY(p.capturedAtMs) || p.dayKey;
        const group = (p.groupName ?? "Chuyến đi chính").trim() || "Chuyến đi chính";
        map.set(key, `Ngày ${day} · ${group}`);
      }
    }
    return [
      { value: "all", label: "Toàn bộ hành trình" },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [photos]);

  const scopedVideoPhotos = useMemo(() => {
    if (videoGroupKey === "all") return photos;
    return photos.filter((p) => getGroupKey(p) === videoGroupKey);
  }, [photos, videoGroupKey]);

  async function handleDownloadPng() {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsExportingPng(true);
    try {
      await exportSummaryCardPng({
        tripTitle: settings.tripTitle,
        photos,
        homeLat: settings.homeLat,
        homeLng: settings.homeLng,
        privacyBlurEnabled: settings.privacyBlurEnabled,
        blurRadiusKm: settings.blurRadiusKm,
      });
      setStatusMessage("Đã tải ảnh tổng kết PNG về máy.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Không xuất được ảnh tổng kết.");
    } finally {
      setIsExportingPng(false);
    }
  }

  async function handleExportVideo() {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsExportingVideo(true);
    setVideoProgress(0);
    try {
      const scopeLabel =
        videoGroupKey === "all"
          ? settings.tripTitle
          : `${settings.tripTitle} · ${groupOptions.find((g) => g.value === videoGroupKey)?.label ?? ""}`;
      const { blob, extension } = await exportStoryVideo9x16({
        tripTitle: scopeLabel,
        photos: scopedVideoPhotos,
        slideDurationSec: videoSlideSec,
        includeAmbientAudio: includeMusic,
        onProgress: setVideoProgress,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hanh-trinh-9x16.${extension}`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(
        extension === "webm"
          ? "Đã xuất xong video dọc 9:16 (.webm). Lưu ý: trên iPhone/Safari, file .webm có thể cần trình phát hỗ trợ."
          : `Đã xuất xong video dọc 9:16 (.${extension}).`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Không xuất được video.");
    } finally {
      setIsExportingVideo(false);
    }
  }

  async function handlePublishShareLink() {
    if (publishingShare) return;
    setErrorMessage(null);
    setStatusMessage(null);
    if (typeof navigator !== "undefined" && !navigator.onLine && supabaseShareProviderPlaceholder.isConfigured()) {
      setErrorMessage("Bạn đang ngoại tuyến. Hãy kết nối mạng để tạo link chia sẻ công khai.");
      return;
    }
    setPublishingShare(true);
    try {
      const slug = `${tripId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const safePhotos = await prepareShareablePhotosAsync(photos, settings);
      const result = await supabaseShareProviderPlaceholder.publishTrip({
        slug,
        title: settings.tripTitle,
        createdAtMs: Date.now(),
        photos: safePhotos,
      });
      const fullUrl =
        typeof window !== "undefined"
          ? `${window.location.origin}${result.shareUrl}`
          : result.shareUrl;
      setSharedUrl(result.shareUrl);
      saveShareHistoryItem({
        slug: result.slug,
        tripId,
        tripTitle: settings.tripTitle,
        shareUrl: result.shareUrl,
        mode: result.mode,
        createdAtMs: Date.now(),
      });
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl).catch(() => {});
      }
      setStatusMessage(
        result.mode === "cloud"
          ? "Đã tạo & sao chép link chia sẻ công khai (Supabase)."
          : "Đã tạo link xem thử trên thiết bị này (cấu hình Supabase trong .env.local để chia sẻ qua mạng)."
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Không tạo được link chia sẻ.");
    } finally {
      setPublishingShare(false);
    }
  }

  async function handleBackupJson() {
    setErrorMessage(null);
    const payload = await exportTripBackupPayload(tripId);
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ban-do-ky-uc-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    try {
      window.localStorage.setItem("memory-map-last-backup-ms", String(Date.now()));
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage
    }
    setStatusMessage("Đã sao lưu toàn bộ hành trình ra file JSON.");
  }

  async function handleRestoreJson(file: File | null) {
    if (!file) return;
    setErrorMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      const count = await importTripBackupPayload(tripId, parsed);
      await onRestored();
      setStatusMessage(`Đã khôi phục ${count} ảnh từ file sao lưu.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Không đọc được file sao lưu.");
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = "";
    }
  }

  const isPage = variant === "page";

  return (
    <div
      className={
        isPage
          ? "mx-auto w-full max-w-2xl px-4 pb-10"
          : "fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs"
      }
    >
      <div
        className={
          isPage
            ? "flex w-full flex-col overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-sm"
            : "flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-2xl"
        }
      >
        <header className="flex items-center justify-between border-b border-[var(--line-soft)] px-5 py-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Logo Bản đồ Ký ức"
              className="h-10 w-10 shrink-0 rounded-xl border border-[var(--line-soft)] bg-white object-contain p-0.5 shadow-xs"
            />
            <div>
              <h2 className="text-lg font-bold">Tổng kết &amp; Chia sẻ hành trình</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Xuất ảnh tổng kết, video dọc 9:16 hoặc sao lưu dữ liệu
              </p>
            </div>
          </div>
          {!isPage && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </header>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
          {/* Thống kê tổng kết */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="min-w-0 rounded-xl bg-[var(--paper-muted)] p-3">
              <div className="truncate text-xs text-[var(--ink-muted)]">Tỉnh đã đi</div>
              <div className="mt-1 truncate text-xl font-bold tabular-nums text-[var(--accent-pine)] sm:text-2xl">
                {stats.provinceCount}
              </div>
            </div>
            <div className="min-w-0 rounded-xl bg-[var(--paper-muted)] p-3">
              <div className="truncate text-xs text-[var(--ink-muted)]">Quãng đường (ước tính)</div>
              <div
                className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl"
                title="Ước tính theo đường thẳng (chim bay) giữa các điểm"
              >
                {stats.totalDistanceKm} <span className="text-xs font-medium sm:text-sm">km</span>
              </div>
            </div>
            <div className="min-w-0 rounded-xl bg-[var(--paper-muted)] p-3">
              <div className="truncate text-xs text-[var(--ink-muted)]">Điểm dừng</div>
              <div className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">
                {stats.stopCount}
              </div>
            </div>
          </div>

          {/* Danh sách tỉnh mới + cũ 2025 */}
          {stats.provincesList.length > 0 && (
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-[var(--ink-secondary)]">
                Các tỉnh thành đã ghé qua (tên mới &amp; tên cũ)
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {stats.provincesList.map((p) => (
                  <div
                    key={p.provinceNew}
                    className="max-w-full rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-1.5 text-xs break-words"
                  >
                    <span className="font-semibold text-[var(--accent-pine)]">{p.provinceNew}</span>
                    {p.provinceOld && p.provinceOld !== p.provinceNew && (
                      <span className="ml-1.5 text-[var(--ink-muted)]">({p.provinceOld})</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bảo vệ vị trí nhà */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-3.5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
              <div>
                <div className="text-sm font-semibold">Làm mờ vùng quanh nhà ({settings.blurRadiusKm} km)</div>
                <div className="text-xs text-[var(--ink-muted)]">
                  {settings.homeLat !== null
                    ? "Đã nhận diện vị trí nhà; ẩn các điểm gần nhà khi xuất ảnh tổng kết."
                    : "Chưa phát hiện cụm nhà cố định (tự động nhận diện khi bạn nhập ảnh)."}
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.privacyBlurEnabled}
              onChange={(e) => onTogglePrivacyBlur(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-pine)]"
            />
          </label>

          {/* Tùy chọn xuất video 9:16 */}
          <div className="space-y-2.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--ink-primary)]">
                Tùy chọn xuất video 9:16
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                <input
                  type="checkbox"
                  checked={includeMusic}
                  onChange={(e) => setIncludeMusic(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--accent-pine)]"
                />
                Kèm nhạc nền nhẹ
              </label>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <TailwindDropdown
                compact
                ariaLabel="Phạm vi xuất video"
                value={videoGroupKey}
                options={groupOptions}
                onChange={setVideoGroupKey}
              />
              <TailwindDropdown
                compact
                ariaLabel="Thời lượng mỗi ảnh"
                value={String(videoSlideSec)}
                options={[
                  { value: "1.8", label: "Nhanh · 1.8 giây / ảnh" },
                  { value: "2.4", label: "Vừa · 2.4 giây / ảnh" },
                  { value: "3.5", label: "Chậm · 3.5 giây / ảnh" },
                ]}
                onChange={(v) => setVideoSlideSec(Number(v))}
              />
            </div>
          </div>

          {/* Nút xuất PNG & Video 9:16 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={isExportingPng || photos.length === 0}
              onClick={handleDownloadPng}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-3 text-base font-semibold transition hover:bg-[var(--paper-muted)] disabled:opacity-50 sm:text-sm"
            >
              <ImageIcon className="h-4 w-4 text-[var(--accent-amber)]" />
              {isExportingPng ? "Đang tạo ảnh..." : "Tải ảnh tổng kết (PNG)"}
            </button>

            <button
              type="button"
              disabled={isExportingVideo || scopedVideoPhotos.length === 0}
              onClick={handleExportVideo}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 py-3 text-base font-semibold text-white transition hover:opacity-95 disabled:opacity-50 sm:text-sm"
            >
              <Film className="h-4 w-4" />
              {isExportingVideo ? `Đang xuất ${videoProgress}%...` : "Xuất video dọc 9:16"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={photos.length === 0}
              onClick={() => setPreviewOpen(true)}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-3 text-sm font-semibold text-[var(--ink-primary)] transition hover:bg-[var(--paper-muted)] disabled:opacity-50 sm:py-2.5 sm:text-xs"
            >
              <Eye className="h-4 w-4 text-[var(--accent-pine)]" />
              Xem trước bản chia sẻ
            </button>

            <button
              type="button"
              disabled={photos.length === 0 || publishingShare}
              onClick={() => void handlePublishShareLink()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-3 text-sm font-semibold text-[var(--ink-primary)] transition hover:bg-[var(--paper-muted)] disabled:opacity-50 sm:py-2.5 sm:text-xs"
            >
              <Share2 className="h-4 w-4 text-[var(--accent-amber)]" />
              {publishingShare ? "Đang tạo link…" : "Tạo link chia sẻ"}
            </button>
          </div>

          <Link
            href={`/trips/${tripId}/book`}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-3 text-sm font-semibold text-[var(--ink-primary)] transition hover:bg-[var(--paper-muted)] sm:py-2.5 sm:text-xs"
          >
            <BookOpen className="h-4 w-4 text-[var(--accent-pine)]" />
            Xem &amp; Xuất Sách ký ức (PDF A4/A3)
          </Link>

          {!supabaseShareProviderPlaceholder.isConfigured() && (
            <div className="rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--accent-amber-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--accent-amber)]">
              <strong>Lưu ý chia sẻ:</strong> Chưa cấu hình Supabase trên máy chủ, nên link chia sẻ
              tạo ra <strong>chỉ mở được trên máy này</strong> (lưu cục bộ).
            </div>
          )}

          {sharedUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-pine)]/35 bg-[var(--accent-pine-bg)] px-3 py-2 text-xs">
              <span className="min-w-0 flex-1 truncate font-medium text-[var(--accent-pine)]">
                {supabaseShareProviderPlaceholder.isConfigured()
                  ? sharedUrl
                  : `${sharedUrl} (chỉ mở trên máy này)`}
              </span>
              <div className="flex shrink-0 items-center gap-2.5">
                <Link
                  href={sharedUrl}
                  className="inline-flex items-center gap-1 font-bold text-[var(--accent-pine)] underline underline-offset-2"
                >
                  Mở xem
                  <ExternalLink className="h-3 w-3" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    const slug = sharedUrl.replace(/^\/share\//, "");
                    void revokeShareLink(slug).then(() => {
                      setSharedUrl(null);
                      setStatusMessage("Đã thu hồi link chia sẻ.");
                    });
                  }}
                  className="cursor-pointer font-semibold text-[var(--danger)] underline underline-offset-2"
                >
                  Thu hồi
                </button>
              </div>
            </div>
          )}

          {isExportingVideo && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
              <div
                className="h-full bg-[var(--accent-amber)]"
                style={{ width: `${videoProgress}%` }}
              />
            </div>
          )}

          {/* Sao lưu & Khôi phục */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-soft)] pt-4">
            <span className="text-xs text-[var(--ink-muted)]">
              Sao lưu dữ liệu phòng khi trình duyệt dọn bộ nhớ
            </span>
            <div className="flex items-center gap-2">
              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => void handleRestoreJson(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={handleBackupJson}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line-soft)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--paper-muted)] sm:px-3 sm:py-1.5 sm:text-xs"
              >
                <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                Sao lưu JSON
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line-soft)] px-3.5 py-2 text-sm font-medium hover:bg-[var(--paper-muted)] sm:px-3 sm:py-1.5 sm:text-xs"
              >
                <Upload className="h-3.5 w-3.5" />
                Khôi phục
              </button>
            </div>
          </div>

          {statusMessage && (
            <p className="rounded-lg bg-[var(--accent-pine-bg)] px-3 py-2 text-xs font-medium text-[var(--accent-pine)]">
              {statusMessage}
            </p>
          )}
          {errorMessage && (
            <p className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
              {errorMessage}
            </p>
          )}
        </div>
      </div>

      {previewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-4 py-3">
              <div>
                <h3 id="share-preview-title" className="text-sm font-bold">
                  Xem trước như người nhận sẽ thấy
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Đã xóa sạch EXIF •{" "}
                  {settings.privacyBlurEnabled
                    ? `Đang ẩn tọa độ trong bán kính ${settings.blurRadiusKm} km quanh nhà`
                    : "Đang hiển thị toàn bộ tọa độ"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
                aria-label="Đóng xem trước"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {prepareShareablePhotos(photos, settings).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-2.5"
                >
                  {item.imageDataUrl && (
                    <img
                      src={item.imageDataUrl}
                      alt={item.placeName || item.dayKey}
                      className="h-12 w-12 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold">
                      {item.placeName || item.caption || "Điểm dừng"}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {item.dayKey} •{" "}
                      {item.latitude !== null && item.longitude !== null
                        ? `${item.latitude.toFixed(3)}, ${item.longitude.toFixed(3)}`
                        : "Đã ẩn tọa độ chính xác"}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-[var(--line-soft)] bg-[var(--paper-muted)] px-4 py-3 text-[11px] text-[var(--ink-secondary)]">
              {supabaseShareProviderPlaceholder.isConfigured()
                ? "Sẵn sàng xuất bản lên Supabase Storage."
                : "Lưu ý: Tính năng tạo link công khai trực tuyến cần cấu hình Supabase (xem BACKLOG.md)."}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import {
  Download,
  Film,
  Image as ImageIcon,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import {
  exportTripBackupPayload,
  importTripBackupPayload,
  type BackupPayload,
  type MemoryPhoto,
  type TripSettings,
} from "@/lib/db";
import {
  computeSummaryStats,
  exportStoryVideo9x16,
  exportSummaryCardPng,
} from "@/lib/exportMedia";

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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const stats = computeSummaryStats(photos);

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
      const { blob, extension } = await exportStoryVideo9x16({
        tripTitle: settings.tripTitle,
        photos,
        onProgress: setVideoProgress,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hanh-trinh-9x16.${extension}`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(`Đã xuất xong video dọc 9:16 (.${extension}).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Không xuất được video.");
    } finally {
      setIsExportingVideo(false);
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
          <div>
            <h2 className="text-lg font-bold">Tổng kết &amp; Chia sẻ hành trình</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Xuất ảnh tổng kết, video dọc 9:16 hoặc sao lưu dữ liệu
            </p>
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
              <div className="truncate text-xs text-[var(--ink-muted)]">Quãng đường</div>
              <div className="mt-1 truncate text-xl font-bold tabular-nums sm:text-2xl">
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

          {/* Nút xuất PNG & Video 9:16 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={isExportingPng || photos.length === 0}
              onClick={handleDownloadPng}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-3 text-sm font-semibold transition hover:bg-[var(--paper-muted)] disabled:opacity-50"
            >
              <ImageIcon className="h-4 w-4 text-[var(--accent-amber)]" />
              {isExportingPng ? "Đang tạo ảnh..." : "Tải ảnh tổng kết (PNG)"}
            </button>

            <button
              type="button"
              disabled={isExportingVideo || photos.length === 0}
              onClick={handleExportVideo}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
            >
              <Film className="h-4 w-4" />
              {isExportingVideo ? `Đang xuất ${videoProgress}%...` : "Xuất video dọc 9:16"}
            </button>
          </div>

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
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line-soft)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--paper-muted)]"
              >
                <Download className="h-3.5 w-3.5" />
                Sao lưu JSON
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line-soft)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--paper-muted)]"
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
    </div>
  );
}

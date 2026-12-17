"use client";

import { useId, useState } from "react";
import { ArrowRight, CheckCircle2, ImagePlus, MapPin, X } from "lucide-react";
import { createTrip, formatDateDDMMYY, savePhotosBatch, type MemoryPhoto } from "@/lib/db";
import { parsePhotoForMemoryMap } from "@/lib/exifReader";
import { runJourneyAutomation } from "@/lib/tripAutomation";

interface TripWizardModalProps {
  onClose: () => void;
  onCreated: (tripId: string) => void;
}

export function TripWizardModal({ onClose, onCreated }: TripWizardModalProps) {
  const fileInputId = useId();
  const titleInputId = useId();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [photos, setPhotos] = useState<MemoryPhoto[]>([]);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [tripTitle, setTripTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [tempTripId] = useState(() => `wizard-${Date.now()}`);

  async function handleSelectFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name)
    );
    if (files.length === 0) return;

    setParsing(true);
    setProgress({ done: 0, total: files.length });

    const parsed: MemoryPhoto[] = [];
    const BATCH_SIZE = 4;
    for (let i = 0; i < files.length; i += BATCH_SIZE) {
      const chunk = files.slice(i, i + BATCH_SIZE);
      const res = await Promise.all(chunk.map((f) => parsePhotoForMemoryMap(f, tempTripId)));
      parsed.push(...res);
      setProgress({ done: Math.min(i + chunk.length, files.length), total: files.length });
    }

    const organized = runJourneyAutomation(parsed);
    const active = organized.updatedPhotos.filter((p) => !p.isDuplicate);
    setPhotos(organized.updatedPhotos);
    setDuplicateCount(organized.duplicateCount);

    const firstDate = active[0]?.capturedAtMs ?? Date.now();
    const firstProv = active.find((p) => p.provinceNew && p.provinceNew !== "Ngoài Việt Nam")?.provinceNew;
    setTripTitle(
      firstProv
        ? `${firstProv} · ${formatDateDDMMYY(firstDate)}`
        : `Hành trình ${formatDateDDMMYY(firstDate)}`
    );

    setParsing(false);
    setStep(2);
  }

  const activePhotos = photos.filter((p) => !p.isDuplicate);
  const locatedCount = activePhotos.filter(
    (p) => p.latitude !== null && p.longitude !== null
  ).length;
  const missingCount = activePhotos.length - locatedCount;

  async function handleFinish() {
    if (saving) return;
    setSaving(true);
    try {
      const finalTitle = tripTitle.trim() || `Hành trình ${formatDateDDMMYY(Date.now())}`;
      const trip = await createTrip(finalTitle);
      if (photos.length > 0) {
        const rebound = photos.map((p) => ({ ...p, tripId: trip.id }));
        await savePhotosBatch(rebound);
      }
      onCreated(trip.id);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="wizard-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs"
      onClick={() => !parsing && !saving && onClose()}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 text-[var(--ink-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-pine)] tabular-nums">
              Bước {step} / 3
            </p>
            <h2 id="wizard-title" className="text-base font-bold">
              {step === 1
                ? "Chọn ảnh cho hành trình"
                : step === 2
                  ? "Kiểm tra vị trí ảnh"
                  : "Đặt tên & mở bản đồ"}
            </h2>
          </div>
          <button
            type="button"
            disabled={parsing || saving}
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--paper-muted)] disabled:opacity-40"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {step === 1 && (
          <div className="mt-4 space-y-4">
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Ảnh gốc được đọc EXIF GPS và thu nhỏ ngay trên trình duyệt của bạn, không tải lên máy
              chủ.
            </p>

            <label
              htmlFor={fileInputId}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-8 text-center transition-colors hover:border-[var(--accent-pine)]"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-pine-bg)] text-[var(--accent-pine)]">
                <ImagePlus className="h-5 w-5" />
              </div>
              <span className="text-xs font-semibold">
                {parsing
                  ? `Đang xử lý ${progress.done}/${progress.total} ảnh…`
                  : "Chạm để chọn nhiều ảnh từ máy"}
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">Hỗ trợ JPG, PNG, WebP, HEIC</span>
            </label>
            <input
              id={fileInputId}
              name="wizardPhotos"
              type="file"
              accept="image/*,.heic,.heif"
              multiple
              disabled={parsing}
              onChange={(e) => void handleSelectFiles(e.target.files)}
              className="sr-only"
            />

            <div className="flex justify-end">
              <button
                type="button"
                disabled={parsing}
                onClick={() => {
                  setTripTitle(`Hành trình ${formatDateDDMMYY(Date.now())}`);
                  setStep(3);
                }}
                className="cursor-pointer py-1 text-sm font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] sm:py-0 sm:text-xs"
              >
                Bỏ qua, tự ghim điểm sau →
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[var(--paper-muted)] p-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Có vị trí GPS</div>
                <div className="mt-1 flex items-center gap-1.5 text-lg font-bold text-[var(--accent-pine)] tabular-nums">
                  <MapPin className="h-4 w-4" />
                  {locatedCount}/{activePhotos.length}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--paper-muted)] p-3">
                <div className="text-[11px] text-[var(--ink-muted)]">Chưa có GPS</div>
                <div className="mt-1 text-lg font-bold text-[var(--accent-amber)] tabular-nums">
                  {missingCount} ảnh
                </div>
              </div>
            </div>

            {duplicateCount > 0 && (
              <p className="rounded-xl bg-[var(--accent-pine-bg)] px-3 py-2 text-xs text-[var(--accent-pine)]">
                Đã tự động gom và ẩn {duplicateCount} ảnh chụp trùng/liên tiếp.
              </p>
            )}

            {missingCount > 0 && (
              <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                Sau khi mở bản đồ, bạn có thể bấm nút <strong>Gắn nhanh</strong> để chạm lên bản đồ
                hoặc áp dụng tọa độ cho cả ngày chỉ với một chạm.
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="cursor-pointer rounded-xl border border-[var(--line-soft)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--paper-muted)] sm:px-3.5 sm:py-2 sm:text-xs"
              >
                Chọn lại ảnh
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] sm:py-2 sm:text-xs"
              >
                Tiếp tục
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-4 space-y-4">
            <div>
              <label
                htmlFor={titleInputId}
                className="block text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Tên hành trình
              </label>
              <input
                id={titleInputId}
                name="tripTitle"
                type="text"
                value={tripTitle}
                onChange={(e) => setTripTitle(e.target.value)}
                placeholder="Ví dụ: Đà Lạt 3 ngày tháng 4"
                className="mt-1.5 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[var(--accent-pine)]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setStep(photos.length > 0 ? 2 : 1)}
                className="cursor-pointer rounded-xl border border-[var(--line-soft)] px-4 py-2.5 text-sm font-semibold hover:bg-[var(--paper-muted)] sm:px-3.5 sm:py-2 sm:text-xs"
              >
                Quay lại
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinish()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-60 sm:py-2 sm:text-xs"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {saving ? "Đang tạo…" : "Mở bản đồ hành trình"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

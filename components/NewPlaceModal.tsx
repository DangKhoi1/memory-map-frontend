"use client";

import { useRef, useState } from "react";
import { ImagePlus, MapPin, X } from "lucide-react";
import { formatDateDDMMYY, PLACE_CATEGORIES, type PlaceCategory } from "@/lib/db";
import { parsePhotoForMemoryMap } from "@/lib/exifReader";
import { lookupVietnamProvince } from "@/lib/provinces";

interface NewPlaceModalProps {
  latitude: number;
  longitude: number;
  defaultDateIso?: string;
  defaultGroupName?: string;
  existingGroupsInDay?: string[];
  onSave: (data: {
    placeName: string;
    groupName: string;
    dateMs: number;
    category: PlaceCategory;
    caption: string;
    thumbnailUrl: string | null;
    storyUrl: string | null;
  }) => Promise<void>;
  onCancel: () => void;
}

function toIsoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function NewPlaceModal({
  latitude,
  longitude,
  defaultDateIso,
  defaultGroupName,
  existingGroupsInDay = [],
  onSave,
  onCancel,
}: NewPlaceModalProps) {
  const [placeName, setPlaceName] = useState("");
  const [dateIso, setDateIso] = useState(defaultDateIso ?? toIsoDate(Date.now()));
  const [groupName, setGroupName] = useState(defaultGroupName ?? "Mục mới");
  const [category, setCategory] = useState<PlaceCategory>("travel");
  const [caption, setCaption] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const province = lookupVietnamProvince(latitude, longitude);
  const parsedDateMs = new Date(`${dateIso}T12:00:00`).getTime() || Date.now();

  async function handleAttachPhoto(file: File | null) {
    if (!file) return;
    const parsed = await parsePhotoForMemoryMap(file);
    setThumbUrl(parsed.thumbnailUrl);
    setPreviewUrl(parsed.storyUrl ?? parsed.thumbnailUrl);
    if (!placeName.trim()) {
      setPlaceName(file.name.replace(/\.[^.]+$/, ""));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!placeName.trim() || !groupName.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        placeName: placeName.trim(),
        groupName: groupName.trim(),
        dateMs: parsedDateMs,
        category,
        caption: caption.trim(),
        thumbnailUrl: thumbUrl,
        storyUrl: previewUrl,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-[var(--line-soft)] px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold">Thêm địa điểm vào mục</h2>
            <p className="truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
              {province ? `${province.provinceNew} · ` : ""}
              {latitude.toFixed(4)}, {longitude.toFixed(4)}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Ngày ({formatDateDDMMYY(parsedDateMs)})
              </label>
              <input
                type="date"
                required
                value={dateIso}
                onChange={(e) => setDateIso(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] tabular-nums focus:border-[var(--accent-pine)] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Loại thẻ
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PlaceCategory)}
                className="mt-1 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-pine)] focus:outline-none"
              >
                {PLACE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Tên mục (chỉ các điểm cùng ngày &amp; cùng mục mới nối nhau)
            </label>
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Ví dụ: Chuyến đi buổi sáng"
              className="mt-1 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-pine)] focus:outline-none"
            />
            {existingGroupsInDay.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {existingGroupsInDay.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroupName(g)}
                    className={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      groupName === g
                        ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                        : "bg-[var(--paper-muted)] text-[var(--ink-secondary)] hover:bg-[var(--line-soft)]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Tên địa điểm
            </label>
            <input
              type="text"
              required
              autoFocus
              value={placeName}
              onChange={(e) => setPlaceName(e.target.value)}
              placeholder="Ví dụ: Quán cà phê, Công viên, Nhà sách…"
              className="mt-1 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-pine)] focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Ghi chú (tùy chọn)
            </label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Ghi vài dòng nhớ về nơi này…"
              className="mt-1 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-pine)] focus:outline-none"
            />
          </div>

          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleAttachPhoto(e.target.files?.[0] ?? null)}
            />
            {previewUrl ? (
              <div className="relative overflow-hidden rounded-xl">
                <img src={previewUrl} alt="Xem trước" className="h-28 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setPreviewUrl(null);
                    setThumbUrl(null);
                  }}
                  className="absolute top-2 right-2 cursor-pointer rounded-full bg-[var(--cinema-toast)] p-1 text-[var(--on-accent)]"
                  aria-label="Gỡ ảnh"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-dashed border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
              >
                <ImagePlus className="h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
                Đính kèm ảnh
              </button>
            )}
          </div>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-[var(--line-soft)] px-4 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!placeName.trim() || !groupName.trim() || saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent-pine)] px-4 py-1.5 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            <MapPin className="h-3.5 w-3.5" />
            {saving ? "Đang lưu…" : "Lưu địa điểm"}
          </button>
        </footer>
      </form>
    </div>
  );
}

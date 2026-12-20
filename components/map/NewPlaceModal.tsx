"use client";

import { useRef, useState } from "react";
import { ImagePlus, MapPin, X } from "lucide-react";
import { formatDateDDMMYY, PLACE_CATEGORIES, toIsoDate, type PlaceCategory } from "@/lib/db";
import { parsePhotoForMemoryMap } from "@/lib/exifReader";
import { lookupVietnamProvince } from "@/lib/provinces";
import { TailwindDatePicker } from "@/components/ui/TailwindDatePicker";
import { TailwindDropdown } from "@/components/ui/TailwindDropdown";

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
    galleryUrls: string[];
  }) => Promise<void>;
  onCancel: () => void;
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
  const [dateIso, setDateIso] = useState(() => defaultDateIso ?? toIsoDate(Date.now()));
  const [groupName, setGroupName] = useState(defaultGroupName ?? "Mục mới");
  const [category, setCategory] = useState<PlaceCategory>("travel");
  const [caption, setCaption] = useState("");
  const [attachedPhotos, setAttachedPhotos] = useState<
    Array<{ thumbnailUrl: string | null; storyUrl: string | null }>
  >([]);
  const [saving, setSaving] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const province = lookupVietnamProvince(latitude, longitude);
  const parsedDateMs = new Date(`${dateIso}T12:00:00`).getTime();

  async function handleAttachPhotos(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const parsedList = await Promise.all(files.map((file) => parsePhotoForMemoryMap(file)));
    const valid = parsedList
      .filter((p) => p.storyUrl || p.thumbnailUrl)
      .map((p) => ({ thumbnailUrl: p.thumbnailUrl, storyUrl: p.storyUrl }));
    if (valid.length === 0) return;
    setAttachedPhotos((prev) => [...prev, ...valid]);
    if (!placeName.trim() && files[0]) {
      setPlaceName(files[0].name.replace(/\.[^.]+$/, ""));
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!placeName.trim() || !groupName.trim() || saving) return;
    setSaving(true);
    try {
      const galleryUrls = attachedPhotos
        .map((p) => p.storyUrl ?? p.thumbnailUrl)
        .filter((u): u is string => Boolean(u));
      await onSave({
        placeName: placeName.trim(),
        groupName: groupName.trim(),
        dateMs: Number.isNaN(parsedDateMs) ? Date.now() : parsedDateMs,
        category,
        caption: caption.trim(),
        thumbnailUrl: attachedPhotos[0]?.thumbnailUrl ?? galleryUrls[0] ?? null,
        storyUrl: attachedPhotos[0]?.storyUrl ?? galleryUrls[0] ?? null,
        galleryUrls,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-4 backdrop-blur-xs">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-2xl"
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
              <label
                htmlFor="new-place-date"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Ngày ({formatDateDDMMYY(parsedDateMs)})
              </label>
              <TailwindDatePicker
                id="new-place-date"
                ariaLabel="Chọn ngày"
                value={dateIso}
                onChange={setDateIso}
                className="mt-1 w-full"
              />
            </div>

            <div>
              <label
                htmlFor="new-place-category"
                className="text-xs font-semibold text-[var(--ink-secondary)]"
              >
                Loại thẻ
              </label>
              <TailwindDropdown
                id="new-place-category"
                ariaLabel="Loại thẻ"
                align="right"
                value={category}
                options={PLACE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
                onChange={(val) => setCategory(val as PlaceCategory)}
                className="mt-1 w-full"
              />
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
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors sm:px-2 sm:py-0.5 sm:text-[11px] ${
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
              multiple
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleAttachPhotos(e.target.files)}
            />
            {attachedPhotos.length > 0 ? (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {attachedPhotos.map((item, idx) => {
                    const src = item.storyUrl ?? item.thumbnailUrl;
                    if (!src) return null;
                    return (
                      <div key={`${src.slice(0, 24)}-${idx}`} className="relative overflow-hidden rounded-xl">
                        <img src={src} alt={`Ảnh ${idx + 1}`} className="h-20 w-full object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setAttachedPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 cursor-pointer rounded-full bg-[var(--cinema-toast)] p-1 text-[var(--on-accent)]"
                          aria-label={`Gỡ ảnh ${idx + 1}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-dashed border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2.5 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] sm:py-2 sm:text-xs"
                >
                  <ImagePlus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                  Thêm ảnh ({attachedPhotos.length})
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-dashed border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-3 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] sm:py-2.5 sm:text-xs"
              >
                <ImagePlus className="h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
                Đính kèm nhiều ảnh
              </button>
            )}
          </div>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-[var(--line-soft)] px-4 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="cursor-pointer rounded-lg px-4 py-2 text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] sm:px-3 sm:py-1.5 sm:text-xs"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!placeName.trim() || !groupName.trim() || saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--accent-pine)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50 sm:py-1.5 sm:text-xs"
          >
            <MapPin className="h-3.5 w-3.5" />
            {saving ? "Đang lưu…" : "Lưu địa điểm"}
          </button>
        </footer>
      </form>
    </div>
  );
}

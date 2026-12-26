"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, LocateFixed, MapPin, Mic, Sparkles, Square, X } from "lucide-react";
import {
  createManualPlace,
  createTrip,
  formatDateDDMMYY,
  PLACE_CATEGORIES,
  toIsoDate,
  type PlaceCategory,
  type TripRecord,
} from "@/lib/db";
import { parsePhotoForMemoryMap } from "@/lib/exifReader";
import { lookupVietnamProvince } from "@/lib/provinces";
import {
  inferCategoryFromTranscript,
  isVoiceDictationSupported,
  startVoiceDictation,
  type VoiceDictationSession,
} from "@/lib/voiceJournal";
import { TailwindDatePicker } from "@/components/ui/TailwindDatePicker";
import { TailwindDropdown } from "@/components/ui/TailwindDropdown";

interface QuickMemoryModalProps {
  trips: TripRecord[];
  onClose: () => void;
  onSaved: (tripId: string, photoId: string) => void;
}

export function QuickMemoryModal({ trips, onClose, onSaved }: QuickMemoryModalProps) {
  const fileInputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedTripId, setSelectedTripId] = useState<string>(trips[0]?.id ?? "__new__");
  const [placeName, setPlaceName] = useState("");
  const [caption, setCaption] = useState("");
  const [groupName, setGroupName] = useState("Chuyến đi chính");
  const [category, setCategory] = useState<PlaceCategory>("memory");
  const [dateIso, setDateIso] = useState(() => toIsoDate(Date.now()));
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<{
    thumbnailUrl: string | null;
    storyUrl: string | null;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const dictationRef = useRef<VoiceDictationSession | null>(null);
  const captionBaseRef = useRef("");

  useEffect(() => {
    return () => {
      dictationRef.current?.abort();
      dictationRef.current = null;
    };
  }, []);

  function toggleVoiceDictation() {
    setVoiceError(null);
    if (dictating && dictationRef.current) {
      dictationRef.current.stop();
      dictationRef.current = null;
      setDictating(false);
      return;
    }
    if (!isVoiceDictationSupported()) {
      setVoiceError("Trình duyệt chưa hỗ trợ chuyển giọng nói thành chữ (thử Chrome hoặc Safari mới).");
      return;
    }
    captionBaseRef.current = caption.trim();
    try {
      const session = startVoiceDictation({
        onTranscript: (text, isFinal) => {
          const next = captionBaseRef.current ? `${captionBaseRef.current} ${text}` : text;
          setCaption(next);
          if (isFinal) {
            const guessed = inferCategoryFromTranscript(text);
            if (guessed) setCategory(guessed);
          }
        },
        onError: (msg) => setVoiceError(msg),
        onEnd: () => {
          dictationRef.current = null;
          setDictating(false);
        },
      });
      dictationRef.current = session;
      setDictating(true);
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : "Không mở được micro.");
    }
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, saving]);

  function handleLocateNow() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("Trình duyệt chưa hỗ trợ định vị GPS.");
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setGeoError("Không lấy được GPS hiện tại; bạn vẫn có thể lưu và gắn vị trí sau.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  }

  async function handleFileChange(file: File | null) {
    if (!file) return;
    const parsed = await parsePhotoForMemoryMap(file, "quick-preview");
    setPhotoPreview({
      thumbnailUrl: parsed.thumbnailUrl,
      storyUrl: parsed.storyUrl,
    });
    if (!coords && parsed.latitude !== null && parsed.longitude !== null) {
      setCoords({ lat: parsed.latitude, lng: parsed.longitude });
    }
    if (parsed.capturedAtMs) {
      setDateIso(toIsoDate(parsed.capturedAtMs));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const cleanName = placeName.trim() || caption.trim() || "Ký ức nhanh";
    setSaving(true);
    try {
      let targetTripId = selectedTripId;
      if (targetTripId === "__new__" || trips.length === 0) {
        const createdTrip = await createTrip(`Hành trình ${formatDateDDMMYY(Date.now())}`);
        targetTripId = createdTrip.id;
      }

      const [y, m, d] = dateIso.split("-").map(Number);
      const capturedAtMs =
        y && m && d ? new Date(y, m - 1, d, 12, 0, 0).getTime() : Date.now();
      const prov = coords ? lookupVietnamProvince(coords.lat, coords.lng) : null;
      const imageUrl = photoPreview?.storyUrl ?? photoPreview?.thumbnailUrl ?? null;

      const created = await createManualPlace({
        tripId: targetTripId,
        placeName: cleanName,
        groupName: groupName.trim() || "Chuyến đi chính",
        category,
        dateMs: capturedAtMs,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        provinceNew: prov?.provinceNew ?? null,
        provinceOld: prov?.provinceOld ?? null,
        caption: caption.trim() || undefined,
        thumbnailUrl: photoPreview?.thumbnailUrl ?? imageUrl,
        storyUrl: imageUrl,
        galleryUrls: imageUrl ? [imageUrl] : undefined,
      });

      onSaved(targetTripId, created.id);
    } finally {
      setSaving(false);
    }
  }

  const matchedProvince = coords ? lookupVietnamProvince(coords.lat, coords.lng) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-memory-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-3 sm:p-4"
      onClick={() => !saving && onClose()}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="ui-pop-in flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] text-[var(--ink-primary)] shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-[var(--line-soft)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-amber)]" />
            <h2 id="quick-memory-title" className="text-base font-bold">
              Lưu ký ức nhanh
            </h2>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--paper-muted)]"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-3.5 overflow-y-auto p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={locating}
              onClick={handleLocateNow}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:py-2 sm:text-xs"
            >
              <LocateFixed
                className={`h-4 w-4 ${
                  locating ? "animate-pulse text-[var(--accent-amber)]" : "text-[var(--accent-pine)]"
                }`}
              />
              {locating ? "Đang lấy GPS…" : coords ? "Cập nhật GPS" : "Lấy GPS hiện tại"}
            </button>

            <input
              ref={fileRef}
              id={fileInputId}
              type="file"
              accept="image/*,.heic,.heif"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:py-2 sm:text-xs"
            >
              <ImagePlus className="h-4 w-4 text-[var(--accent-pine)]" />
              {photoPreview ? "Đổi ảnh" : "Chọn / Chụp ảnh"}
            </button>
          </div>

          {coords && (
            <p className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-pine-bg)] px-3 py-1.5 text-xs font-medium text-[var(--accent-pine)] tabular-nums">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {matchedProvince?.provinceNew ?? "Đã có GPS"} ({coords.lat.toFixed(4)},{" "}
              {coords.lng.toFixed(4)})
            </p>
          )}
          {geoError && <p className="text-xs text-[var(--danger)]">{geoError}</p>}

          {photoPreview?.thumbnailUrl && (
            <div className="overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[var(--paper-muted)]">
              <img
                src={photoPreview.thumbnailUrl}
                alt="Xem trước ảnh"
                className="max-h-40 w-full object-cover"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Tên địa điểm / Khoảnh khắc
            </label>
            <input
              type="text"
              value={placeName}
              onChange={(e) => setPlaceName(e.target.value)}
              placeholder="Ví dụ: Quán cà phê sáng, Hồ Xuân Hương…"
              className="mt-1 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2 text-sm focus:border-[var(--accent-pine)] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Ghi chú ngắn
              </label>
              <button
                type="button"
                onClick={toggleVoiceDictation}
                aria-label={dictating ? "Dừng đọc ghi chú" : "Đọc ghi chú bằng giọng nói"}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  dictating
                    ? "bg-[var(--danger)] text-[var(--on-accent)]"
                    : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--accent-pine)] hover:bg-[var(--paper-muted)]"
                }`}
              >
                {dictating ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    Đang nghe…
                  </>
                ) : (
                  <>
                    <Mic className="h-3 w-3" />
                    Nói thành chữ
                  </>
                )}
              </button>
            </div>
            <textarea
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Chuyện gì vừa diễn ra ở đây… (hoặc bấm Nói thành chữ)"
              className="mt-1 w-full resize-none rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2 text-sm focus:border-[var(--accent-pine)] focus:outline-none"
            />
            {voiceError && <p className="mt-1 text-xs text-[var(--danger)]">{voiceError}</p>}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">Ngày</label>
              <TailwindDatePicker
                value={dateIso}
                onChange={setDateIso}
                ariaLabel="Chọn ngày"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Phân loại
              </label>
              <TailwindDropdown
                value={category}
                options={PLACE_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
                onChange={(v) => setCategory(v as PlaceCategory)}
                ariaLabel="Chọn phân loại"
                className="mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                Thuộc hành trình
              </label>
              <TailwindDropdown
                value={selectedTripId}
                options={[
                  ...trips.map((t) => ({ value: t.id, label: t.title })),
                  { value: "__new__", label: "+ Tạo hành trình mới" },
                ]}
                onChange={setSelectedTripId}
                ariaLabel="Chọn hành trình"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">Mục</label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Chuyến đi chính"
                className="mt-1 h-9 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 text-sm focus:border-[var(--accent-pine)] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-[var(--line-soft)] px-4 py-3">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:py-1.5 sm:text-xs"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-60 sm:py-1.5 sm:text-xs"
          >
            <MapPin className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            {saving ? "Đang lưu…" : "Lưu ký ức"}
          </button>
        </footer>
      </form>
    </div>
  );
}

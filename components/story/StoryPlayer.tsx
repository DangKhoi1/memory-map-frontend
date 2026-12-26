"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Headphones,
  MapPin,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { formatDateDDMMYY, type MemoryPhoto } from "@/lib/db";
import { ambientPlayer } from "@/lib/ambientAudio";
import {
  buildSlideNarrationText,
  isSpeechSynthesisSupported,
  speakVietnamese,
  stopSpeaking,
} from "@/lib/speechReader";

interface StoryPlayerProps {
  tripTitle: string;
  slides: MemoryPhoto[];
  currentIndex: number;
  onChangeIndex: (idx: number) => void;
  onClose: () => void;
  variant?: "modal" | "page";
}

export function StoryPlayer({
  tripTitle,
  slides,
  currentIndex,
  onChangeIndex,
  onClose,
  variant = "modal",
}: StoryPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [musicOn, setMusicOn] = useState(true);
  const [narrationOn, setNarrationOn] = useState(false);

  const current = slides[currentIndex];

  useEffect(() => {
    if (!narrationOn || !current) {
      stopSpeaking();
      return;
    }
    const text = buildSlideNarrationText(current);
    speakVietnamese(text);
    return () => {
      stopSpeaking();
    };
  }, [narrationOn, current]);

  useEffect(() => {
    if (musicOn) {
      ambientPlayer.start();
    } else {
      ambientPlayer.stop();
    }
    return () => {
      ambientPlayer.stop();
    };
  }, [musicOn]);

  useEffect(() => {
    if (!isPlaying || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      onChangeIndex(currentIndex >= slides.length - 1 ? 0 : currentIndex + 1);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentIndex, slides.length, onChangeIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onChangeIndex(Math.min(slides.length - 1, currentIndex + 1));
      if (e.key === "ArrowLeft") onChangeIndex(Math.max(0, currentIndex - 1));
      if (e.key === " ") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentIndex, slides.length, onChangeIndex, onClose]);

  if (!current) return null;

  return (
    <div
      className={
        variant === "page"
          ? "flex min-h-0 w-full flex-1 items-center justify-center p-3 sm:p-4"
          : "fixed inset-0 z-50 flex items-center justify-center bg-[var(--scrim-dark)] p-3 backdrop-blur-sm sm:p-4"
      }
    >
      <div
        className={`relative flex w-full max-w-[380px] flex-col overflow-hidden rounded-3xl border border-white/15 bg-[var(--cinema-surface)] text-[var(--on-accent)] shadow-2xl sm:max-h-[760px] sm:max-w-[400px] ${
          variant === "page" ? "h-full min-h-0 max-h-[680px]" : "h-full max-h-[760px]"
        }`}
      >
        {/* Thanh tiến độ các điểm dừng */}
        <div className="flex gap-1 px-4 pt-4">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChangeIndex(idx)}
              className="h-1 flex-1 cursor-pointer overflow-hidden rounded-full bg-white/20"
              aria-label={`Điểm ${idx + 1}`}
            >
              <div
                className={`h-full transition-colors duration-200 ${
                  idx <= currentIndex ? "w-full bg-[var(--accent-amber)]" : "w-0"
                }`}
              />
            </button>
          ))}
        </div>

        {/* Thanh đầu: Tên chuyến đi + Điều khiển nhạc & Đóng */}
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{tripTitle}</p>
            <p className="truncate text-xs text-stone-400 tabular-nums">
              {formatDateDDMMYY(current.capturedAtMs) || current.dayKey} ·{" "}
              {current.groupName?.trim() || "Chuyến đi chính"} · {currentIndex + 1}/
              {slides.length}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {isSpeechSynthesisSupported() && (
              <button
                type="button"
                onClick={() => setNarrationOn((n) => !n)}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition ${
                  narrationOn
                    ? "bg-[var(--accent-amber)] text-white"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
                title={narrationOn ? "Tắt đọc to câu chuyện" : "Nghe đọc to câu chuyện"}
                aria-label={narrationOn ? "Tắt đọc to câu chuyện" : "Nghe đọc to câu chuyện"}
              >
                <Headphones className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMusicOn((m) => !m)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
              title={musicOn ? "Tắt nhạc nền" : "Bật nhạc nền"}
            >
              {musicOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
              title="Đóng chế độ kể chuyện"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Ảnh chính: luôn hiển thị trọn vẹn khung hình theo tỷ lệ gốc của ảnh */}
        <div className="relative mx-3.5 min-h-0 flex-1 overflow-hidden rounded-2xl bg-[var(--cinema-surface)]">
          {current.storyUrl || current.thumbnailUrl ? (
            <>
              <img
                src={current.storyUrl ?? current.thumbnailUrl!}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-xl"
              />
              <img
                src={current.storyUrl ?? current.thumbnailUrl!}
                alt={current.fileName}
                className="relative z-10 h-full w-full object-contain"
              />
            </>
          ) : (
            <div className="flex h-full items-center justify-center px-4 text-center text-xs text-[var(--ink-muted)]">
              Không có bản xem trước cho ảnh này
            </div>
          )}

          {current.provinceNew && (
            <div className="absolute top-3 left-3 z-20 inline-flex max-w-[calc(100%-24px)] items-center gap-1.5 rounded-full bg-[var(--scrim-dark)] px-3 py-1 text-xs font-semibold text-amber-300 backdrop-blur-xs">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{current.provinceNew}</span>
            </div>
          )}
        </div>

        {/* Chú thích & Điều hướng */}
        <div className="flex shrink-0 flex-col gap-3 px-3.5 pt-3 pb-4 sm:px-4">
          <div className="min-w-0">
            <p className="line-clamp-2 text-base font-semibold leading-snug text-[var(--on-accent)]">
              {current.caption?.trim() || current.fileName}
            </p>
            <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)] tabular-nums">
              {formatDateDDMMYY(current.capturedAtMs)}
              {current.provinceOld ? ` · Trước sáp nhập: ${current.provinceOld}` : ""}
            </p>
            {current.audioUrl && (
              <audio
                controls
                src={current.audioUrl}
                className="mt-2 h-8 w-full"
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => onChangeIndex(Math.max(0, currentIndex - 1))}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-white/12 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/20 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
              Trước
            </button>

            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-500"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4" />
                  Tạm dừng
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Tiếp tục
                </>
              )}
            </button>

            <button
              type="button"
              disabled={currentIndex === slides.length - 1}
              onClick={() => onChangeIndex(Math.min(slides.length - 1, currentIndex + 1))}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-white/12 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/20 disabled:opacity-35"
            >
              Sau
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

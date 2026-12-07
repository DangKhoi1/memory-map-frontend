"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Video } from "lucide-react";
import {
  getPhotosByTripId,
  getTripById,
  type MemoryPhoto,
} from "@/lib/db";
import { StoryPlayer } from "./StoryPlayer";

export function TripStoryView({ tripId }: { tripId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("Hành trình ký ức");
  const [slides, setSlides] = useState<MemoryPhoto[]>([]);
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [cleanRecordMode, setCleanRecordMode] = useState(false);

  useEffect(() => {
    void Promise.all([getTripById(tripId), getPhotosByTripId(tripId)]).then(
      ([trip, photos]) => {
        if (trip) setTitle(trip.title);
        setSlides(
          photos.filter((p) => !p.isDuplicate && (p.storyUrl || p.thumbnailUrl))
        );
        setLoaded(true);
      }
    );
  }, [tripId]);

  if (!loaded) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
        Đang chuẩn bị trình chiếu…
      </div>
    );
  }

  if (slides.length === 0) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--paper-bg)] px-4 text-center text-[var(--ink-primary)]">
        <p className="text-sm font-medium">Chưa có ảnh nào để kể chuyện trong hành trình này.</p>
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại bản đồ
        </Link>
      </div>
    );
  }

  if (cleanRecordMode) {
    const current = slides[index] ?? slides[0];
    return (
      <div
        onClick={() => setCleanRecordMode(false)}
        className="flex min-h-dvh cursor-pointer items-center justify-center bg-black p-0 sm:p-4"
        title="Chạm vào màn hình để thoát chế độ quay sạch"
      >
        <div className="relative flex h-dvh w-full max-w-[420px] flex-col overflow-hidden bg-[#0b0f17] text-white sm:h-[746px] sm:rounded-3xl">
          <div className="flex gap-1 px-4 pt-4">
            {slides.map((s, idx) => (
              <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
                <div
                  className={`h-full ${idx <= index ? "w-full bg-amber-400" : "w-0"}`}
                />
              </div>
            ))}
          </div>
          <div className="px-4 py-3">
            <p className="truncate text-sm font-bold">{title}</p>
            <p className="truncate text-xs text-slate-400">
              {current.groupName ?? current.dayKey}
            </p>
          </div>
          <div className="mx-4 flex-1 overflow-hidden rounded-2xl">
            <img
              src={current.storyUrl ?? current.thumbnailUrl!}
              alt={current.placeName || current.fileName}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="p-4">
            <p className="text-base font-semibold">
              {current.caption?.trim() || current.placeName || current.fileName}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {current.provinceNew ?? ""} · {index + 1}/{slides.length}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--cinema-surface)]">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)] hover:bg-white/15"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại bản đồ
        </Link>

        <button
          type="button"
          onClick={() => setCleanRecordMode(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-amber)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)] shadow-lg hover:opacity-95"
          title="Ẩn toàn bộ nút bấm để quay màn hình dọc 9:16"
        >
          <Video className="h-3.5 w-3.5" />
          Quay màn hình sạch
        </button>
      </header>

      <StoryPlayer
        variant="page"
        tripTitle={title}
        slides={slides}
        currentIndex={index}
        onChangeIndex={setIndex}
        onClose={() => router.push(`/trips/${tripId}`)}
      />
    </div>
  );
}

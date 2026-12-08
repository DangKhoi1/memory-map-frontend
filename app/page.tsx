"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ImagePlus, ShieldCheck, Sparkles } from "lucide-react";
import { DottedGlobe3D } from "@/components/DottedGlobe3D";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  createTrip,
  formatDateDDMMYY,
  getAllTrips,
  savePhotosBatch,
} from "@/lib/db";
import { createSampleDalatTrip } from "@/lib/sampleTrip";

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getAllTrips()
      .then((trips) => {
        if (trips.length > 0) {
          router.replace("/trips");
        } else {
          setChecking(false);
        }
      })
      .catch(() => {
        setChecking(false);
      });
  }, [router]);

  async function handleStartBlank() {
    if (busy) return;
    setBusy(true);
    const trip = await createTrip(`Hành trình ${formatDateDDMMYY(Date.now())}`);
    router.push(`/trips/${trip.id}`);
  }

  async function handleStartSample() {
    if (busy) return;
    setBusy(true);
    const trip = await createTrip("Đà Lạt 2 ngày 1 đêm");
    await savePhotosBatch(createSampleDalatTrip(trip.id));
    router.push(`/trips/${trip.id}`);
  }

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
        Đang mở Bản đồ Ký ức…
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-[var(--paper-bg)] px-4 py-8 text-[var(--ink-primary)]">
      <div className="flex w-full max-w-4xl items-center justify-between pb-4">
        <div className="flex items-center gap-2.5">
          <Image
            src="/logo.png"
            alt="Logo Bản đồ Ký ức"
            width={32}
            height={32}
            className="h-8 w-8 rounded-xl bg-white/95 object-contain p-0.5 shadow-xs"
            priority
          />
          <span className="text-base font-bold tracking-tight text-[var(--ink-primary)]">
            Bản đồ Ký ức
          </span>
        </div>
        <ThemeToggle />
      </div>

      <div className="grid w-full max-w-4xl grid-cols-1 items-center gap-8 rounded-3xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-6 shadow-sm sm:p-10 md:grid-cols-2">
        <div>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--line-soft)] bg-white p-1 shadow-xs">
            <Image
              src="/logo.png"
              alt="Logo Bản đồ Ký ức"
              width={40}
              height={40}
              className="h-full w-full object-contain"
              priority
            />
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-3xl">
            Bản đồ Ký ức Cá nhân
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
            Tạo hành trình từ ảnh chụp hoặc tự ghim địa điểm theo từng ngày (dd/mm/yy) và từng mục
            riêng biệt, xem lại dạng kể chuyện và xuất video dọc 9:16.
          </p>

          <ul className="mt-5 flex flex-col gap-2.5 text-xs text-[var(--ink-secondary)]">
            <li className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
              Ảnh gốc xử lý và lưu thu nhỏ ngay trên trình duyệt của bạn, không tải lên máy chủ.
            </li>
            <li className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
              Chỉ các điểm cùng ngày &amp; cùng mục mới nối nhau; hỗ trợ làm mờ vùng quanh nhà.
            </li>
          </ul>

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartBlank()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--accent-pine)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              Tạo hành trình mới
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartSample()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
              Xem hành trình mẫu
            </button>
          </div>
        </div>

        <div className="flex items-center justify-center">
          <DottedGlobe3D />
        </div>
      </div>
    </div>
  );
}

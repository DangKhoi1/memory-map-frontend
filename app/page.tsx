"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Compass, ImagePlus, ShieldCheck, Sparkles } from "lucide-react";
import { DottedGlobe3D } from "@/components/DottedGlobe3D";
import { SeaAtmosphereCanvas } from "@/components/SeaAtmosphereCanvas";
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
    <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-[#081224] px-4 py-10 text-white">
      <SeaAtmosphereCanvas swell={0.55} />

      <div className="relative z-10 flex w-full max-w-4xl items-center justify-between pb-4">
        <span className="text-base font-bold tracking-tight drop-shadow">Memory Map</span>
        <ThemeToggle />
      </div>

      <div className="relative z-10 grid w-full max-w-4xl grid-cols-1 items-center gap-8 rounded-3xl border border-white/15 bg-[#07101f]/55 p-6 shadow-2xl backdrop-blur-[22px] sm:p-10 md:grid-cols-2">
        <div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-pine)] text-[var(--on-accent)] shadow-sm">
            <Compass className="h-6 w-6" />
          </div>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Bản đồ Ký ức Cá nhân
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-white/85">
            Tạo hành trình từ ảnh chụp hoặc tự ghim địa điểm theo từng ngày (dd/mm/yy) và từng mục
            riêng biệt, xem lại dạng kể chuyện và xuất video dọc 9:16.
          </p>

          <ul className="mt-5 flex flex-col gap-2.5 text-xs text-white/80">
            <li className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              Ảnh gốc xử lý và lưu thu nhỏ ngay trên trình duyệt của bạn, không tải lên máy chủ.
            </li>
            <li className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
              Chỉ các điểm cùng ngày &amp; cùng mục mới nối nhau; hỗ trợ làm mờ vùng quanh nhà.
            </li>
          </ul>

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartBlank()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--accent-pine)] px-5 py-3 text-sm font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              Tạo hành trình mới
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartSample()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
              Xem mẫu Đà Lạt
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

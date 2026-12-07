"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Compass, ImagePlus, ShieldCheck, Sparkles } from "lucide-react";
import { DottedGlobe3D } from "@/components/DottedGlobe3D";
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
    void getAllTrips().then((trips) => {
      if (trips.length > 0) {
        router.replace("/trips");
      } else {
        setChecking(false);
      }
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
      <div className="flex min-h-dvh items-center justify-center bg-[#0b0f17] text-sm text-slate-400">
        Đang mở Bản đồ Ký ức…
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0b0f17] px-4 py-10 text-slate-100">
      <div className="grid w-full max-w-4xl grid-cols-1 items-center gap-8 rounded-3xl border border-[#263147] bg-[#131926] p-6 shadow-2xl sm:p-10 md:grid-cols-2">
        <div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-400">
            <Compass className="h-6 w-6" />
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Bản đồ Ký ức Cá nhân
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            Biến ảnh trong điện thoại thành hành trình bản đồ theo từng ngày (dd/mm/yy) và từng mục
            riêng biệt, kể chuyện được và xuất được video dọc 9:16.
          </p>

          <ul className="mt-5 flex flex-col gap-2.5 text-xs text-slate-300">
            <li className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-400" />
              Ảnh gốc xử lý hoàn toàn trên máy, không tải lên máy chủ.
            </li>
            <li className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
              Chỉ các điểm cùng ngày &amp; cùng mục mới nối nhau; làm mờ vùng nhà 1 km.
            </li>
          </ul>

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartBlank()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              Tạo hành trình mới
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartSample()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#263147] bg-[#1b2333] px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-[#263147] disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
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

"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ImagePlus, ShieldCheck, Sparkles } from "lucide-react";
import { HomeJournalView } from "@/components/memory/HomeJournalView";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import {
  createTrip,
  formatDateDDMMYY,
  getAllTrips,
  savePhotosBatch,
} from "@/lib/db";
import { createSampleDalatTrip } from "@/lib/sampleTrip";

const ONBOARDING_STEPS = [
  {
    id: 1,
    badge: "Bước 1 · Ghi lại",
    title: "Nạp ảnh có GPS hoặc tự ghim điểm",
    description:
      "Ảnh chụp từ điện thoại được đọc tọa độ & ngày giờ ngay trên trình duyệt, không tải lên máy chủ.",
    image: "/assets/illustrations/hero-travel-map.jpg",
    alt: "Minh họa nạp ảnh kỷ niệm lên bản đồ",
  },
  {
    id: 2,
    badge: "Bước 2 · Tổ chức",
    title: "Ngày → Mục → Địa điểm tách biệt",
    description:
      "Chỉ những điểm cùng ngày và cùng mục mới nối tuyến với nhau; các mục khác nhau luôn giữ độc lập.",
    image: "/assets/illustrations/onboarding-routes.jpg",
    alt: "Minh họa tuyến đường nối các điểm theo từng mục",
  },
  {
    id: 3,
    badge: "Bước 3 · Kể chuyện",
    title: "Xem lại dạng Story & Xuất video 9:16",
    description:
      "Phát hành trình theo từng ngày, gắn lời kể kỷ niệm và xuất ảnh tổng kết hoặc video dọc 9:16.",
    image: "/assets/illustrations/onboarding-story.jpg",
    alt: "Minh họa cuộn phim kể chuyện hành trình",
  },
] as const;

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [hasTrips, setHasTrips] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    let settled = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setChecking(false);
      }
    }, 2500);

    void getAllTrips()
      .then((trips) => {
        if (settled) return;
        settled = true;
        setHasTrips(trips.length > 0);
        setChecking(false);
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        setChecking(false);
      });

    return () => {
      settled = true;
      window.clearTimeout(fallbackTimer);
    };
  }, []);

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

  if (hasTrips) {
    return <HomeJournalView />;
  }

  return (
    <div className="journal-backdrop relative flex min-h-dvh flex-col items-center justify-center px-4 py-8 text-[var(--ink-primary)]">
      <div className="flex w-full max-w-4xl items-center justify-between pb-4">
        <div className="flex items-center gap-2.5">
          <Image
            src="/logo.png"
            alt="Logo Bản đồ Ký ức"
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-xl border border-[var(--line-soft)] bg-white object-contain p-0.5 shadow-xs"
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
          <div className="h-14 w-14 overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-white p-1 shadow-xs">
            <Image
              src="/logo.png"
              alt="Logo Bản đồ Ký ức"
              width={56}
              height={56}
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
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--accent-pine)] px-5 py-3 text-base font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-60 sm:py-2.5 sm:text-sm"
            >
              <ImagePlus className="h-4 w-4 shrink-0" />
              Tạo hành trình mới
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartSample()}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-5 py-3 text-base font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)] disabled:opacity-60 sm:py-2.5 sm:text-sm"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
              Xem hành trình mẫu
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3.5">
          <div
            key={`img-${stepIdx}`}
            className="ui-fade-in w-full max-w-[340px] overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[#f6efe3] shadow-sm"
          >
            <Image
              src={ONBOARDING_STEPS[stepIdx].image}
              alt={ONBOARDING_STEPS[stepIdx].alt}
              width={680}
              height={680}
              className="aspect-square w-full object-cover"
              priority
            />
          </div>

          <div className="w-full max-w-[340px] rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-3.5">
            <div key={`copy-${stepIdx}`} className="ui-fade-in">
              <p className="text-xs font-bold text-[var(--accent-terracotta)]">
                {ONBOARDING_STEPS[stepIdx].badge}
              </p>
              <p className="mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
                {ONBOARDING_STEPS[stepIdx].title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {ONBOARDING_STEPS[stepIdx].description}
              </p>
            </div>
            <div className="mt-3 flex items-center gap-1.5">
              {ONBOARDING_STEPS.map((step, idx) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`flex-1 cursor-pointer rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors sm:py-1.5 ${
                    stepIdx === idx
                      ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                      : "border border-[var(--line-soft)] bg-[var(--paper-card)] text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)]"
                  }`}
                >
                  Bước {step.id}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

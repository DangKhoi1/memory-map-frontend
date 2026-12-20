"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, MapPin, ShieldCheck } from "lucide-react";
import { formatDateDDMMYY } from "@/lib/db";
import { supabaseShareProviderPlaceholder, type SharedTripManifest } from "@/lib/shareStorage";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export function SharedTripView({ slug }: { slug: string }) {
  const [manifest, setManifest] = useState<SharedTripManifest | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const data = await supabaseShareProviderPlaceholder.loadTrip(slug);
      if (cancelled) return;
      setManifest(data);
      setLoaded(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (!loaded) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--paper-bg)] text-sm text-[var(--ink-muted)]">
        Đang mở hành trình chia sẻ…
      </div>
    );
  }

  if (!manifest) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--paper-bg)] px-4 text-center text-[var(--ink-primary)]">
        <div className="w-28 overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[#f6efe3]">
          <img
            src="/assets/illustrations/empty-search.jpg"
            alt="Không tìm thấy hành trình chia sẻ"
            className="aspect-square w-full object-cover"
          />
        </div>
        <h1 className="text-base font-bold">Không tìm thấy hành trình chia sẻ</h1>
        <p className="max-w-sm text-xs leading-relaxed text-[var(--ink-muted)]">
          Link này chưa được đồng bộ lên đám mây hoặc chỉ tồn tại trên thiết bị đã tạo.
        </p>
        <Link
          href="/trips"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] sm:py-2 sm:text-xs"
        >
          <ArrowLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          Về Bản đồ Ký ức
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Logo Bản đồ Ký ức"
              className="h-9 w-9 shrink-0 rounded-xl border border-[var(--line-soft)] bg-white object-contain p-0.5 shadow-xs"
            />
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold">{manifest.title}</h1>
              <p className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)] tabular-nums">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                Bản chia sẻ an toàn · Đã xóa EXIF · {manifest.photos.length} điểm
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/trips"
              className="rounded-lg bg-[var(--accent-pine)] px-3.5 py-2 text-sm font-semibold text-[var(--on-accent)] sm:px-3 sm:py-1.5 sm:text-xs"
            >
              Tạo bản đồ riêng
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {manifest.photos.map((item) => (
            <article
              key={item.id}
              className="overflow-hidden rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] shadow-xs"
            >
              {item.imageDataUrl && (
                <div className="relative h-48 w-full bg-[var(--cinema-surface)]">
                  <img
                    src={item.imageDataUrl}
                    alt={item.placeName || item.dayKey}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}
              <div className="p-3.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-[var(--accent-amber)]" />
                    {item.dayKey || formatDateDDMMYY(manifest.createdAtMs)}
                  </span>
                  {item.groupName && (
                    <span className="truncate font-semibold text-[var(--accent-pine)]">
                      {item.groupName}
                    </span>
                  )}
                </div>
                <h2 className="mt-1 truncate text-sm font-bold">
                  {item.placeName || item.caption || "Kỷ niệm"}
                </h2>
                {item.caption && item.placeName && (
                  <p className="mt-0.5 line-clamp-2 text-xs text-[var(--ink-secondary)]">
                    {item.caption}
                  </p>
                )}
                {item.provinceNew && (
                  <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
                    <MapPin className="h-3 w-3 text-[var(--accent-pine)]" />
                    {item.provinceNew}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}

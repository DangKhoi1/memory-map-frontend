"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Film,
  Hourglass,
  Map as MapIcon,
  MapPin,
  MessageCircle,
} from "lucide-react";
import { getTripLibraryData } from "@/lib/db";
import { AppShell } from "@/components/layout/AppShell";

export function ExploreHubView() {
  const [stats, setStats] = useState({
    placesCount: 0,
    provincesCount: 0,
    memoriesCount: 0,
    capsulesCount: 0,
    tripsCount: 0,
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const library = await getTripLibraryData();
        let capsulesCount = 0;
        try {
          const rawCapsules = window.localStorage.getItem("memory-map-time-capsules");
          const parsed = rawCapsules ? (JSON.parse(rawCapsules) as unknown[]) : [];
          capsulesCount = Array.isArray(parsed) ? parsed.length : 0;
        } catch {
          capsulesCount = 0;
        }
        if (cancelled) return;
        const provinces = new Set<string>();
        const placeKeys = new Set<string>();
        let memoriesCount = 0;
        for (const { photos } of library) {
          for (const p of photos) {
            if (p.isDuplicate) continue;
            memoriesCount += 1;
            if (p.provinceNew && p.provinceNew !== "Ngoài Việt Nam") {
              provinces.add(p.provinceNew);
            }
            if (p.placeName) {
              placeKeys.add(p.placeName.trim().toLowerCase());
            } else if (p.latitude !== null && p.longitude !== null) {
              placeKeys.add(`${p.latitude.toFixed(3)},${p.longitude.toFixed(3)}`);
            }
          }
        }
        setStats({
          placesCount: placeKeys.size,
          provincesCount: provinces.size,
          memoriesCount,
          capsulesCount,
          tripsCount: library.length,
        });
      } catch {
        // giữ nguyên số liệu mặc định nếu chưa đọc được
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = [
    {
      href: "/places",
      title: "Những nơi từng đến",
      subtitle: "My Places",
      description:
        "Tổng hợp địa điểm bạn đã ghé thăm, số lần quay lại và so sánh khoảnh khắc qua các năm.",
      badge: `${stats.placesCount} địa điểm`,
      icon: MapPin,
      accentClass: "text-[var(--accent-pine)] bg-[var(--accent-pine-bg)]",
    },
    {
      href: "/provinces",
      title: "Tỉnh thành đã đi qua",
      subtitle: "Bản đồ 34 tỉnh Việt Nam",
      description:
        "Theo dõi dấu chân của bạn trên bản đồ hành chính 34 tỉnh thành Việt Nam.",
      badge: `${stats.provincesCount}/34 tỉnh`,
      icon: MapIcon,
      accentClass: "text-[var(--accent-pine)] bg-[var(--accent-pine-bg)]",
    },
    {
      href: "/timeline",
      title: "Dòng thời gian",
      subtitle: "Timeline",
      description:
        "Đọc lại hành trình ký ức theo trình tự thời gian kèm ảnh, ghi chú và địa điểm.",
      badge: `${stats.memoriesCount} ký ức`,
      icon: Clock,
      accentClass: "text-[var(--accent-amber)] bg-[var(--accent-amber-bg)]",
    },
    {
      href: "/capsule",
      title: "Hộp thời gian",
      subtitle: "Time Capsule",
      description:
        "Viết lời nhắn gửi bản thân trong tương lai gắn với một kỷ niệm và hẹn ngày mở.",
      badge: `${stats.capsulesCount} hộp`,
      icon: Hourglass,
      accentClass: "text-[var(--accent-amber)] bg-[var(--accent-amber-bg)]",
    },
    {
      href: "/story",
      title: "Không gian kể chuyện",
      subtitle: "Story",
      description:
        "Chọn hành trình để trình chiếu toàn màn hình cùng nhạc nền và chú thích.",
      badge: `${stats.tripsCount} hành trình`,
      icon: Film,
      accentClass: "text-[var(--accent-pine)] bg-[var(--accent-pine-bg)]",
    },
    {
      href: "/ask",
      title: "Hỏi đáp ký ức",
      subtitle: "Ask My Memories",
      description:
        "Đặt câu hỏi tự nhiên về địa điểm, tỉnh thành, năm hoặc ghi chú ngay trên máy bạn.",
      badge: "Local-First",
      icon: MessageCircle,
      accentClass: "text-[var(--accent-pine)] bg-[var(--accent-pine-bg)]",
    },
  ];

  return (
    <AppShell>
      <div className="min-h-full text-[var(--ink-primary)]">
        <header className="ios-safe-top sticky top-0 z-[35] border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
          <div className="mx-auto max-w-5xl">
            <h1 className="text-base font-bold leading-tight sm:text-lg">Khám phá ký ức</h1>
            <p className="text-xs text-[var(--ink-muted)]">
              Nhìn lại những nơi từng đến, tỉnh thành Việt Nam, dòng thời gian và câu chuyện
            </p>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {cards.map((card, idx) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.href}
                  href={card.href}
                  style={{ "--stagger": idx } as React.CSSProperties}
                  className="animate-card-in surface-interactive group flex flex-col justify-between rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-5 hover:border-[var(--accent-pine)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.accentClass}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="rounded-full border border-[var(--line-soft)] bg-[var(--paper-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] tabular-nums">
                        {card.badge}
                      </span>
                    </div>

                    <h2 className="mt-4 text-base font-bold text-[var(--ink-primary)]">
                      {card.title}
                    </h2>
                    <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                      {card.subtitle}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {card.description}
                    </p>
                  </div>

                  <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-pine)]">
                    Mở mục này
                    <ArrowRight className="h-3.5 w-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-reduce:transition-none" />
                  </div>
                </Link>
              );
            })}
          </div>
        </main>
      </div>
    </AppShell>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Film,
  Map as MapIcon,
  MapPinPlus,
  Share2,
} from "lucide-react";

export function TripSubNav({
  tripId,
  missingCount,
  hasStory,
}: {
  tripId: string;
  missingCount?: number;
  hasStory?: boolean;
}) {
  const pathname = usePathname() || "";

  const tabs = [
    {
      href: `/trips/${tripId}`,
      label: "Bản đồ & Ký ức",
      icon: MapIcon,
      active: pathname === `/trips/${tripId}`,
      disabled: false,
      badge: null as string | null,
    },
    {
      href: `/trips/${tripId}/fix`,
      label: "Bổ sung vị trí",
      icon: MapPinPlus,
      active: pathname === `/trips/${tripId}/fix`,
      disabled: false,
      badge: missingCount && missingCount > 0 ? String(missingCount) : null,
    },
    {
      href: `/trips/${tripId}/story`,
      label: "Câu chuyện",
      icon: Film,
      active: pathname === `/trips/${tripId}/story`,
      disabled: hasStory === false,
      badge: null as string | null,
    },
    {
      href: `/trips/${tripId}/summary`,
      label: "Tổng kết & Chia sẻ",
      icon: Share2,
      active: pathname === `/trips/${tripId}/summary`,
      disabled: false,
      badge: null as string | null,
    },
    {
      href: `/trips/${tripId}/book`,
      label: "Sách ký ức",
      icon: BookOpen,
      active: pathname === `/trips/${tripId}/book`,
      disabled: false,
      badge: null as string | null,
    },
  ];

  return (
    <nav
      aria-label="Điều hướng trong hành trình"
      className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-3 py-2 sm:px-4"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        if (tab.disabled) {
          return (
            <span
              key={tab.href}
              aria-disabled="true"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold text-[var(--ink-muted)] opacity-45"
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </span>
          );
        }
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              tab.active
                ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{tab.label}</span>
            {tab.badge && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  tab.active
                    ? "bg-white/20 text-white"
                    : "bg-[var(--accent-amber-bg)] text-[var(--accent-amber)]"
                }`}
              >
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Calendar,
  Compass,
  Film,
  Home,
  Map as MapIcon,
  Settings,
} from "lucide-react";
import { OfflineBanner } from "@/components/layout/OfflineBanner";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof Home;
  match: (pathname: string) => boolean;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Trang chủ",
    shortLabel: "Trang chủ",
    icon: Home,
    match: (p) => p === "/",
  },
  {
    href: "/trips",
    label: "Hành trình",
    shortLabel: "Hành trình",
    icon: BookOpen,
    match: (p) => p === "/trips" || p.startsWith("/trips/"),
  },
  {
    href: "/map",
    label: "Bản đồ",
    shortLabel: "Bản đồ",
    icon: MapIcon,
    match: (p) => p === "/map",
  },
  {
    href: "/calendar",
    label: "Lịch ký ức",
    shortLabel: "Lịch",
    icon: Calendar,
    match: (p) => p === "/calendar",
  },
  {
    href: "/explore",
    label: "Khám phá",
    shortLabel: "Khám phá",
    icon: Compass,
    match: (p) =>
      p === "/explore" ||
      p === "/places" ||
      p === "/provinces" ||
      p === "/timeline" ||
      p === "/capsule" ||
      p === "/ask",
  },
];

export function AppShell({
  children,
  hideNav = false,
  fullHeight = false,
}: {
  children: ReactNode;
  hideNav?: boolean;
  fullHeight?: boolean;
}) {
  const pathname = usePathname() || "/";

  if (hideNav) {
    return <>{children}</>;
  }

  const isSettingsActive = pathname === "/settings";

  return (
    <div className="flex min-h-dvh w-full bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--line-soft)] lg:bg-[var(--paper-card)]">
        <div className="sticky top-0 flex h-dvh flex-col justify-between px-4 py-5">
          <div>
            <Link href="/" className="flex items-center gap-3 px-2 py-1.5">
              <Image
                src="/logo.png"
                alt="Logo Memory Map"
                width={38}
                height={38}
                className="h-9 w-9 shrink-0 rounded-xl border border-[var(--line-soft)] bg-white object-contain p-0.5 shadow-xs"
                priority
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight text-[var(--ink-primary)]">
                  Memory Map
                </p>
                <p className="truncate text-[11px] text-[var(--ink-muted)]">
                  Nhật ký ký ức cá nhân
                </p>
              </div>
            </Link>

            <nav aria-label="Điều hướng chính" className="mt-6 flex flex-col gap-1">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      active
                        ? "bg-[var(--accent-pine)] text-[var(--on-accent)] shadow-xs"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <Link
                href="/story"
                aria-current={pathname === "/story" ? "page" : undefined}
                className={`mt-2 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  pathname === "/story"
                    ? "bg-[var(--accent-pine)] text-[var(--on-accent)] shadow-xs"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <Film className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
                <span>Kể chuyện</span>
              </Link>
            </nav>
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--line-soft)] pt-4">
            <Link
              href="/settings"
              aria-current={isSettingsActive ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                isSettingsActive
                  ? "bg-[var(--accent-pine)] text-[var(--on-accent)] shadow-xs"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span>Cài đặt &amp; Dữ liệu</span>
            </Link>
            <div className="flex items-center justify-between px-3.5 pt-1">
              <span className="text-xs font-medium text-[var(--ink-muted)]">Giao diện</span>
              <ThemeToggle />
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div
        className={`journal-backdrop min-w-0 flex-1 ${
          fullHeight
            ? "pb-0"
            : "pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0"
        }`}
      >
        <OfflineBanner />
        {children}
      </div>

      {/* Mobile 5-tab bottom navigation */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line-soft)] bg-[var(--paper-card)] lg:hidden"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))" }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 pt-2 pb-1 text-[11px] font-semibold leading-tight transition-colors ${
                  active
                    ? "text-[var(--accent-pine)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                    active ? "bg-[var(--accent-pine-bg)]" : ""
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="max-w-full truncate whitespace-nowrap">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

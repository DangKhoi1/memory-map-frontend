"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const THEME_STORAGE_KEY = "memory-map-theme";
const THEME_EVENT = "memory-map-theme-change";

function getThemeSnapshot(): "light" | "dark" {
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribeTheme(callback: () => void): () => void {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", callback);
  mq.addEventListener("change", callback);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", callback);
    mq.removeEventListener("change", callback);
  };
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, () => "light" as const);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    document.documentElement.setAttribute("data-theme", next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)] transition-colors hover:bg-[var(--paper-muted)]"
      title={theme === "dark" ? "Chuyển giao diện Sáng" : "Chuyển giao diện Dark Futuristic"}
      aria-label="Đổi giao diện Sáng / Tối"
    >
      {theme === "dark" ? (
        <Sun className="h-4 w-4 text-[var(--accent-amber)]" />
      ) : (
        <Moon className="h-4 w-4 text-[var(--ink-secondary)]" />
      )}
    </button>
  );
}

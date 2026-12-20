"use client";

import { useEffect, useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";

function subscribeOnlineStatus(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

export function PwaRegister() {
  const isOnline = useSyncExternalStore(subscribeOnlineStatus, getOnlineSnapshot, () => true);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    const isLocalDev =
      window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

    if (isLocalDev) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      if ("caches" in window) {
        caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          .catch(() => undefined);
      }
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 left-1/2 z-50 flex w-[calc(100%-24px)] max-w-md -translate-x-1/2 items-center gap-2 rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--cinema-toast)] px-3.5 py-2 text-xs font-medium text-[var(--on-accent)] shadow-lg"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-[var(--accent-mustard, #e8b04a)]" />
      <span>
        Đang ngoại tuyến — ảnh và ký ức trên máy vẫn xem &amp; sửa bình thường.
      </span>
    </div>
  );
}

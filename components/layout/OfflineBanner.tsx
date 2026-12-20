"use client";

import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";

function subscribeOnline(callback: () => void): () => void {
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

export function OfflineBanner() {
  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-[var(--accent-amber)]/35 bg-[var(--accent-amber-bg)] px-4 py-2 text-xs font-medium text-[var(--ink-primary)]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-[var(--accent-amber)]" />
      <span>
        Bạn đang ngoại tuyến: ảnh và hành trình đã lưu trên máy vẫn xem bình thường. Tìm địa điểm,
        thời tiết và chia sẻ qua mạng sẽ hoạt động lại khi có kết nối.
      </span>
    </div>
  );
}

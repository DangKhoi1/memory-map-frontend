"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Map, ShieldCheck, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { ThemeToggle } from "./ThemeToggle";

const DEFAULT_MAP_MODE_KEY = "memory-map-default-mode";
const DEFAULT_BLUR_RADIUS_KEY = "memory-map-default-blur-km";
const SETTINGS_EVENT = "memory-map-settings-change";

function subscribeSettings(callback: () => void): () => void {
  window.addEventListener(SETTINGS_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getMapModeSnapshot(): "street" | "satellite" {
  const saved = window.localStorage.getItem(DEFAULT_MAP_MODE_KEY);
  return saved === "satellite" ? "satellite" : "street";
}

function getBlurKmSnapshot(): number {
  const saved = Number(window.localStorage.getItem(DEFAULT_BLUR_RADIUS_KEY));
  return saved === 0.5 || saved === 1 || saved === 2 ? saved : 1;
}

export function SettingsView() {
  const mapMode = useSyncExternalStore(subscribeSettings, getMapModeSnapshot, () => "street" as const);
  const blurKm = useSyncExternalStore(subscribeSettings, getBlurKmSnapshot, () => 1);
  const [confirmClear, setConfirmClear] = useState(false);
  const [mapSaved, setMapSaved] = useState<string | null>(null);
  const [blurSaved, setBlurSaved] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function handleChangeMapMode(mode: "street" | "satellite") {
    window.localStorage.setItem(DEFAULT_MAP_MODE_KEY, mode);
    window.dispatchEvent(new Event(SETTINGS_EVENT));
    setMapSaved("Đã lưu");
  }

  async function handleChangeBlurKm(km: number) {
    window.localStorage.setItem(DEFAULT_BLUR_RADIUS_KEY, String(km));
    window.dispatchEvent(new Event(SETTINGS_EVENT));
    const trips = await db.trips.toArray();
    if (trips.length > 0) {
      await db.trips.bulkPut(trips.map((t) => ({ ...t, blurRadiusKm: km })));
    }
    setBlurSaved(`Đã lưu (${km} km)`);
  }

  async function handleConfirmWipeAllData() {
    await db.transaction("rw", db.trips, db.photos, db.settings, async () => {
      await db.photos.clear();
      await db.trips.clear();
      await db.settings.clear();
    });
    setConfirmClear(false);
    setMessage("Đã xóa toàn bộ dữ liệu trên máy.");
  }

  return (
    <div className="min-h-dvh bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/trips"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)]"
              aria-label="Quay lại Thư viện"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-base font-bold">Cài đặt &amp; Riêng tư</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Map className="h-4 w-4 text-[var(--accent-pine)]" />
              Kiểu bản đồ mặc định
            </div>
            {mapSaved && (
              <span className="rounded-full bg-[var(--accent-pine-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-pine)]">
                {mapSaved}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Chọn lớp bản đồ Vietmap hiển thị đầu tiên khi mở hành trình.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => handleChangeMapMode("street")}
              className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold ${
                mapMode === "street"
                  ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                  : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)]"
              }`}
            >
              Bản đồ đường phố
            </button>
            <button
              type="button"
              onClick={() => handleChangeMapMode("satellite")}
              className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold ${
                mapMode === "satellite"
                  ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                  : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)]"
              }`}
            >
              Vệ tinh (có nhãn)
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="h-4 w-4 text-[var(--accent-pine)]" />
              Bán kính làm mờ quanh nhà
            </div>
            {blurSaved && (
              <span className="rounded-full bg-[var(--accent-pine-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-pine)] tabular-nums">
                {blurSaved}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Ẩn các điểm chụp gần nhà khi tạo ảnh tổng kết hoặc chia sẻ.
          </p>
          <div className="mt-3 flex gap-2">
            {[0.5, 1, 2].map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => void handleChangeBlurKm(km)}
                className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold tabular-nums ${
                  blurKm === km
                    ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                    : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)]"
                }`}
              >
                {km} km
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--danger)]">
            <Trash2 className="h-4 w-4" />
            Xóa toàn bộ dữ liệu trên trình duyệt
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Xóa sạch mọi hành trình và ảnh thu nhỏ khỏi IndexedDB trên máy này.
          </p>
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="mt-3 cursor-pointer rounded-xl bg-[var(--danger-bg)] px-4 py-2 text-xs font-semibold text-[var(--danger)]"
            >
              Xóa tất cả dữ liệu
            </button>
          ) : (
            <div className="mt-3 rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-bg)] p-3.5">
              <p className="text-xs font-semibold text-[var(--danger)]">
                Bạn chắc chắn muốn xóa toàn bộ dữ liệu?
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Thao tác này sẽ xóa vĩnh viễn tất cả hành trình, địa điểm, ảnh thu nhỏ và cài đặt
                đã lưu trong trình duyệt này (không thể hoàn tác nếu chưa sao lưu JSON).
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="cursor-pointer rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)]"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmWipeAllData()}
                  className="cursor-pointer rounded-lg bg-[var(--danger)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
                >
                  Xác nhận xóa hết
                </button>
              </div>
            </div>
          )}
        </section>

        {message && (
          <p className="rounded-xl bg-[var(--accent-pine-bg)] px-4 py-2.5 text-xs font-medium text-[var(--accent-pine)]">
            {message}
          </p>
        )}
      </main>
    </div>
  );
}

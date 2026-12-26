"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Download, ExternalLink, HardDrive, Map, Share2, ShieldCheck, Trash2, Upload } from "lucide-react";
import {
  db,
  exportFullLibraryBackup,
  importFullLibraryBackup,
  type FullLibraryBackupPayload,
} from "@/lib/db";
import {
  getShareHistory,
  revokeShareLink,
  type ShareHistoryItem,
} from "@/lib/shareStorage";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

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

function getDaysSinceBackupSnapshot(): number | null {
  try {
    const saved = Number(window.localStorage.getItem("memory-map-last-backup-ms") ?? "0");
    if (saved > 0) {
      return Math.floor((Date.now() - saved) / (1000 * 60 * 60 * 24));
    }
  } catch {
    // ignore
  }
  return null;
}

const EMPTY_SHARE_LINKS: ShareHistoryItem[] = [];
let cachedShareLinksRaw: string | null = null;
let cachedShareLinksList: ShareHistoryItem[] = EMPTY_SHARE_LINKS;

function getShareLinksSnapshot(): ShareHistoryItem[] {
  try {
    const raw = window.localStorage.getItem("memory-map-share-history");
    if (raw === cachedShareLinksRaw) return cachedShareLinksList;
    cachedShareLinksRaw = raw;
    const parsed: unknown = raw ? JSON.parse(raw) : EMPTY_SHARE_LINKS;
    cachedShareLinksList = Array.isArray(parsed)
      ? (parsed as ShareHistoryItem[])
      : EMPTY_SHARE_LINKS;
    return cachedShareLinksList;
  } catch {
    return EMPTY_SHARE_LINKS;
  }
}

export function SettingsView() {
  const mapMode = useSyncExternalStore(subscribeSettings, getMapModeSnapshot, () => "street" as const);
  const blurKm = useSyncExternalStore(subscribeSettings, getBlurKmSnapshot, () => 1);
  const daysSinceBackup = useSyncExternalStore(
    subscribeSettings,
    getDaysSinceBackupSnapshot,
    () => null
  );
  const shareLinks = useSyncExternalStore(
    subscribeSettings,
    getShareLinksSnapshot,
    () => EMPTY_SHARE_LINKS
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [mapSaved, setMapSaved] = useState<string | null>(null);
  const [blurSaved, setBlurSaved] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<{
    usedMb: number;
    quotaMb: number;
    persisted: boolean;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadStorageStatus() {
      if (typeof navigator === "undefined" || !navigator.storage?.estimate) return;
      try {
        const [estimate, persisted] = await Promise.all([
          navigator.storage.estimate(),
          navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false),
        ]);
        if (cancelled) return;
        const usedMb = Math.round(((estimate.usage ?? 0) / (1024 * 1024)) * 10) / 10;
        const quotaMb = Math.round((estimate.quota ?? 0) / (1024 * 1024));
        setStorageInfo({ usedMb, quotaMb, persisted });
      } catch {
        // Trình duyệt không hỗ trợ StorageManager
      }
    }
    void loadStorageStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleRequestPersist() {
    if (!navigator.storage?.persist) {
      setMessage("Trình duyệt này chưa hỗ trợ khóa lưu trữ bền vững.");
      return;
    }
    const granted = await navigator.storage.persist();
    setStorageInfo((prev) => (prev ? { ...prev, persisted: granted } : prev));
    setMessage(
      granted
        ? "Đã bật chế độ lưu trữ bền vững, hạn chế trình duyệt tự xóa dữ liệu."
        : "Trình duyệt chưa cấp quyền tự động; bạn nên sao lưu file JSON định kỳ."
    );
  }

  async function handleExportAll() {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const payload = await exportFullLibraryBackup();
      try {
        const rawCapsules = window.localStorage.getItem("memory-map-time-capsules");
        const parsedCapsules: unknown = rawCapsules ? JSON.parse(rawCapsules) : null;
        if (Array.isArray(parsedCapsules) && parsedCapsules.length > 0) {
          payload.timeCapsules = parsedCapsules;
        }
      } catch {
        // ignore invalid localStorage capsules
      }
      const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ban-do-ky-uc-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      try {
        window.localStorage.setItem("memory-map-last-backup-ms", String(Date.now()));
        window.dispatchEvent(new Event(SETTINGS_EVENT));
      } catch {
        // ignore
      }
      setMessage(
        `Đã xuất sao lưu ${payload.trips.length} hành trình (${payload.photos.length} mục/ảnh).`
      );
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleRestoreAll(file: File | null) {
    if (!file || backupBusy) return;
    setBackupBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullLibraryBackupPayload;
      const result = await importFullLibraryBackup(parsed);
      if (Array.isArray(parsed.timeCapsules) && parsed.timeCapsules.length > 0) {
        try {
          window.localStorage.setItem(
            "memory-map-time-capsules",
            JSON.stringify(parsed.timeCapsules)
          );
          window.dispatchEvent(new Event("memory-map-capsules-change"));
        } catch {
          // ignore storage quota errors
        }
      }
      setMessage(
        `Đã khôi phục ${result.tripCount} hành trình và ${result.photoCount} mục/ảnh vào trình duyệt.`
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Không đọc được file sao lưu.");
    } finally {
      setBackupBusy(false);
      if (restoreInputRef.current) restoreInputRef.current.value = "";
    }
  }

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
    <div className="journal-backdrop min-h-dvh text-[var(--ink-primary)]">
      <header className="ios-safe-top sticky top-0 z-[35] border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3.5 sm:px-6">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)]"
              aria-label="Quay lại Trang chủ"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-base font-bold">Cài đặt &amp; Riêng tư</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6 sm:px-6">
        <nav
          aria-label="Nhóm cài đặt"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-semibold"
        >
          {[
            { href: "#giao-dien", label: "Giao diện" },
            { href: "#ban-do", label: "Bản đồ" },
            { href: "#quyen-rieng-tu", label: "Quyền riêng tư" },
            { href: "#du-lieu", label: "Dữ liệu & Sao lưu" },
            { href: "#ung-dung", label: "Ứng dụng & Hướng dẫn" },
          ].map((g) => (
            <a
              key={g.href}
              href={g.href}
              className="shrink-0 rounded-full border border-[var(--line-soft)] bg-[var(--paper-card)] px-3 py-1.5 text-[var(--ink-secondary)] hover:border-[var(--accent-pine)] hover:text-[var(--ink-primary)]"
            >
              {g.label}
            </a>
          ))}
        </nav>

        <section
          id="giao-dien"
          className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">Giao diện &amp; Ngôn ngữ</h2>
              <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                Chuyển đổi chế độ Sáng / Tối bằng nút ở góc trên; ngôn ngữ chính: Tiếng Việt.
              </p>
            </div>
            <ThemeToggle />
          </div>
        </section>

        <section
          id="ban-do"
          className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4"
        >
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
              className={`cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold sm:py-2 sm:text-xs ${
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
              className={`cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold sm:py-2 sm:text-xs ${
                mapMode === "satellite"
                  ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                  : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-secondary)]"
              }`}
            >
              Vệ tinh (có nhãn)
            </button>
          </div>
        </section>

        <section
          id="quyen-rieng-tu"
          className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4"
        >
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
                className={`cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold tabular-nums sm:py-2 sm:text-xs ${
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

        <section
          id="du-lieu"
          className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <HardDrive className="h-4 w-4 text-[var(--accent-pine)]" />
              Sao lưu &amp; Dung lượng lưu trữ
            </div>
            {storageInfo && (
              <span className="rounded-full bg-[var(--paper-muted)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)] tabular-nums">
                Đã dùng {storageInfo.usedMb} MB
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
            Xuất toàn bộ hành trình và ảnh ra 1 file JSON để chuyển sang máy mới hoặc phòng khi mất
            dữ liệu trình duyệt.
          </p>
          {storageInfo && storageInfo.quotaMb > 0 && (() => {
            const pct = Math.min(100, Math.round((storageInfo.usedMb / storageInfo.quotaMb) * 100));
            const isHigh = pct >= 70;
            return (
              <div className="mt-3 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] p-3">
                <div className="flex items-center justify-between text-xs font-medium tabular-nums">
                  <span className="text-[var(--ink-secondary)]">
                    Dung lượng trình duyệt ({storageInfo.usedMb} / {storageInfo.quotaMb} MB)
                  </span>
                  <span className={isHigh ? "font-bold text-[var(--danger)]" : "text-[var(--accent-pine)]"}>
                    {pct}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--paper-muted)]">
                  <div
                    className={`h-full rounded-full transition-colors ${
                      isHigh ? "bg-[var(--danger)]" : "bg-[var(--accent-pine)]"
                    }`}
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
                {isHigh && (
                  <p className="mt-1.5 text-xs font-semibold text-[var(--danger)]">
                    Bộ nhớ trình duyệt đã vượt 70%. Bạn nên sao lưu JSON và xóa bớt chuyến cũ.
                  </p>
                )}
              </div>
            );
          })()}
          {daysSinceBackup !== null && daysSinceBackup >= 30 && (
            <p className="mt-2.5 rounded-xl bg-[var(--accent-amber-bg)] px-3 py-2 text-xs font-medium text-[var(--accent-amber)]">
              Đã {daysSinceBackup} ngày kể từ lần sao lưu cuối. Nên xuất file JSON mới để bảo vệ dữ liệu.
            </p>
          )}
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void handleRestoreAll(e.target.files?.[0] ?? null)}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => void handleExportAll()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] hover:opacity-95 disabled:opacity-50 sm:px-3.5 sm:py-2 sm:text-xs"
            >
              <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              Sao lưu toàn bộ (.json)
            </button>
            <button
              type="button"
              disabled={backupBusy}
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] disabled:opacity-50 sm:px-3.5 sm:py-2 sm:text-xs"
            >
              <Upload className="h-4 w-4 text-[var(--accent-pine)] sm:h-3.5 sm:w-3.5" />
              Khôi phục từ file
            </button>
            {storageInfo && !storageInfo.persisted && (
              <button
                type="button"
                onClick={() => void handleRequestPersist()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--paper-muted)] sm:px-3.5 sm:py-2 sm:text-xs"
              >
                <ShieldCheck className="h-4 w-4 text-[var(--accent-amber)] sm:h-3.5 sm:w-3.5" />
                Bảo vệ dữ liệu máy
              </button>
            )}
          </div>
        </section>

        {shareLinks.length > 0 && (
          <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Share2 className="h-4 w-4 text-[var(--accent-pine)]" />
              Link chia sẻ đã tạo ({shareLinks.length})
            </div>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Bạn có thể mở lại hoặc thu hồi link chia sẻ bất kỳ lúc nào.
            </p>
            <div className="mt-3 space-y-2">
              {shareLinks.map((item) => (
                <div
                  key={item.slug}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-[var(--ink-primary)]">
                      {item.tripTitle}
                    </p>
                    <p className="truncate text-[11px] text-[var(--ink-muted)]">
                      {item.shareUrl} · {item.mode === "cloud" ? "Công khai" : "Chỉ máy này"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Link
                      href={item.shareUrl}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-2.5 py-1.5 font-semibold text-[var(--accent-pine)] hover:bg-[var(--paper-muted)]"
                    >
                      Mở
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        void revokeShareLink(item.slug).then(() => {
                          window.dispatchEvent(new Event(SETTINGS_EVENT));
                          setMessage(`Đã thu hồi link chia sẻ "${item.tripTitle}".`);
                        });
                      }}
                      className="cursor-pointer rounded-lg bg-[var(--danger-bg)] px-2.5 py-1.5 font-semibold text-[var(--danger)] hover:opacity-90"
                    >
                      Thu hồi
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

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
              className="mt-3 cursor-pointer rounded-xl bg-[var(--danger-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--danger)] sm:py-2 sm:text-xs"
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
                  className="cursor-pointer rounded-lg border border-[var(--line-soft)] bg-[var(--paper-card)] px-3.5 py-2 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--paper-muted)] sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmWipeAllData()}
                  className="cursor-pointer rounded-lg bg-[var(--danger)] px-3.5 py-2 text-sm font-semibold text-[var(--on-accent)] sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  Xác nhận xóa hết
                </button>
              </div>
            </div>
          )}
        </section>

        <section
          id="ung-dung"
          className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4"
        >
          <h2 className="text-sm font-bold">Ứng dụng &amp; Hướng dẫn nhanh</h2>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
            <li>
              • <strong>Cấu trúc 3 cấp:</strong> Ngày (dd/mm/yy) → Mục → Địa điểm/Ảnh. Chỉ các điểm
              cùng ngày và cùng mục mới được nối tuyến.
            </li>
            <li>
              • <strong>Lưu trữ Local-First:</strong> Toàn bộ dữ liệu nằm trên trình duyệt của bạn.
              Nên xuất file sao lưu JSON định kỳ để tránh mất dữ liệu khi đổi máy.
            </li>
            <li>
              • <strong>Phiên bản:</strong> Memory Map PWA · v1.0 (2026)
            </li>
          </ul>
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

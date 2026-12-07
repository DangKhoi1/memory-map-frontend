"use client";

import { useId, useState } from "react";
import Link from "next/link";
import exifr from "exifr";
import { ArrowLeft, Check, Copy, FileImage, Smartphone } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

interface GpsTestRow {
  id: string;
  name: string;
  type: string;
  sizeText: string;
  capturedAtText: string;
  gpsText: string;
  hasGps: boolean;
  readStatus: "ok" | "error";
  note: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(date: Date | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return "Không có ngày chụp";
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yy = String(date.getFullYear()).slice(-2);
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yy} ${hh}:${mi}`;
}

export default function GpsTestPage() {
  const inputId = useId();
  const [rows, setRows] = useState<GpsTestRow[]>([]);
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handleFilesChange(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setTesting(true);
    setCopied(false);

    const files = Array.from(fileList);
    const results: GpsTestRow[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const fileType = file.type || (ext ? `image/${ext}` : "unknown");
      const isHeic = /heic|heif/i.test(fileType) || /heic|heif/i.test(ext);

      try {
        const parsed = await exifr.parse(file, {
          gps: true,
          tiff: true,
          exif: true,
        });

        const lat = typeof parsed?.latitude === "number" ? parsed.latitude : null;
        const lng = typeof parsed?.longitude === "number" ? parsed.longitude : null;
        const dateObj =
          parsed?.DateTimeOriginal instanceof Date
            ? parsed.DateTimeOriginal
            : parsed?.CreateDate instanceof Date
              ? parsed.CreateDate
              : undefined;

        const hasGps = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);

        results.push({
          id: `${file.name}-${i}`,
          name: file.name,
          type: fileType,
          sizeText: formatBytes(file.size),
          capturedAtText: formatTimestamp(dateObj),
          gpsText: hasGps ? `${lat.toFixed(6)}, ${lng.toFixed(6)}` : "không có GPS",
          hasGps,
          readStatus: "ok",
          note: isHeic ? "Đọc HEIC thành công" : "Đọc EXIF thành công",
        });
      } catch (err) {
        results.push({
          id: `${file.name}-${i}`,
          name: file.name,
          type: fileType,
          sizeText: formatBytes(file.size),
          capturedAtText: "Không đọc được",
          gpsText: "không có GPS",
          hasGps: false,
          readStatus: "error",
          note:
            err instanceof Error
              ? `Lỗi đọc${isHeic ? " HEIC" : ""}: ${err.message}`
              : "Không đọc được metadata",
        });
      }
    }

    setRows(results);
    setTesting(false);
  }

  const gpsCount = rows.filter((r) => r.hasGps).length;

  async function handleCopyReport() {
    if (rows.length === 0) return;
    const header = `Tổng kết: ${gpsCount}/${rows.length} ảnh có GPS\nTên\tLoại\tKích thước\tNgày chụp\tTọa độ\tTrạng thái`;
    const body = rows
      .map(
        (r) =>
          `${r.name}\t${r.type}\t${r.sizeText}\t${r.capturedAtText}\t${r.gpsText}\t${r.note}`
      )
      .join("\n");
    await navigator.clipboard.writeText(`${header}\n${body}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="min-h-dvh bg-[var(--paper-bg)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/trips"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)]"
              aria-label="Quay lại Thư viện"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold leading-tight">
                Kiểm tra đọc EXIF &amp; GPS (Giai đoạn 0)
              </h1>
              <p className="text-xs text-[var(--ink-muted)]">
                Chạy hoàn toàn trên máy, không tải ảnh lên mạng
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-pine-bg)] text-[var(--accent-pine)]">
              <Smartphone className="h-5 w-5" />
            </div>
            <div className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              <p className="font-semibold text-[var(--ink-primary)]">
                Hướng dẫn thử trên điện thoại thật:
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>
                  <strong>Safari iPhone:</strong> Thử chọn ảnh theo 2 cách — từ{" "}
                  <em>Thư viện ảnh (Photo Library)</em> và từ mục <em>Chọn tệp (Files)</em> để xem
                  cách nào giữ được GPS và đọc được file HEIC.
                </li>
                <li>
                  <strong>Chrome Android:</strong> Thử chọn ảnh gốc trong máy, ảnh tải qua Zalo, và
                  ảnh chụp màn hình để kiểm tra tỉ lệ ảnh giữ tọa độ.
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label
              htmlFor={inputId}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-xs font-semibold text-[var(--on-accent)] hover:opacity-95"
            >
              <FileImage className="h-4 w-4" />
              {testing ? "Đang đọc metadata…" : "Chọn nhiều ảnh để kiểm tra"}
            </label>
            <input
              id={inputId}
              name="gpsTestFiles"
              type="file"
              accept="image/*,.heic,.heif"
              multiple
              onChange={(e) => void handleFilesChange(e.target.files)}
              className="sr-only"
            />

            {rows.length > 0 && (
              <>
                <span className="rounded-full border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-1.5 text-xs font-semibold tabular-nums">
                  {gpsCount}/{rows.length} ảnh có GPS
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyReport()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--paper-muted)]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--accent-pine)]" />
                      Đã sao chép bảng
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Sao chép kết quả dạng bảng
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </section>

        {rows.length > 0 && (
          <section className="overflow-x-auto rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)]">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--line-soft)] bg-[var(--paper-muted)] text-[var(--ink-secondary)]">
                  <th className="px-3.5 py-2.5 font-semibold">Tên ảnh</th>
                  <th className="px-3.5 py-2.5 font-semibold">Loại</th>
                  <th className="px-3.5 py-2.5 font-semibold">Kích thước</th>
                  <th className="px-3.5 py-2.5 font-semibold">Ngày chụp</th>
                  <th className="px-3.5 py-2.5 font-semibold">Vĩ độ, Kinh độ</th>
                  <th className="px-3.5 py-2.5 font-semibold">Trạng thái đọc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--paper-bg)]">
                    <td className="max-w-[180px] truncate px-3.5 py-2.5 font-medium">
                      {row.name}
                    </td>
                    <td className="px-3.5 py-2.5 text-[var(--ink-muted)]">{row.type}</td>
                    <td className="px-3.5 py-2.5 tabular-nums">{row.sizeText}</td>
                    <td className="px-3.5 py-2.5 tabular-nums">{row.capturedAtText}</td>
                    <td
                      className={`px-3.5 py-2.5 tabular-nums font-medium ${
                        row.hasGps ? "text-[var(--accent-pine)]" : "text-[var(--danger)]"
                      }`}
                    >
                      {row.gpsText}
                    </td>
                    <td
                      className={`px-3.5 py-2.5 ${
                        row.readStatus === "ok"
                          ? "text-[var(--ink-secondary)]"
                          : "text-[var(--danger)]"
                      }`}
                    >
                      {row.note}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  );
}

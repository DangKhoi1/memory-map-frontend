"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Hourglass, Lock, LockOpen, Plus, Trash2 } from "lucide-react";
import { formatDateDDMMYY, toIsoDate } from "@/lib/db";
import { TailwindDatePicker } from "@/components/ui/TailwindDatePicker";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

interface TimeCapsuleItem {
  id: string;
  title: string;
  message: string;
  unlockDateIso: string; // YYYY-MM-DD
  createdAtMs: number;
}

const CAPSULE_KEY = "memory-map-time-capsules";
const CAPSULE_EVENT = "memory-map-capsules-change";
const EMPTY_CAPSULES: TimeCapsuleItem[] = [];
let cachedRaw: string | null = null;
let cachedList: TimeCapsuleItem[] = EMPTY_CAPSULES;

function subscribeCapsules(cb: () => void): () => void {
  window.addEventListener(CAPSULE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CAPSULE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function getCapsulesSnapshot(): TimeCapsuleItem[] {
  try {
    const raw = window.localStorage.getItem(CAPSULE_KEY);
    if (raw === cachedRaw) return cachedList;
    cachedRaw = raw;
    cachedList = raw ? (JSON.parse(raw) as TimeCapsuleItem[]) : EMPTY_CAPSULES;
    return cachedList;
  } catch {
    return EMPTY_CAPSULES;
  }
}

function saveCapsules(next: TimeCapsuleItem[]) {
  window.localStorage.setItem(CAPSULE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(CAPSULE_EVENT));
}

function getTodayIsoSnapshot(): string {
  return toIsoDate(Date.now());
}

export function TimeCapsuleView() {
  const capsules = useSyncExternalStore(
    subscribeCapsules,
    getCapsulesSnapshot,
    () => EMPTY_CAPSULES
  );
  const todayIso = useSyncExternalStore(
    subscribeCapsules,
    getTodayIsoSnapshot,
    () => ""
  );
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [unlockDateIso, setUnlockDateIso] = useState("2027-01-01");

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !message.trim() || !unlockDateIso) return;
    const item: TimeCapsuleItem = {
      id: `cap-${Date.now()}`,
      title: title.trim(),
      message: message.trim(),
      unlockDateIso,
      createdAtMs: Date.now(),
    };
    saveCapsules([item, ...capsules]);
    setTitle("");
    setMessage("");
  }

  function handleDelete(id: string) {
    saveCapsules(capsules.filter((c) => c.id !== id));
  }

  return (
    <div className="journal-backdrop min-h-dvh text-[var(--ink-primary)]">
      <header className="ios-safe-top sticky top-0 z-[35] border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              href="/explore"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)] sm:h-8 sm:w-8"
              aria-label="Quay lại Khám phá"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold leading-tight">Hộp thời gian (Time Capsule)</h1>
              <p className="hidden text-xs text-[var(--ink-muted)] sm:block">
                Gửi lời nhắn cho chính mình trong tương lai — lưu hoàn toàn trên thiết bị
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4"
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Hourglass className="h-4 w-4 text-[var(--accent-amber)]" />
            Niêm phong lời nhắn mới
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">Tiêu đề</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Gửi mình của năm sau…"
                className="mt-1 h-9 w-full rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 text-sm focus:border-[var(--accent-pine)] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[var(--ink-secondary)]">Ngày mở</label>
              <TailwindDatePicker
                value={unlockDateIso}
                onChange={setUnlockDateIso}
                ariaLabel="Chọn ngày mở hộp thời gian"
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">Lời nhắn</label>
            <textarea
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Điều bạn muốn nhắc bản thân khi mở lại hộp thời gian này…"
              className="mt-1 w-full resize-none rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-2 text-sm focus:border-[var(--accent-pine)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] sm:py-2 sm:text-xs"
            >
              <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              Niêm phong lời nhắn
            </button>
          </div>
        </form>

        <section className="space-y-3">
          {capsules.length === 0 ? (
            <div className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-6 text-center text-xs text-[var(--ink-muted)]">
              Chưa có hộp thời gian nào được lưu trên máy.
            </div>
          ) : (
            capsules.map((cap) => {
              const unlocked = Boolean(todayIso) && cap.unlockDateIso <= todayIso;
              return (
                <article
                  key={cap.id}
                  className="rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {unlocked ? (
                          <LockOpen className="h-4 w-4 shrink-0 text-[var(--accent-pine)]" />
                        ) : (
                          <Lock className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
                        )}
                        <h2 className="truncate text-sm font-bold text-[var(--ink-primary)]">
                          {cap.title}
                        </h2>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                        Gửi ngày {formatDateDDMMYY(cap.createdAtMs)} · Mở ngày{" "}
                        {cap.unlockDateIso.split("-").reverse().join("/")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(cap.id)}
                      aria-label={`Xóa ${cap.title}`}
                      className="cursor-pointer rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {unlocked ? (
                    <p className="mt-3 rounded-xl bg-[var(--accent-pine-bg)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--ink-primary)]">
                      {cap.message}
                    </p>
                  ) : (
                    <p className="mt-3 rounded-xl bg-[var(--paper-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--ink-muted)]">
                      Đang niêm phong — nội dung sẽ tự động mở vào ngày{" "}
                      {cap.unlockDateIso.split("-").reverse().join("/")}.
                    </p>
                  )}
                </article>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}

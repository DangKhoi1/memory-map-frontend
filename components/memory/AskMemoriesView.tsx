"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, MapPin, MessageCircle, Send, Sparkles } from "lucide-react";
import {
  askMyMemories,
  DEFAULT_ASK_SUGGESTIONS,
} from "@/lib/askMemories";
import { formatDateDDMMYY, getTripLibraryData, type MemoryPhoto, type TripRecord } from "@/lib/db";
import type { LibraryPhotoEntry } from "@/lib/memoryViews";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  entries?: LibraryPhotoEntry[];
}

export function AskMemoriesView() {
  const [library, setLibrary] = useState<Array<{ trip: TripRecord; photos: MemoryPhoto[] }>>([]);
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Chào bạn! Hỏi mình bất kỳ điều gì về ký ức đã lưu trên máy (tên địa điểm, tỉnh thành, năm, ghi chú…). Mình chỉ trả lời từ dữ liệu thật của bạn.",
    },
  ]);
  const [activeResults, setActiveResults] = useState<LibraryPhotoEntry[]>([]);
  const msgSeqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const data = await getTripLibraryData();
        if (!cancelled) setLibrary(data);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  function submitQuestion(rawQuestion: string) {
    const q = rawQuestion.trim();
    if (!q) return;
    const res = askMyMemories(q, library);
    msgSeqRef.current += 1;
    const nowId = String(msgSeqRef.current);
    setMessages((prev) => [
      ...prev,
      { id: `u-${nowId}`, role: "user", text: q },
      { id: `a-${nowId}`, role: "assistant", text: res.answer, entries: res.entries },
    ]);
    setActiveResults(res.entries);
    setInput("");
  }

  return (
    <div className="min-h-full text-[var(--ink-primary)]">
      <header className="ios-safe-top sticky top-0 z-[35] border-b border-[var(--line-soft)] bg-[var(--paper-card)] px-4 pb-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/explore"
              aria-label="Quay lại Khám phá"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:bg-[var(--paper-muted)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight sm:text-lg">
                Hỏi đáp ký ức
              </h1>
              <p className="hidden truncate text-xs text-[var(--ink-muted)] sm:block">
                Tra cứu ngay trên máy bạn — không gửi ảnh hay tọa độ ra ngoài
              </p>
            </div>
          </div>
          <span className="hidden shrink-0 items-center gap-1 rounded-full bg-[var(--accent-pine-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-pine)] sm:inline-flex">
            <Sparkles className="h-3 w-3" />
            Local-First
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
        {/* Chat panel */}
        <section className="flex flex-col rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] lg:col-span-7">
          <div className="flex flex-nowrap gap-1.5 overflow-x-auto border-b border-[var(--line-soft)] p-3 sm:flex-wrap">
            {DEFAULT_ASK_SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={!loaded}
                onClick={() => submitQuestion(s)}
                className="shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-pine)] hover:text-[var(--ink-primary)] disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-[58dvh] lg:max-h-[60dvh]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-[var(--accent-pine)] text-[var(--on-accent)]"
                      : "border border-[var(--line-soft)] bg-[var(--paper-bg)] text-[var(--ink-primary)]"
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.entries && msg.entries.length > 0 && (
                    <div className="mt-2.5 grid grid-cols-2 gap-2 lg:hidden">
                      {msg.entries.slice(0, 4).map((item) => {
                        const img = item.photo.thumbnailUrl ?? item.photo.storyUrl;
                        return (
                          <Link
                            key={item.photo.id}
                            href={`/trips/${item.tripId}?focus=${encodeURIComponent(item.photo.id)}`}
                            className="overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[var(--paper-card)]"
                          >
                            {img && (
                              <img
                                src={img}
                                alt={item.photo.placeName || item.photo.fileName}
                                loading="lazy"
                                decoding="async"
                                className="h-20 w-full object-cover"
                              />
                            )}
                            <p className="truncate px-2 py-1.5 text-[11px] font-semibold">
                              {item.photo.placeName || item.tripTitle}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion(input);
            }}
            className="flex items-center gap-2 border-t border-[var(--line-soft)] p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={!loaded}
              placeholder={loaded ? "Hỏi về địa điểm, năm, tỉnh thành…" : "Đang tải dữ liệu…"}
              aria-label="Nhập câu hỏi về ký ức của bạn"
              className="h-10 min-w-0 flex-1 rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] px-3.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-pine)] focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!loaded || !input.trim()}
              aria-label="Gửi câu hỏi"
              className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 text-sm font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Hỏi</span>
            </button>
          </form>
        </section>

        {/* Desktop matched memories panel */}
        <aside className="hidden flex-col rounded-2xl border border-[var(--line-soft)] bg-[var(--paper-card)] p-4 lg:col-span-5 lg:flex">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line-soft)]">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-bold">
              <MessageCircle className="h-4 w-4 text-[var(--accent-pine)]" />
              Ký ức liên quan
            </h2>
            <span className="text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
              {activeResults.length} kết quả
            </span>
          </div>

          {activeResults.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-[var(--ink-muted)]">
              <MapPin className="h-7 w-7 text-[var(--line-soft)]" />
              <p className="mt-2">
                Chọn một câu hỏi gợi ý hoặc nhập từ khóa bên trái để xem ảnh &amp; địa điểm khớp
                tại đây.
              </p>
            </div>
          ) : (
            <div className="mt-3 grid max-h-[60dvh] grid-cols-2 gap-3 overflow-y-auto pr-1">
              {activeResults.map((item) => {
                const img = item.photo.thumbnailUrl ?? item.photo.storyUrl;
                return (
                  <Link
                    key={item.photo.id}
                    href={`/trips/${item.tripId}?focus=${encodeURIComponent(item.photo.id)}`}
                    className="surface-interactive flex flex-col overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[var(--paper-bg)] hover:border-[var(--accent-pine)]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--paper-muted)]">
                      {img ? (
                        <img
                          src={img}
                          alt={item.photo.placeName || item.photo.fileName}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[var(--ink-muted)]">
                          <MapPin className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-xs font-bold text-[var(--ink-primary)]">
                        {item.photo.placeName || item.photo.caption || item.tripTitle}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--ink-muted)] tabular-nums">
                        {Number.isFinite(item.photo.capturedAtMs)
                          ? formatDateDDMMYY(item.photo.capturedAtMs)
                          : item.tripTitle}
                      </p>
                      <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-pine)]">
                        Mở trên bản đồ
                        <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}

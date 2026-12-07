"use client";

import { useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, MapPin, Play } from "lucide-react";
import { Keyboard, Navigation, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

export interface SlicerTripItem {
  id: string;
  title: string;
  dateRange: string;
  slideCount: number;
  locatedCount: number;
  coverUrl: string | null;
}

const SLICE_COUNT = 5;
const SLICE_INDICES = Array.from({ length: SLICE_COUNT }, (_, i) => i);

export function TripSlicerSlider({
  items,
  onSelectTrip,
}: {
  items: SlicerTripItem[];
  onSelectTrip: (tripId: string) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [swiperRef, setSwiperRef] = useState<SwiperInstance | null>(null);

  if (items.length === 0) return null;

  return (
    <div className="relative mx-auto flex w-full max-w-4xl flex-col items-center">
      <div className="relative w-full">
        <Swiper
          modules={[Navigation, Pagination, Keyboard]}
          slidesPerView={1}
          spaceBetween={24}
          speed={750}
          watchSlidesProgress={true}
          keyboard={{ enabled: true }}
          grabCursor={true}
          onSwiper={setSwiperRef}
          onSlideChange={(s) => setActiveIndex(s.activeIndex)}
          onProgress={(swiper) => {
            if (!swiper?.slides) return;
            for (let i = 0; i < swiper.slides.length; i++) {
              const slideEl = swiper.slides[i] as HTMLElement & { progress?: number };
              const progress = slideEl.progress ?? 0;
              const slices = slideEl.querySelectorAll<HTMLElement>("[data-slice-idx]");
              slices.forEach((slice) => {
                const idx = Number(slice.dataset.sliceIdx || 0);
                const dir = idx % 2 === 0 ? 1 : -1;
                const offset = progress * (35 + idx * 14) * dir;
                const scale = 1 + Math.min(0.14, Math.abs(progress) * 0.12);
                slice.style.transform = `translate3d(${offset}%, 0, 0) scale(${scale})`;
                slice.style.opacity = `${Math.max(0.25, 1 - Math.abs(progress) * 0.55)}`;
              });
            }
          }}
          onSetTransition={(swiper, duration) => {
            if (!swiper?.slides) return;
            for (let i = 0; i < swiper.slides.length; i++) {
              const slices = swiper.slides[i].querySelectorAll<HTMLElement>("[data-slice-idx]");
              slices.forEach((slice) => {
                slice.style.transition =
                  duration > 0
                    ? `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${duration}ms ease`
                    : "none";
              });
            }
          }}
          className="w-full overflow-hidden rounded-3xl"
        >
          {items.map((item) => (
            <SwiperSlide key={item.id}>
              <article
                onClick={() => onSelectTrip(item.id)}
                className="group relative h-[360px] w-full cursor-pointer overflow-hidden rounded-2xl border border-white/20 bg-[#07101f]/75 text-white shadow-2xl sm:h-[460px] sm:rounded-3xl md:h-[520px]"
              >
                {/* 5 dải ảnh cắt ngang tạo hiệu ứng Slicer Slider */}
                <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
                  {SLICE_INDICES.map((sliceIdx) => (
                    <div
                      key={sliceIdx}
                      data-slice-idx={sliceIdx}
                      className="absolute left-0 right-0 overflow-hidden will-change-transform"
                      style={{
                        top: `${(sliceIdx * 100) / SLICE_COUNT}%`,
                        height: `${100 / SLICE_COUNT + 0.6}%`,
                      }}
                    >
                      {item.coverUrl ? (
                        <img
                          src={item.coverUrl}
                          alt=""
                          className="h-[500%] w-full max-w-none object-cover"
                          style={{
                            transform: `translateY(-${sliceIdx * 20}%)`,
                          }}
                        />
                      ) : (
                        <div
                          className="h-[500%] w-full bg-gradient-to-br from-[#13293d] via-[#1d5c48] to-[#0b1324]"
                          style={{
                            transform: `translateY(-${sliceIdx * 20}%)`,
                          }}
                        />
                      )}
                    </div>
                  ))}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050a14]/92 via-[#050a14]/30 to-transparent" />
                </div>

                {/* Nội dung thẻ hành trình */}
                <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#07101f]/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-[22px] tabular-nums sm:px-3 sm:text-xs">
                      <Calendar className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                      {item.dateRange}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#07101f]/55 px-2.5 py-1 text-[11px] font-medium backdrop-blur-[22px] tabular-nums sm:px-3 sm:text-xs">
                      <MapPin className="h-3.5 w-3.5 text-emerald-300" />
                      {item.locatedCount} điểm · {item.slideCount} ảnh
                    </span>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0 max-w-xl">
                      <h2 className="truncate text-xl font-bold tracking-tight drop-shadow sm:text-3xl">
                        {item.title}
                      </h2>
                      <p className="mt-1 text-xs text-white/80 sm:text-sm">
                        Lướt ngang để chọn hành trình hoặc bấm để mở trình chiếu 9:16
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTrip(item.id);
                      }}
                      className="inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-amber)] px-5 py-2.5 text-xs font-bold text-[var(--on-accent)] shadow-lg transition-transform hover:scale-[1.03] sm:w-auto"
                    >
                      <Play className="h-4 w-4" />
                      Xem Story
                    </button>
                  </div>
                </div>
              </article>
            </SwiperSlide>
          ))}
        </Swiper>

        {items.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => swiperRef?.slidePrev()}
              disabled={activeIndex === 0}
              aria-label="Hành trình trước"
              className="absolute top-1/2 left-2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-[#07101f]/65 text-white shadow-lg backdrop-blur-[22px] transition hover:bg-[#07101f]/85 disabled:opacity-30 sm:left-3 sm:h-10 sm:w-10"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => swiperRef?.slideNext()}
              disabled={activeIndex === items.length - 1}
              aria-label="Hành trình tiếp theo"
              className="absolute top-1/2 right-2 z-20 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-[#07101f]/65 text-white shadow-lg backdrop-blur-[22px] transition hover:bg-[#07101f]/85 disabled:opacity-30 sm:right-3 sm:h-10 sm:w-10"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Thanh chọn nhanh bên dưới */}
      {items.length > 1 && (
        <div className="mt-4 flex w-full max-w-full items-center justify-start gap-2 overflow-x-auto pb-1 sm:justify-center sm:flex-wrap sm:overflow-visible">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => swiperRef?.slideTo(idx)}
              className={`shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition tabular-nums ${
                idx === activeIndex
                  ? "border-[var(--accent-amber)] bg-[var(--accent-amber)] text-[var(--on-accent)]"
                  : "border-white/15 bg-[#07101f]/50 text-white/75 backdrop-blur-md hover:text-white"
              }`}
            >
              {idx + 1}. {item.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

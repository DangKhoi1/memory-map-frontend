# DESIGN.md — Bản đồ Ký ức

## 1. Hệ thống màu (Tokens)
- Light Mode (`:root`):
  - `--paper-bg`: `#f7f4ee` (nền giấy ấm)
  - `--paper-card`: `#ffffff`
  - `--paper-muted`: `#efeae0`
  - `--paper-glass`: `rgba(255, 255, 255, 0.86)`
  - `--ink-primary`: `#1a1d1f`
  - `--ink-secondary`: `#4c5258`
  - `--ink-muted`: `#747b82`
  - `--accent-pine`: `#1d5c48` (màu hành động chính)
  - `--accent-amber`: `#d97706` (điểm nhấn thời gian/nhật ký)
  - `--danger`: `#b91c1c`
- Dark Mode (`:root[data-theme="dark"]`):
  - `--paper-bg`: `#080e1a`
  - `--paper-card`: `#0f172a`
  - `--paper-glass`: `rgba(15, 23, 42, 0.78)`
  - `--ink-primary`: `#f1f5f9`
  - `--accent-pine`: `#2dd4bf`

## 2. Chữ & Số liệu
- Font hệ thống sạch (`ui-sans-serif, system-ui`), kết hợp `.tabular-nums` cho mọi số đếm, khoảng cách (km), ngày (`dd/mm/yy`), và tọa độ.
- Tối đa 1 `<h1>` mỗi trang.

## 3. Khoảng cách & Bo góc
- Nhịp 4px / 8px.
- Bo góc nhất quán: `rounded-xl` (12px) cho nút/ô nhập, `rounded-2xl` (16px) cho thẻ và dock, `rounded-full` cho pill nổi trên bản đồ.

## 4. Kính mờ & Chuyển động
- Chỉ dùng `backdrop-blur-[22px]` và viền mảnh cho các thanh/dock nổi trên bản đồ hoặc nền ảnh/WebGL; không lạm dụng kính mờ lên toàn bộ thẻ danh sách.
- Mọi chuyển động tuân thủ `@media (prefers-reduced-motion: reduce)`.

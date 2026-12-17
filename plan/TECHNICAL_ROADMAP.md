# TECHNICAL ROADMAP — MEMORY MAP

## 1. Kiến trúc nền tảng (Local-First)

- **Frontend / App**: Next.js (App Router, Turbopack), React 19, TypeScript 5, Tailwind CSS v4.
- **Lưu trữ cục bộ**: Dexie (`IndexedDB` `memory-map-local-db`) cho `trips`, `photos`, `settings`.
- **Bản đồ & Tìm kiếm**: MapLibre GL / Vietmap GL, fallback Esri & Nominatim.
- **Xử lý Media & Metadata**: `exifr` (EXIF/GPS), `lib/gpxMatcher.ts` (GPX), Canvas 2D + `MediaRecorder` (`lib/exportMedia.ts`), Web Audio API (`lib/ambientAudio.ts`).
- **Cloud tùy chọn**: Supabase (`shared_trips`) chỉ phục vụ link chia sẻ hoặc tính năng cần server (không chuyển toàn bộ dữ liệu gốc lên cloud).

---

## 2. Thứ tự triển khai theo Giai đoạn

### Phase 0 — Foundation & Data Safety (2–3 tuần)
1. Xác minh Supabase RLS cho `shared_trips` (đọc công khai theo slug, ngăn sửa/xóa trái phép) và bổ sung cơ chế thu hồi link.
2. Kiểm thử thực tế chia sẻ đa thiết bị & cảnh báo chế độ local. *(Cảnh báo local đã có; cần hoàn thiện RLS & thu hồi link).*
3. Kiểm thử backup/restore JSON với thư viện lớn; cân nhắc nén/chia nhỏ gói backup.
4. Kiểm tra hiệu năng IndexedDB khi lưu nhiều ảnh độ phân giải cao (tách metadata khỏi blob/dataURL nếu cần).
5. Kiểm thử xuất video MP4/WebM trên iOS Safari và Android Chrome; đánh giá `WebCodecs` hoặc `ffmpeg.wasm` nếu `MediaRecorder` không đủ tương thích.
6. Hoàn thiện giải mã HEIC/HEIF trên trình duyệt không hỗ trợ native.
7. Hoàn thiện trạng thái lỗi, offline và hoàn tác (Undo) khi xóa nhầm.

### Phase 1 — Memory Experience (3–4 tuần)
1. **Quick Memory**: Luồng tạo 1 ký ức trong < 2 phút (GPS hiện tại + ảnh + ghi chú + ngày/mục).
2. **Memory Calendar**: Giao diện lịch tháng/năm đọc trực tiếp từ IndexedDB.
3. **Memory Timeline**: Dòng thời gian đọc chung dữ liệu với Map, chuyển đổi mượt giữa Timeline ↔ Map.
4. Cải thiện tìm kiếm & lọc theo năm, tỉnh thành, loại địa điểm; nâng cấp *On This Day*.

### Phase 2 — Place & Personal History (3–4 tuần)
1. **My Places**: Gom cụm địa điểm trùng theo tọa độ/định danh mà không sửa bảng gốc.
2. Thống kê số lần ghé thăm, lần đầu & gần nhất, liên kết các lần quay lại.
3. Nâng cấp *Then & Now* & thống kê 34 tỉnh thành.
4. **Memory Graph v1**: Lớp trực quan hóa liên kết Ngày ↔ Mục ↔ Địa điểm.

### Phase 3 — Deep Memory & Storytelling (3–4 tuần)
1. **Voice Memory**: Ghi âm ≤ 30 giây, kiểm tra codec tương thích Safari/Chrome, lưu IndexedDB & đưa vào JSON backup.
2. **Memory Time Capsule**: Lời nhắn hẹn ngày mở (lưu cục bộ mặc định).
3. **Memory Story AI**: Gợi ý nội dung opt-in từ metadata người dùng chọn, cho phép chỉnh sửa trước khi lưu.
4. Nâng cấp Story & chất lượng xuất video 9:16.

### Phase 4 — Memory Book & Expansion (3–4 tuần)
1. **Memory Book**: Xuất PDF khổ A4/A3 có bản đồ, timeline, ảnh không méo tỷ lệ, xem trước trước khi xuất.
2. Trang tổng kết năm hoàn chỉnh.
3. Nghiên cứu photobook in vật lý và khảo sát nhu cầu chia sẻ nhóm.

---

## 3. Nhận diện thương hiệu & UI System

- **Bảng màu**: Deep Teal `#1F5F5B`, Terracotta `#D9663B`, Warm Cream `#F6EFE3`, Mustard `#E8B04A`, Ink Navy `#2B2A33`.
- **Logo**: *The Connected Destination* (chữ M cách điệu thành đường hành trình + điểm ký ức Terracotta), kiểm tra rõ nét ở `24px`, `32px`, `48px`.
- **Mobile-First**: Thao tác một tay, nút bấm rõ ràng, hỗ trợ PWA (iOS Add to Home Screen & Android).

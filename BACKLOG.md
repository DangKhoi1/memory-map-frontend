# BACKLOG — MEMORY MAP (Ưu tiên P0 → P3)

> Tham chiếu chi tiết tại: [MASTER_PLAN.md](./plan/MASTER_PLAN.md), [PRODUCT_REQUIREMENTS.md](./plan/PRODUCT_REQUIREMENTS.md), [TECHNICAL_ROADMAP.md](./plan/TECHNICAL_ROADMAP.md), [SECURITY_CHECKLIST.md](./plan/SECURITY_CHECKLIST.md), [TEST_PLAN.md](./plan/TEST_PLAN.md).

---

## P0 — Bắt buộc (Phase 0: Foundation & Data Safety)
- [ ] Cấu hình Supabase thật (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) và bật **RLS** cho bảng `shared_trips` (ngăn người lạ sửa/xóa).
- [ ] Bổ sung cơ chế **thu hồi / xóa link chia sẻ** đã tạo.
- [ ] Kiểm thử thực tế mở link `/share/[slug]` trên máy lạ (10/10 lần trên ≥ 5 máy).
- [ ] Kiểm thử xuất và phát video 9:16 (MP4/WebM) trên iPhone & Android, thử đăng lên Facebook & Zalo (bổ sung `WebCodecs` hoặc `ffmpeg.wasm` nếu cần).
- [ ] Giới hạn khóa Vietmap theo tên miền trên cổng quản lý Vietmap.
- [ ] Kiểm thử Backup/Restore JSON với thư viện lớn; bổ sung nén/chia nhỏ gói backup và schema version.
- [ ] Bổ sung xử lý giải mã HEIC/HEIF dự phòng cho trình duyệt không hỗ trợ native.
- [ ] Hoàn thiện trạng thái offline, lỗi và tính năng **Hoàn tác (Undo)** khi xóa nhầm điểm/chuyến.
- [x] Cảnh báo rõ khi link chia sẻ chỉ lưu cục bộ (`ShareExportPanel.tsx`).
- [x] Thanh dung lượng `navigator.storage.estimate()`, cảnh báo > 70% và nhắc sao lưu mỗi 30 ngày (`SettingsView.tsx`).
- [x] Ghi rõ "Quãng đường (ước tính)" theo đường chim bay.

## P1 — Giá trị cốt lõi (Phase 1: Memory Experience)
- [ ] **Quick Memory**: Tạo ký ức nhanh trong < 2 phút (1 nút lấy GPS hiện tại + ảnh + ghi chú + ngày/mục).
- [ ] **Memory Calendar**: Lịch theo tháng/năm đánh dấu ngày có ký ức, bấm để xem và nhảy tới Map/Timeline.
- [ ] **Memory Timeline**: Dòng thời gian theo ngày/chuyến đi, liên kết trực tiếp với Memory Map.
- [ ] Mở rộng tìm kiếm & lọc theo năm, tỉnh thành, loại địa điểm; chỉnh sửa hàng loạt nhiều ảnh.
- [ ] Thêm E2E test (Playwright) cho các luồng quan trọng.
- [x] **GPX Matcher**: Nhập `.gpx` so khớp giờ chụp kèm chỉnh độ lệch & sai số (`lib/gpxMatcher.ts`, `TripFixView.tsx`).

## P2 — Tăng trải nghiệm (Phase 2 & 3: Place & Deep Memory)
- [ ] **My Places**: Tổng hợp địa điểm từng đến (số lần ghé, lần đầu/gần nhất, ảnh xưa & nay, thống kê theo tỉnh) mà không phá quy tắc nối tuyến theo mục.
- [ ] **Voice Memory**: Ghi âm ≤ 30 giây gắn vào điểm ký ức, tương thích Safari & Chrome, lưu IndexedDB + đưa vào JSON backup, phát trong Story.
- [ ] **Memory Time Capsule**: Hộp thời gian lưu lời nhắn hẹn ngày mở (lưu cục bộ mặc định).
- [ ] Dữ liệu ranh giới tỉnh GeoJSON chính thức sau sáp nhập 2025 cho `lib/provinces.ts`.
- [ ] Nhạc nền bản quyền mở (`.mp3`) bổ sung cho `lib/ambientAudio.ts`.

## P3 — Khác biệt hóa (Phase 3 & 4: AI, Book & Expansion)
- [ ] **Memory Graph**: Lớp khám phá quan hệ Ngày ↔ Mục ↔ Địa điểm (không thay thế cấu trúc 3 cấp).
- [ ] **Memory Story AI**: Gợi ý nội dung kể chuyện từ dữ liệu người dùng chọn (opt-in, sửa trước khi lưu, có tùy chọn không gửi ảnh gốc).
- [ ] **Memory Book**: Xuất PDF khổ A4/A3 có bản đồ, timeline, ảnh chọn lọc và chú thích.
- [ ] Nghiên cứu photobook in vật lý & chia sẻ album nhóm (chỉ triển khai sau khi Phase 0–2 vững và có phản hồi người dùng).

# BACKLOG.md — Các hạng mục chờ bổ sung / sau Giai đoạn 4

## Cần thông tin / tài nguyên từ chủ dự án
1. **Supabase Share Link & Open Graph (`/share/[slug]`):**
   - Cần `NEXT_PUBLIC_SUPABASE_URL` và `NEXT_PUBLIC_SUPABASE_ANON_KEY` (và cấu hình Postgres + Storage + Auth + Row Level Security) để kích hoạt tạo link chia sẻ thật qua `ShareStorageProvider` (`lib/shareStorage.ts`).
2. **Dữ liệu ranh giới tỉnh GeoJSON chính thức sau sáp nhập 2025:**
   - Hiện `lib/provinces.ts` dùng bảng tra cứu tĩnh cục bộ; cần file GeoJSON đã kiểm tra giấy phép nếu muốn kiểm tra đa giác (point-in-polygon) chính xác tuyệt đối theo ranh giới hành chính.
3. **Nhạc nền bản quyền mở (`.mp3`):**
   - Hiện `lib/ambientAudio.ts` tổng hợp âm thanh bằng Web Audio API; có thể bổ sung danh sách file `.mp3` vào `public/audio/` khi có file nhạc.
4. **Geocoding tìm địa điểm theo tên (API):**
   - Có thể gắn khóa MapTiler Geocoding vào `.env.local` để tìm địa điểm trực tuyến khi ảnh thiếu GPS.

## Ý tưởng sau Giai đoạn 4
- Bản đồ tô màu các tỉnh Việt Nam đã đi qua.
- Nhắc kỷ niệm "Ngày này năm xưa".
- Album chung cho cặp đôi và gia đình.
- Đóng gói ứng dụng native bằng Capacitor hoặc Tauri để đọc trực tiếp thư viện ảnh iOS/Android không mất EXIF GPS.

# Bản đồ Ký ức Cá nhân — Kế hoạch 10 Tuần (Next.js App Router)

> **Mục tiêu:** Sau 10 tuần làm bán thời gian (10–15 giờ/tuần, 1 người), ra mắt web app (PWA) mobile-first biến ảnh trong điện thoại thành hành trình bản đồ kể chuyện được và xuất được video dọc `9:16` để chia sẻ.

## Tiêu chí thành công
- **Tuần 3:** 5/5 người dùng thử tự tạo được hành trình đầu tiên trong **< 2 phút**.
- **Tuần 10:** Ít nhất **12/20 người** muốn gửi kết quả cho người khác.

---

## Nguyên tắc sản phẩm
1. **Riêng tư trước:** Ảnh gốc xử lý hoàn toàn trên máy người dùng (Client Components + Web Worker + IndexedDB), không tải ảnh gốc lên máy chủ.
2. **Tự động trước, chỉnh tay sau:** Tự đọc GPS/ngày chụp, chia chuyến, lọc ảnh trùng, gắn tên tỉnh; người dùng chỉ chỉnh ngoại lệ.
3. **Điện thoại trước (Mobile-first):** Mọi màn hình thiết kế cho thao tác một tay trên điện thoại; máy tính tính sau.
4. **Không ép đăng ký:** Dùng ngay không cần tài khoản; chỉ dùng backend từ Tuần 8 khi tạo link chia sẻ.
5. **Tối giản bản đầu:** Không 3D, không mạng xã hội, không nhận diện khuôn mặt.

---

## Kiến trúc công nghệ
| Thành phần | Công nghệ chọn | Ghi chú |
| :--- | :--- | :--- |
| **Framework & UI** | Next.js (App Router) + TypeScript + Tailwind CSS v4 | Phần lõi chạy Client (`"use client"`); trang share `/share/[id]` render OG preview đẹp cho Zalo/FB |
| **Đọc ảnh & EXIF** | Web Worker + `exifr` + `createImageBitmap` | Chỉ đọc header EXIF (~vài chục KB), xử lý theo lô 5–10 ảnh |
| **Lưu trữ tại máy** | IndexedDB (`Dexie.js`) | Chỉ lưu thumbnail (~200px) & story (~1080px), không lưu ảnh gốc |
| **Bản đồ** | MapLibre GL + MapTiler / PMTiles | Hiệu ứng bay mượt, tránh phụ thuộc OpenStreetMap tile trực tiếp |
| **Tên tỉnh VN (2025)** | GeoJSON đã đơn giản hóa (< 500 KB) nhúng trong app | Tra cứu offline tại máy, hiện cả **tên mới (tên cũ)** |
| **Xuất video 9:16** | `WebCodecs` + `mp4-muxer` (hoặc chế độ quay màn hình sạch dự phòng) | Nhanh hơn thời gian thực, xuất MP4 nhẹ RAM |
| **Chia sẻ link (Tuần 8+)** | Next.js Route Handlers + Supabase (Postgres + Storage -> mở rộng sang Cloudflare R2) | Chỉ tải lên ảnh thu nhỏ đã chọn & tọa độ đã làm mờ 1 km quanh nhà |

---

## Lộ trình 5 giai đoạn (Cổng kiểm soát Go / No-Go)

### Giai đoạn 1: Kiểm tra kỹ thuật sống còn (Tuần 1)
- [x] Khởi tạo dự án Next.js App Router + Tailwind CSS v4 + trang test EXIF/GPS
- [ ] Gom ~50 ảnh test (iPhone HEIC/JPG, Android JPG, ảnh Zalo, ảnh chụp màn hình)
- [ ] Test trên ít nhất 2 iPhone (Safari) và 2 Android (Chrome)
- [ ] **Go / No-Go:** Chốt xem cách chọn ảnh nào giữ được GPS trên iOS Safari. Nếu iOS ép thao tác quá rườm rà -> cân nhắc bọc Capacitor hoặc chuyển trọng tâm sang gắn vị trí 1 chạm theo ngày.

### Giai đoạn 2: Bản dùng được đầu tiên (Tuần 2–3)
- [ ] Pipeline Web Worker đọc EXIF + nén 2 cỡ ảnh + lưu IndexedDB (Dexie)
- [ ] Bản đồ MapLibre GL + điểm ảnh + đường nối theo thời gian + thanh trượt dòng thời gian
- [ ] Màn hình "Ảnh chưa có vị trí": chạm chọn 1 điểm trên bản đồ, áp dụng cho cả ngày
- [ ] **Test lần 1 (cuối Tuần 3):** 5 người quen tự tạo hành trình bằng ảnh thật (**Mục tiêu: < 2 phút**)

### Giai đoạn 3: Tự động hóa thông minh (Tuần 4–5)
- [ ] Đoán vị trí nhà + tự tách ảnh thành các chuyến đi
- [ ] Gom cụm theo điểm dừng + lọc ảnh gần trùng (timestamp + dHash), giữ 1–3 ảnh đại diện
- [ ] Gắn tên tỉnh mới & tên tỉnh cũ (GeoJSON sáp nhập 2025)
- [ ] **Mục tiêu:** Với 300 ảnh, người dùng chỉnh tay **< 10 chỗ**

### Giai đoạn 4: Kể chuyện & Thử nghiệm xuất video sớm (Tuần 6–7)
- [ ] Chế độ Play: bản đồ `flyTo` qua từng điểm, hiện ảnh, tên tỉnh, chú thích
- [ ] Gom thành chương, ảnh bìa, tiêu đề, nhạc nền không bản quyền
- [ ] **Mini-spike đầu Tuần 6:** Thử nghiệm xuất MP4 `9:16` trên iPhone thật; chuẩn bị sẵn chế độ "Phát toàn màn hình 9:16 sạch" làm dự phòng

### Giai đoạn 5: Chia sẻ & Thử nghiệm rộng (Tuần 8–10)
- [ ] Hoàn thiện xuất video dọc `9:16` (30–60s, 720p)
- [ ] Trang `/share/[id]` render sẵn thẻ `og:image`, `og:title` cho Zalo/FB; mặc định làm mờ bán kính 1 km quanh nhà
- [ ] Ảnh tổng kết (Share card) kèm SVG bản đồ tô màu tỉnh đã đi
- [ ] Nút Sao lưu / Khôi phục ra file
- [ ] **Test lần 2 (Tuần 10):** 20 người dùng thật (**Mục tiêu: ≥ 12/20 muốn chia sẻ**) & ra mắt trong các nhóm du lịch/cặp đôi

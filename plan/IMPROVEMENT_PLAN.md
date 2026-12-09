# Kế hoạch Cải thiện & Phát triển Tính năng — Bản đồ Ký ức

> Ngày lập: 09/12/2026  
> Cơ sở rà soát: toàn bộ mã nguồn `app/`, `components/`, `lib/`, `tests/` và `BACKLOG.md`.

---

## Tổng quan hiện trạng

- **Điểm mạnh đã hoàn thiện:**
  - Kiến trúc local-first mượt mà với Dexie/IndexedDB (`lib/db.ts`), xử lý EXIF + nén ảnh 1920px tại máy (`lib/exifReader.ts`).
  - Workspace bản đồ (`MemoryWorkspace.tsx` + `JourneyMap.tsx`) hỗ trợ phân cấp 3 lớp (Ngày → Mục → Điểm), kéo thả mục con qua mục chính, giữ mục trống, chỉnh ngày/giờ, sắp xếp thời gian, tìm kiếm địa điểm (VietMap API v4 + fallback Nominatim), xem chi tiết + zoom/pan + tải ảnh.
  - Trang Kể chuyện (`TripStoryView.tsx` + `StoryPlayer.tsx`) chia mốc ngày kéo ngang + thẻ mục Swiper, hiển thị trọn khung hình gốc (`object-contain` + nền mờ), tách chế độ xem từng mục và xem tổng hợp.
  - Responsive đã tối ưu cho iPhone 14/Pro/Max (chặn auto-zoom `< 16px`, safe-area, PWA manifest + logo).
- **Điểm cần cải thiện chính:**
  - Chưa có sao lưu toàn bộ thư viện & cảnh báo dung lượng trình duyệt khi lưu cục bộ.
  - Hai file trung tâm quá lớn (`MemoryWorkspace.tsx` ~1.800 dòng, `JourneyMap.tsx` ~1.379 dòng), khó bảo trì lâu dài.
  - Ảnh trong `galleryUrls` mới chỉ thêm được, chưa xóa lẻ từng ảnh hoặc chọn ảnh bìa; lưu Base64 tốn thêm ~33% dung lượng so với `Blob`.
  - Độ phủ test còn mỏng (mới có 5 unit test trong `tests/tripAutomation.test.ts`).

---

## Lộ trình đề xuất theo mức ưu tiên

### Giai đoạn 1 — An toàn dữ liệu & Trải nghiệm cốt lõi (Ưu tiên cao)

1. **Sao lưu & Khôi phục toàn bộ thư viện (Full Backup):**
   - Hiện `exportTripBackupPayload` / `importTripBackupPayload` (`lib/db.ts`, `ShareExportPanel.tsx`) mới sao lưu từng chuyến đi lẻ.
   - Bổ sung nút **Xuất toàn bộ dữ liệu (.json)** và **Khôi phục từ file** ngay trong `SettingsView.tsx` và `TripsLibrary.tsx`, kèm nhắc nhẹ nếu người dùng có chuyến đi chưa sao lưu.
2. **Hiển thị dung lượng & xin quyền lưu trữ bền vững (`StorageManager`):**
   - Dùng `navigator.storage.estimate()` hiển thị dung lượng IndexedDB đã dùng ngay trong `SettingsView.tsx`.
   - Gọi `navigator.storage.persist()` để hạn chế trình duyệt (đặc biệt Safari/iOS) tự dọn dữ liệu khi bộ nhớ thiết bị thấp.
3. **Quản lý ảnh lẻ trong 1 điểm:**
   - Trong hộp thoại xem chi tiết ảnh (`JourneyMap.tsx`), bổ sung nút **Xóa ảnh này** (khi điểm có nhiều ảnh trong `galleryUrls`) và **Đặt làm ảnh đại diện** cho điểm.

---

### Giai đoạn 2 — Tái cấu trúc mã nguồn & Tối ưu hiệu năng (Code Health)

1. **Chia nhỏ `MemoryWorkspace.tsx` (1.800 dòng) & `JourneyMap.tsx` (1.379 dòng):**
   - Tách `MemoryWorkspace.tsx` thành: `WorkspaceHeader.tsx`, `WorkspaceSidebar.tsx` (cây 3 cấp + kéo thả), `DateTimeEditModal.tsx`, `MapTimelineBar.tsx`.
   - Tách `JourneyMap.tsx` thành: `PhotoDetailModal.tsx` (zoom/pan/pinch/download/xóa ảnh lẻ), `AnchoredPhotoCard.tsx`, `MapSearchBar.tsx`.
2. **Giảm ~25–35% dung lượng lưu ảnh:**
   - Hỗ trợ nén sang `image/webp` (nếu trình duyệt hỗ trợ, fallback JPEG) trong `lib/exifReader.ts` và cân nhắc lưu `Blob` thay vì chuỗi Base64 Data URL để nhẹ RAM & IndexedDB hơn trên điện thoại.
3. **Dọn dẹp route thử nghiệm:**
   - Kiểm tra `app/brine/page.tsx` (696 dòng) và `app/gps-test/page.tsx` (265 dòng): chuyển vào nhánh dev/ẩn hoặc xóa nếu không còn phục vụ sản phẩm chính.

---

### Giai đoạn 3 — Tính năng mới giá trị cao

1. **Xuất Video 9:16 đồng bộ khung hình gốc (`lib/exportMedia.ts`):**
   - Cập nhật canvas xuất video/ảnh tổng kết dùng `object-contain` + nền mờ (giống `StoryPlayer.tsx`) để ảnh ngang/vuông không bị cắt mất người khi xuất file MP4/WebM.
   - Cho phép chọn xuất riêng từng **Mục** hoặc **Toàn bộ hành trình**.
2. **Lọc & Tìm kiếm ngay trong danh sách Workspace:**
   - Thêm ô lọc nhanh theo **tên địa điểm / chú thích** và chip lọc theo **phân loại** (`Du lịch`, `Ăn uống`, `Kỷ niệm`, `Nhà & Quen thuộc`).
3. **Bản đồ tô màu tỉnh thành Việt Nam đã đi qua:**
   - Nâng cấp `lib/provinces.ts` với GeoJSON ranh giới chính xác sau sáp nhập 2025 để hiển thị bản đồ check-in các tỉnh đã đặt chân tới ngay trong `TripsLibrary.tsx`.
4. **Đồng bộ & Chia sẻ Cloud (tùy chọn khi sẵn sàng hạ tầng):**
   - Kết nối `ShareStorageProvider` (`lib/shareStorage.ts`) với **Supabase** (tạo link `/share/[slug]` có Open Graph xem được trên Zalo/Messenger) hoặc **Google Drive `appDataFolder`** để sao lưu tự động không tốn chi phí server.

---

### Giai đoạn 4 — Kiểm thử tự động (Testing)

- Mở rộng `tests/` phủ các hàm lõi mới bổ sung:
  - `expandPhotosToStorySlides`, `updateGroupDateTime`, `sortTripPhotosByTime` (`lib/db.ts`).
  - `prepareShareablePhotos` (`lib/shareStorage.ts`).
  - `searchPlaceSuggestions` / fallback Nominatim (`lib/vietmapSearch.ts`).

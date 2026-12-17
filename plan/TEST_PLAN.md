# TEST PLAN — MEMORY MAP

## 1. Unit & Integration Tests (`tests/`)

### Đã có (`npm run test` — 11/11 đạt)
- `tests/dbAndShare.test.ts`: `expandPhotosToStorySlides`, `prepareShareablePhotos` (ẩn tọa độ quanh nhà), format ngày/nhóm, `getCaptionSuggestions`, `describeWmoWeatherCode`.
- `tests/tripAutomation.test.ts`: `haversineDistanceKm`, `detectHomeLocation`, `isNearHome`, `runJourneyAutomation`, `lookupVietnamProvince`.
- `tests/gpxMatcher.test.ts`: `parseGpxTrackPoints`, `matchPhotosWithGpxTrack` (nội suy tọa độ, bù độ lệch giờ, giới hạn sai số).

### Cần bổ sung
- [ ] Kiểm tra IndexedDB CRUD & Backup/Restore với thư viện mẫu lớn.
- [ ] Kiểm tra quy tắc không nối nhầm tuyến giữa 2 mục khác nhau trên cùng ngày.
- [ ] Kiểm tra `Memory Calendar` & `Memory Timeline` khi triển khai Phase 1.
- [ ] Kiểm tra `My Places` không tạo bản ghi trùng khi tổng hợp lượt ghé thăm (Phase 2).

## 2. E2E & Tương thích Thiết bị thật

| Luồng | Tiêu chí đạt | Môi trường kiểm thử |
|---|---|---|
| **Tạo hành trình & Quick Memory** | Tạo ký ức đầu tiên **< 2 phút**, lưu & mở lại thành công | Safari iOS, Chrome Android, Desktop |
| **Nhập ảnh & Đọc EXIF / HEIC** | Đọc đúng ngày chụp & GPS; ảnh HEIC hiển thị rõ không lỗi | iPhone (HEIC), Android |
| **Gắn GPS & GPX** | Khớp ≥ 70% ảnh thiếu GPS với file GPX mẫu (đối chiếu 30 ảnh) | Desktop & Mobile |
| **Xuất Video 9:16 (MP4/WebM)** | Xuất thành công, phát được trên iOS/Android, đăng được lên Facebook & Zalo | iPhone, Android |
| **Link chia sẻ `/share/[slug]`** | Mở được **10/10** lần trên ít nhất 5 máy lạ; người lạ không sửa/xóa được | 5 thiết bị khác nhau |
| **Backup & Restore JSON** | Xuất & khôi phục lại toàn bộ ảnh, ngày, mục, chú thích nguyên vẹn | Desktop & Mobile |
| **Offline & Trạng thái lỗi** | Thông báo rõ khi mất mạng, quá dung lượng hoặc lỗi API | Chế độ máy bay |

## 3. Kiểm thử Người dùng thật (User Testing)

- **Đợt 1 (Cuối Phase 0 — 5 người)**: Quan sát tạo ký ức bằng ảnh thật (không hướng dẫn), bấm giờ đến ký ức đầu tiên (< 2 phút), kiểm tra mở link chia sẻ & phát video.
- **Đợt 2 (Cuối Phase 1 — 20 người)**: Theo dõi tỷ lệ quay lại trong 7 ngày (mục tiêu ≥ 5/20), đánh giá *On This Day*, *Quick Memory*, *Memory Calendar*.
- **Đợt 3 (Phase 2+)**: Thu thập phản hồi về *Timeline*, *My Places*; chỉ mở rộng các tính năng được đánh giá cao nhất.

### Chỉ số theo dõi (Opt-in, không thu ảnh/tọa độ cá nhân)
- Time to First Memory (< 2 phút)
- Memory Creation Success Rate
- Backup/Restore Success Rate
- Share Link Open Success Rate
- Story Export Success Rate
- GPX Matching Accuracy
- 7-Day & 30-Day Return Rate

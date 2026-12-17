# SECURITY, BACKUP & PRIVACY CHECKLIST — MEMORY MAP

## 1. An toàn dữ liệu & Chia sẻ (P0)

- [ ] **Supabase Row Level Security (RLS)**:
  - Bật RLS trên bảng `shared_trips`.
  - Chỉ cho phép `SELECT` công khai theo `slug`; không cho phép người lạ `UPDATE` hoặc `DELETE` bản ghi chia sẻ của người khác.
  - Kiểm tra thực tế bằng `anonKey` trên máy lạ (thử sửa/xóa bản ghi).
- [ ] **Thu hồi & quản lý link chia sẻ**:
  - Cung cấp nút thu hồi/xóa link chia sẻ đã tạo và danh sách các link đã chia sẻ trong Cài đặt.
- [x] **Cảnh báo chia sẻ cục bộ**:
  - Khi chưa cấu hình Supabase, hiển thị rõ trong UI rằng link chỉ mở được trên máy hiện tại. *(Đã có trong `ShareExportPanel.tsx`.)*
- [x] **Ẩn vị trí nhạy cảm & Xóa EXIF khi chia sẻ**:
  - `prepareShareablePhotos` loại bỏ thông tin `camera`, `fileName` gốc và ẩn tọa độ gần nhà khi bật `privacyBlurEnabled`.

## 2. API Key & Client Bundle

- [ ] **Giới hạn khóa Vietmap theo tên miền** (Domain restriction) trong trang quản trị Vietmap để tránh lạm dụng `NEXT_PUBLIC_VIETMAP_API_KEY` / `NEXT_PUBLIC_VIETMAP_SERVICES_KEY`.
- [x] **Không lưu khóa bí mật (`service_role` / private secret)** trong code client.

## 3. Backup, Restore & Dung lượng thiết bị

- [x] **Theo dõi dung lượng (`navigator.storage.estimate`)** kèm thanh tiến trình và cảnh báo khi > 70% (`SettingsView.tsx`).
- [x] **Nhắc sao lưu định kỳ mỗi 30 ngày** (`memory-map-last-backup-ms`).
- [x] **Yêu cầu lưu trữ bền vững** (`navigator.storage.persist()`).
- [ ] **Kiểm thử Backup & Restore với dữ liệu lớn** (hàng trăm đến hàng nghìn ảnh), bổ sung nén hoặc chia nhỏ file khi thư viện lớn.
- [ ] **Kiểm tra tính toàn vẹn dữ liệu** sau khi restore và bổ sung schema version cho backup JSON.

## 4. Nguyên tắc Quyền riêng tư cho Tính năng mới

- **Time Capsule**: Mặc định lưu cục bộ trên máy; không tự công khai hoặc đồng bộ server khi chưa bật.
- **Memory Story AI**: Chỉ gửi nội dung/metadata được người dùng chủ động chọn; có tùy chọn **không gửi ảnh gốc** lên dịch vụ AI.
- **Analytics (nếu triển khai)**: Chỉ thu thập khi có sự đồng ý, tuyệt đối không thu thập ảnh hoặc tọa độ cá nhân.

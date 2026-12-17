# PRODUCT REQUIREMENTS — MEMORY MAP

## 1. Cấu trúc sản phẩm mục tiêu (7 khu vực)

1. **Home / Trips (`/`, `/trips`)**: Thư viện hành trình, *On This Day*, *Recently Added*, *Memory Calendar* (P1), *Year Recap*, *Quick Memory* (P1), thống kê tổng quan.
2. **Trips (`/trips`)**: Tạo, sửa, xóa, nhân bản hành trình; ảnh bìa mặc định/tùy chỉnh; tìm kiếm, sắp xếp, lọc; xuất và chia sẻ.
3. **Memory Map (`/trips/[id]`)**: Bản đồ tương tác 3 cấp (`Ngày → Mục → Điểm`), chỉ nối tuyến trong cùng nhóm ký ức, màu marker theo phân loại, ẩn vị trí nhạy cảm, so sánh *Then & Now*.
4. **Timeline (P1)**: Xem ký ức theo trình tự thời gian (ngày/chuyến đi), kết hợp ảnh, ghi chú, địa điểm, âm thanh; chuyển đổi qua lại trực tiếp với Map.
5. **Story (`/story`, `/trips/[id]/story`)**: Trình chiếu ký ức, nhạc nền ambient, ghi âm (P2), chú thích, hiệu ứng chuyển cảnh, xuất PNG & video dọc 9:16.
6. **My Places (P2)**: Tổng hợp các địa điểm từng ghé thăm (số lần quay lại, lần đầu/gần nhất, ảnh xưa & nay, thống kê theo 34 tỉnh thành).
7. **Settings (`/settings`)**: Theme Light/Dark, ngôn ngữ, quyền riêng tư (làm mờ quanh nhà), cấu hình bản đồ mặc định, quản lý dung lượng, Backup & Restore JSON, quản lý chia sẻ, hướng dẫn sử dụng.

---

## 2. Yêu cầu chi tiết các tính năng mới (P1 – P3)

### P1 — Quick Memory (Lưu ký ức nhanh)
- **Mục tiêu**: Người dùng mới tạo được ký ức đầu tiên trong **dưới 2 phút**.
- **Luồng**: Nhấn nút tạo nhanh → Lấy GPS hiện tại hoặc chọn vị trí → Chụp/chọn ảnh → Viết ghi chú ngắn → Chọn ngày & mục → Lưu.

### P1 — Memory Calendar (Lịch ký ức)
- **Chức năng**: Lịch theo tháng/năm, đánh dấu ngày có ký ức theo mật độ, bấm vào ngày để xem các mục của ngày đó, xem lại ngày này các năm trước, điều hướng sang Map/Timeline.
- **Tiêu chí**: Không tạo bản ghi trùng khi chuyển chế độ; tải mượt với thư viện lớn.

### P1 — Memory Timeline (Dòng thời gian)
- **Chức năng**: Hiển thị ký ức theo ngày hoặc theo chuyến đi (ảnh, ghi chú, địa điểm, âm thanh), lọc theo khoảng thời gian, mở thẳng điểm tương ứng trên Memory Map.

### P2 — My Places (Những nơi từng đến)
- **Chức năng**: Gom nhóm địa điểm theo tọa độ hoặc định danh; đếm số lần ghé thăm; xem lần đầu & gần nhất; so sánh ảnh qua các lần quay lại; thống kê theo tỉnh thành.
- **Ràng buộc**: Là lớp tổng hợp đọc từ dữ liệu gốc, không làm thay đổi quy tắc nối tuyến theo nhóm ký ức.

### P2 — Memory Time Capsule (Hộp thời gian)
- **Chức năng**: Chọn ký ức → viết lời nhắn → đặt ngày mở → hiển thị trạng thái đang chờ → mở khi đến hạn.
- **Ràng buộc**: Lưu cục bộ trên thiết bị, không tự công khai hoặc gửi lên server khi chưa bật đồng bộ.

### P2 — Voice Memory (Ghi âm gắn điểm)
- **Chức năng**: Ghi âm ngắn (tối đa 30 giây) gắn vào điểm ký ức, lưu IndexedDB, đưa vào JSON backup và thanh dung lượng, phát lại trong Story. Tương thích cả Safari iOS và Chrome Android.

### P3 — Memory Story AI (AI kể chuyện)
- **Chức năng**: Từ ảnh, ngày, địa điểm và ghi chú người dùng chọn, gợi ý đoạn kể chuyện theo phong cách nhật ký / du ký / hồi tưởng; cho phép sửa trước khi lưu vào Story.
- **Ràng buộc**: Chỉ dùng dữ liệu người dùng chọn; không tự bịa tên người/sự kiện; có tùy chọn không gửi ảnh gốc lên dịch vụ AI.

### P3 — Memory Book (Sách ký ức)
- **Chức năng**: Chọn chuyến đi hoặc năm → chọn ảnh/câu chuyện → chọn bố cục → xuất PDF khổ A4/A3 gồm bản đồ, timeline, ảnh và chú thích.

### P3 — Memory Graph (Đồ thị ký ức)
- **Chức năng**: Lớp khám phá quan hệ giữa Ngày, Mục và Địa điểm xuất hiện lặp lại qua nhiều chuyến đi mà không thay thế cấu trúc dữ liệu 3 cấp.

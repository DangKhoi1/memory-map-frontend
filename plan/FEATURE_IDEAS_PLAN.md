# Kế hoạch Tính năng Mới & Chuẩn Thực tế từ Các App Tương tự

> Ngày lập: 09/12/2026  
> Tham chiếu: Polarsteps, FindPenguins, Apple Journal, Day One, Relive, Strava, Fog of World, Google Photos Map.  
> Nguyên tắc giữ vững: Ưu tiên chạy cục bộ (local-first), không phát sinh chi phí server bắt buộc, thân thiện trên iPhone & máy tính.

---

## Phần A — Các tính năng thực tế đã chứng minh ở các app tương tự

### 1. Tua lại tuyến đường động trên bản đồ (kiểu Relive / Polarsteps)
- **Giá trị:** Thay vì chỉ vẽ đường thẳng tĩnh, bấm **Phát hành trình trên bản đồ** sẽ có chấm sáng/icon phương tiện chạy dọc theo tuyến đường qua từng điểm, tự động zoom theo chặng và bật ảnh thu nhỏ tại mỗi điểm dừng.
- **Khả thi:** Dùng ngay MapLibre GL hiện có (`requestAnimationFrame` nội suy tọa độ dọc `LineString`).

### 2. Tự động nhận diện phương tiện theo vận tốc chặng (kiểu Polarsteps)
- **Giá trị:** Tính khoảng cách & chênh lệch thời gian giữa 2 điểm liên tiếp:
  - `< 6 km/h`: Đi bộ (nét chấm nhỏ).
  - `6 – 120 km/h`: Xe máy / Ô tô (nét liền).
  - `> 250 km/h` hoặc `> 350 km`: Máy bay (đường cong cung tròn nét đứt).

### 3. Nhật ký ngữ cảnh tự động — Thời tiết hôm đó (kiểu Apple Journal / Day One)
- **Giá trị:** Với mỗi điểm có tọa độ + ngày chụp, tự lấy thời tiết lịch sử của đúng ngày/giờ đó (ví dụ: *"27°C · Nắng nhẹ"* hoặc *"22°C · Mưa rào"*).
- **Khả thi:** Dùng **Open-Meteo Archive API** (miễn phí, không cần API key, hỗ trợ CORS trực tiếp từ trình duyệt).

### 4. Bản đồ nhiệt & Sương mù khám phá (kiểu Fog of World / Google Photos)
- **Giá trị:** Bật chế độ **Sương mù / Heatmap** trên bản đồ để thấy rõ các khu vực/con đường bạn từng đặt chân tới và chụp ảnh nhiều nhất.
- **Khả thi:** GeoJSON `heatmap` layer có sẵn trong MapLibre GL.

### 5. Xuất Postcard / Tờ tạp chí kỷ niệm (kiểu FindPenguins)
- **Giá trị:** Tạo ảnh/PDF dạng bưu thiếp du lịch (1 khung bản đồ thu nhỏ + 3–4 ảnh nổi bật kiểu Polaroid + tiêu đề + số km + ngày) để lưu làm ảnh bìa hoặc in tặng bạn bè.

### 6. Nhập file `.gpx` (lộ trình GPS từ đồng hồ / app đi bộ)
- **Giá trị:** Cho phép nạp file `.gpx` vào một ngày/mục để vẽ tuyến đường bám sát từng con đèo, con hẻm thay vì chỉ nối chim bay giữa các điểm ảnh.

---

## Phần B — Các tính năng mới mẻ, tạo dấu ấn riêng

### 1. Ghi âm hiện trường / Voice Note tại điểm ghim
- **Ý tưởng:** Ngay trên thẻ điểm hoặc khi đang ở địa điểm đó, bấm giữ nút micro ghi 10–30 giây âm thanh thật (tiếng sóng biển, tiếng cười bạn bè, lời kể cảm xúc ngay lúc đó) lưu kèm điểm.
- **Trải nghiệm:** Khi mở lại điểm trên bản đồ hoặc xem Story, nghe lại được âm thanh sống động thay vì chỉ nhìn ảnh tĩnh.

### 2. So sánh "Xưa & Nay" tại cùng một tọa độ (Before / After Slider)
- **Ý tưởng:** Khi phát hiện có từ 2 ảnh trở lên chụp gần cùng 1 vị trí (`< 150m`) nhưng cách nhau nhiều tháng/năm (ví dụ: trường học cũ, quán quen), tự gợi ý chế độ **Kéo gạt Xưa – Nay** ngay trong hộp thoại chi tiết ảnh.

### 3. Ghép hành trình chung cho nhóm bạn / cặp đôi (Merge Trip JSON — Không cần server)
- **Ý tưởng:** Đi chung 1 chuyến, mỗi người nhập ảnh trên máy mình rồi xuất file `.json`. Một người bấm **Gộp hành trình** và chọn các file `.json` của bạn bè → app tự gộp ảnh, lọc trùng thời gian/vị trí và đánh dấu tác giả từng điểm.

### 4. "Hộp Thời Gian" (Time Capsule)
- **Ý tưởng:** Cho phép khóa một điểm hoặc một mục ký ức kèm lời nhắn và **ngày mở khóa trong tương lai** (ví dụ: *"Mở lại sau 1 năm"*). Trước ngày đó, thẻ hiện trạng thái niêm phong; đến đúng ngày sẽ mở khóa hiệu ứng kỷ niệm.

### 5. "Du hành Ngẫu nhiên" (Memory Roulette)
- **Ý tưởng:** Một nút nhỏ trên Thư viện hành trình: bấm vào sẽ bốc ngẫu nhiên 1 kỷ niệm bất kỳ từ các chuyến đi cũ, bay bản đồ thẳng tới tọa độ đó và mở Story của mục ấy — giúp người dùng sống lại ký ức bất ngờ.

### 6. Gợi ý nhật ký thông minh không cần AI server (Offline Story Prompts)
- **Ý tưởng:** Kết hợp **phân loại** (`Ăn uống`, `Kỷ niệm`, `Du lịch`), **khung giờ** (`sáng sớm`, `chiều muộn`, `đêm khuya`), và **tỉnh thành** để gợi ý sẵn vài câu mở đầu tự nhiên cho ô chú thích (chỉ cần 1 chạm để điền và sửa theo ý mình).

---

## Phần C — Lộ trình triển khai đề xuất (Ưu tiên dễ dùng & ấn tượng)

| Đợt | Tính năng | Giá trị mang lại | Độ phức tạp |
| :--- | :--- | :--- | :--- |
| **Đợt 1** | Du hành Ngẫu nhiên + Thời tiết lịch sử (Open-Meteo) + Gợi ý caption + So sánh Xưa & Nay | Tăng cảm xúc rõ rệt ngay khi mở app, 0 chi phí server | Vừa |
| **Đợt 2** | Tua lại tuyến đường động trên bản đồ + Đường bay/đường bộ + Ghi âm Voice Note tại điểm | Tạo điểm nhấn khác biệt khi xem lại & trình diễn | Trung bình |
| **Đợt 3** | Gộp hành trình chung (Merge JSON) + Hộp Thời Gian + Xuất Postcard Polaroid + Nhập GPX | Mở rộng cho nhóm bạn/cặp đôi & lưu giữ kỷ niệm | Cao hơn |
